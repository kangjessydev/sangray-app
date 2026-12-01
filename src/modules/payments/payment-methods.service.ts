import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { asc, eq, inArray, or, sql } from 'drizzle-orm';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import { orders, paymentMethods, payments } from '../../database/schema';
import {
  CreatePaymentMethodDto,
  PaymentMethodArchetype,
  ReorderPaymentMethodsDto,
  UpdatePaymentMethodDto,
  validatePaymentConfigForArchetype,
} from './payment-methods.dto';

@Injectable()
export class PaymentMethodsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  private toPublicMethodDto(row: typeof paymentMethods.$inferSelect) {
    const rawConfig =
      row.config && typeof row.config === 'object' ? (row.config as Record<string, unknown>) : {};
    const { requireCashConfirmationOnComplete: _internalCashFlag, ...safeConfig } = rawConfig;
    return {
      ...row,
      config: safeConfig,
    };
  }

  async listPublic(filter?: { orderType?: string; shippingCode?: string }) {
    const rows = await this.db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.isActive, true))
      .orderBy(asc(paymentMethods.sortOrder), asc(paymentMethods.createdAt));

    return rows
      .filter((row) => {
        if (filter?.orderType) {
          const allowed = Array.isArray(row.allowedOrderTypes) ? row.allowedOrderTypes : [];
          if (allowed.length > 0 && !allowed.includes(filter.orderType)) {
            return false;
          }
        }
        if (filter?.shippingCode) {
          const allowedShipping = Array.isArray(row.allowedShippingCodes)
            ? row.allowedShippingCodes
            : null;
          if (
            allowedShipping &&
            allowedShipping.length > 0 &&
            !allowedShipping.includes(filter.shippingCode)
          ) {
            return false;
          }
        }
        return true;
      })
      .map((row) => this.toPublicMethodDto(row));
  }

  async listAdmin() {
    return this.db
      .select()
      .from(paymentMethods)
      .orderBy(asc(paymentMethods.sortOrder), asc(paymentMethods.createdAt));
  }

  async create(dto: CreatePaymentMethodDto) {
    const [dup] = await this.db
      .select({ id: paymentMethods.id })
      .from(paymentMethods)
      .where(eq(paymentMethods.code, dto.code))
      .limit(1);

    if (dup) {
      throw new ConflictException(`Kode metode pembayaran '${dto.code}' sudah terdaftar`);
    }

    const parsedConfig = validatePaymentConfigForArchetype(dto.archetype, dto.config);
    if (!parsedConfig.success) {
      const msg = parsedConfig.error.issues.map((i) => i.message).join('; ');
      throw new BadRequestException(`Konfigurasi pembayaran tidak valid: ${msg}`);
    }

    const legacyType = dto.archetype === 'pay_on_fulfillment' ? 'cash' : 'online';
    const requiresProof =
      dto.requiresProof !== undefined
        ? dto.requiresProof
        : dto.archetype !== 'pay_on_fulfillment';

    let resolvedSortOrder = dto.sortOrder;
    if (resolvedSortOrder === undefined) {
      const [maxRow] = await this.db
        .select({ maxSort: sql<number>`COALESCE(MAX(${paymentMethods.sortOrder}), 0)::int` })
        .from(paymentMethods);
      resolvedSortOrder = (maxRow?.maxSort ?? 0) + 1;
    }

    try {
      const [created] = await this.db
        .insert(paymentMethods)
        .values({
          code: dto.code,
          name: dto.name,
          type: legacyType,
          provider: dto.provider ?? dto.archetype,
          archetype: dto.archetype,
          description: dto.description ?? null,
          config: parsedConfig.data,
          allowedOrderTypes: dto.allowedOrderTypes,
          allowedShippingCodes:
            dto.allowedShippingCodes && dto.allowedShippingCodes.length > 0
              ? dto.allowedShippingCodes
              : null,
          minOrderAmount: dto.minOrderAmount ?? null,
          maxOrderAmount: dto.maxOrderAmount ?? null,
          requiresProof,
          sortOrder: resolvedSortOrder,
          isActive: dto.isActive,
        })
        .returning();

      return created;
    } catch (err) {
      const cause = (err as { cause?: { code?: string }; code?: string })?.cause ?? err;
      if ((cause as { code?: string })?.code === '23505') {
        throw new ConflictException(`Kode metode pembayaran '${dto.code}' sudah terdaftar`);
      }
      throw err;
    }
  }

  async reorder(dto: ReorderPaymentMethodsDto) {
    return this.db.transaction(async (tx) => {
      const ids = dto.items.map((i) => i.id);
      const existing = await tx
        .select({ id: paymentMethods.id })
        .from(paymentMethods)
        .where(inArray(paymentMethods.id, ids));

      if (existing.length !== ids.length) {
        const existingSet = new Set(existing.map((e) => e.id));
        const missing = ids.filter((id) => !existingSet.has(id));
        throw new NotFoundException(
          `Metode pembayaran tidak ditemukan untuk reorder: ${missing.join(', ')}`,
        );
      }

      const caseChunks = dto.items.map(
        (i) => sql`WHEN ${paymentMethods.id} = ${i.id} THEN ${i.sortOrder}`,
      );
      await tx.execute(
        sql`UPDATE ${paymentMethods}
            SET sort_order = CASE ${sql.join(caseChunks, sql` `)} ELSE sort_order END,
                updated_at = NOW()
            WHERE ${inArray(paymentMethods.id, ids)}`,
      );

      return { updated: dto.items.length, items: dto.items };
    });
  }

  async update(id: string, dto: UpdatePaymentMethodDto) {
    const [existing] = await this.db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Metode pembayaran tidak ditemukan');
    }

    const nextArchetype = (dto.archetype ?? existing.archetype) as PaymentMethodArchetype;
    const nextConfigRaw = dto.config !== undefined ? dto.config : existing.config;
    const parsedConfig = validatePaymentConfigForArchetype(nextArchetype, nextConfigRaw);
    if (!parsedConfig.success) {
      const msg = parsedConfig.error.issues.map((i) => i.message).join('; ');
      throw new BadRequestException(
        `Konfigurasi tidak valid untuk archetype '${nextArchetype}': ${msg}`,
      );
    }

    const nextMin =
      dto.minOrderAmount !== undefined ? dto.minOrderAmount : existing.minOrderAmount;
    const nextMax =
      dto.maxOrderAmount !== undefined ? dto.maxOrderAmount : existing.maxOrderAmount;

    if (nextMin !== null && nextMax !== null && nextMax < nextMin) {
      throw new BadRequestException('maxOrderAmount tidak boleh lebih kecil dari minOrderAmount');
    }

    const legacyType = nextArchetype === 'pay_on_fulfillment' ? 'cash' : 'online';
    const nextRequiresProof =
      dto.requiresProof !== undefined
        ? dto.requiresProof
        : dto.archetype !== undefined
          ? nextArchetype !== 'pay_on_fulfillment'
          : existing.requiresProof;

    return this.db.transaction(async (tx) => {
      if (dto.isActive === false && existing.isActive) {
        await this.assertAtLeastOneOtherActiveInTx(tx, id);
      }

      const [updated] = await tx
        .update(paymentMethods)
        .set({
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.provider !== undefined ? { provider: dto.provider } : {}),
          type: legacyType,
          archetype: nextArchetype,
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          config: parsedConfig.data,
          ...(dto.allowedOrderTypes !== undefined
            ? { allowedOrderTypes: dto.allowedOrderTypes }
            : {}),
          ...(dto.allowedShippingCodes !== undefined
            ? {
                allowedShippingCodes:
                  dto.allowedShippingCodes && dto.allowedShippingCodes.length > 0
                    ? dto.allowedShippingCodes
                    : null,
              }
            : {}),
          ...(dto.minOrderAmount !== undefined ? { minOrderAmount: dto.minOrderAmount } : {}),
          ...(dto.maxOrderAmount !== undefined ? { maxOrderAmount: dto.maxOrderAmount } : {}),
          requiresProof: nextRequiresProof,
          ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(paymentMethods.id, id))
        .returning();

      return updated;
    });
  }

  async removeOrArchive(id: string) {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(paymentMethods)
        .where(eq(paymentMethods.id, id))
        .limit(1);

      if (!existing) {
        throw new NotFoundException('Metode pembayaran tidak ditemukan');
      }

      if (existing.isActive) {
        await this.assertAtLeastOneOtherActiveInTx(tx, id);
      }

      const [orderUsage] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(orders)
        .where(
          or(
            eq(orders.paymentMethodId, id),
            eq(orders.paymentMethodCodeSnapshot, existing.code),
          ),
        );

      const [paymentUsage] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(payments)
        .where(eq(payments.paymentMethodId, id));

      const archiveMethod = async () => {
        const [archived] = await tx
          .update(paymentMethods)
          .set({ isActive: false, updatedAt: new Date() })
          .where(eq(paymentMethods.id, id))
          .returning();
        return {
          deleted: false,
          archived: true,
          message: 'Metode pembayaran memiliki riwayat transaksi sehingga dinonaktifkan (arsip aman).',
          item: archived,
        };
      };

      if ((orderUsage?.count ?? 0) > 0 || (paymentUsage?.count ?? 0) > 0) {
        return archiveMethod();
      }

      try {
        await tx.delete(paymentMethods).where(eq(paymentMethods.id, id));
        return {
          deleted: true,
          archived: false,
          id,
        };
      } catch (err) {
        const cause = (err as { cause?: { code?: string }; code?: string })?.cause ?? err;
        if ((cause as { code?: string })?.code === '23503') {
          return archiveMethod();
        }
        throw err;
      }
    });
  }

  private async assertAtLeastOneOtherActiveInTx(
    tx: Pick<DrizzleDb, 'select'>,
    excludeId: string,
  ) {
    const activeRows = await tx
      .select({ id: paymentMethods.id })
      .from(paymentMethods)
      .where(eq(paymentMethods.isActive, true))
      .for('update');

    if (activeRows.filter((row) => row.id !== excludeId).length < 1) {
      throw new BadRequestException(
        'Minimal 1 metode pembayaran harus tetap aktif agar pelanggan dapat bertransaksi.',
      );
    }
  }
}
