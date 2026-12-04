import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { asc, eq, inArray, or, sql } from 'drizzle-orm';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import { deliveries, shippingMethods } from '../../database/schema';
import {
  CreateShippingMethodDto,
  ReorderShippingMethodsDto,
  SimulateShippingPricingDto,
  UpdateShippingMethodDto,
  validatePricingConfigForMode,
} from './shipping-methods.dto';
import {
  PricingMode,
  simulateStructuredPricing,
  StructuredPricingConfig,
} from './structured-pricing.helper';

function isPgErrorCode(err: unknown, code: string): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; cause?: { code?: unknown } };
  return record.code === code || record.cause?.code === code;
}

function toPublicShippingMethodDto(row: typeof shippingMethods.$inferSelect) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    fulfillmentKind: row.fulfillmentKind,
    pricingMode: row.pricingMode,
    operatingHours: row.operatingHours,
    maxDistanceM: row.maxDistanceM,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
  };
}

@Injectable()
export class ShippingMethodsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async listPublic() {
    const rows = await this.db
      .select()
      .from(shippingMethods)
      .where(eq(shippingMethods.isActive, true))
      .orderBy(asc(shippingMethods.sortOrder), asc(shippingMethods.createdAt));
    return rows.map(toPublicShippingMethodDto);
  }

  async listAdmin() {
    return this.db
      .select()
      .from(shippingMethods)
      .orderBy(asc(shippingMethods.sortOrder), asc(shippingMethods.createdAt));
  }

  async findByCode(code: string) {
    const [row] = await this.db
      .select()
      .from(shippingMethods)
      .where(eq(shippingMethods.code, code))
      .limit(1);
    return row ?? null;
  }

  async create(dto: CreateShippingMethodDto) {
    const [dup] = await this.db
      .select({ id: shippingMethods.id })
      .from(shippingMethods)
      .where(eq(shippingMethods.code, dto.code))
      .limit(1);

    if (dup) {
      throw new ConflictException(`Kode metode pengiriman '${dto.code}' sudah terdaftar`);
    }

    const parsedConfig = validatePricingConfigForMode(dto.pricingMode, dto.pricingConfig);
    if (!parsedConfig.success) {
      const msg = parsedConfig.error.issues.map((i) => i.message).join('; ');
      throw new BadRequestException(`Konfigurasi tarif tidak valid: ${msg}`);
    }

    let resolvedSortOrder = dto.sortOrder;
    if (resolvedSortOrder === undefined) {
      const [maxRow] = await this.db
        .select({ maxSort: sql<number>`COALESCE(MAX(${shippingMethods.sortOrder}), 0)::int` })
        .from(shippingMethods);
      resolvedSortOrder = (maxRow?.maxSort ?? 0) + 1;
    }

    try {
      const [created] = await this.db
        .insert(shippingMethods)
        .values({
          code: dto.code,
          name: dto.name,
          description: dto.description ?? null,
          fulfillmentKind: dto.fulfillmentKind,
          pricingMode: dto.pricingMode,
          pricingConfig: parsedConfig.data,
          operatingHours: dto.operatingHours ?? null,
          maxDistanceM: dto.maxDistanceM ?? null,
          sortOrder: resolvedSortOrder,
          isActive: dto.isActive,
        })
        .returning();

      return created;
    } catch (err: unknown) {
      if (isPgErrorCode(err, '23505')) {
        throw new ConflictException(`Kode metode pengiriman '${dto.code}' sudah terdaftar`);
      }
      throw err;
    }
  }

  async reorder(dto: ReorderShippingMethodsDto) {
    return this.db.transaction(async (tx) => {
      const ids = dto.items.map((i) => i.id);
      const existing = await tx
        .select({ id: shippingMethods.id })
        .from(shippingMethods)
        .where(inArray(shippingMethods.id, ids));

      if (existing.length !== ids.length) {
        const existingSet = new Set(existing.map((e) => e.id));
        const missing = ids.filter((id) => !existingSet.has(id));
        throw new NotFoundException(
          `Metode pengiriman tidak ditemukan untuk reorder: ${missing.join(', ')}`,
        );
      }

      const caseChunks = dto.items.map(
        (i) => sql`WHEN ${shippingMethods.id} = ${i.id} THEN ${i.sortOrder}`,
      );
      await tx.execute(
        sql`UPDATE ${shippingMethods}
            SET sort_order = CASE ${sql.join(caseChunks, sql` `)} ELSE sort_order END,
                updated_at = NOW()
            WHERE ${inArray(shippingMethods.id, ids)}`,
      );

      return { updated: dto.items.length, items: dto.items };
    });
  }

  async update(id: string, dto: UpdateShippingMethodDto) {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(shippingMethods)
        .where(eq(shippingMethods.id, id))
        .limit(1);

      if (!existing) {
        throw new NotFoundException('Metode pengiriman tidak ditemukan');
      }

      const nextMode = (dto.pricingMode ?? existing.pricingMode) as PricingMode;
      const nextConfigRaw =
        dto.pricingConfig !== undefined ? dto.pricingConfig : existing.pricingConfig;

      const parsedConfig = validatePricingConfigForMode(nextMode, nextConfigRaw);
      if (!parsedConfig.success) {
        const msg = parsedConfig.error.issues.map((i) => i.message).join('; ');
        throw new BadRequestException(`Konfigurasi tarif tidak valid untuk mode '${nextMode}': ${msg}`);
      }

      if (dto.isActive === false && existing.isActive) {
        await this.assertAtLeastOneOtherActiveInTx(tx, id);
      }

      const [updated] = await tx
        .update(shippingMethods)
        .set({
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.fulfillmentKind !== undefined ? { fulfillmentKind: dto.fulfillmentKind } : {}),
          pricingMode: nextMode,
          pricingConfig: parsedConfig.data,
          ...(dto.operatingHours !== undefined ? { operatingHours: dto.operatingHours } : {}),
          ...(dto.maxDistanceM !== undefined ? { maxDistanceM: dto.maxDistanceM } : {}),
          ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(shippingMethods.id, id))
        .returning();

      return updated;
    });
  }

  async removeOrArchive(id: string) {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(shippingMethods)
        .where(eq(shippingMethods.id, id))
        .limit(1);

      if (!existing) {
        throw new NotFoundException('Metode pengiriman tidak ditemukan');
      }

      if (existing.isActive) {
        await this.assertAtLeastOneOtherActiveInTx(tx, id);
      }

      const [usage] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(deliveries)
        .where(
          or(
            eq(deliveries.shippingMethodId, id),
            eq(deliveries.deliveryType, existing.code),
          ),
        );

      const archiveSafe = async () => {
        const [archived] = await tx
          .update(shippingMethods)
          .set({ isActive: false, updatedAt: new Date() })
          .where(eq(shippingMethods.id, id))
          .returning();
        return {
          deleted: false as const,
          archived: true as const,
          message: 'Metode pengiriman memiliki riwayat pesanan sehingga dinonaktifkan (arsip aman).',
          item: archived,
        };
      };

      if ((usage?.count ?? 0) > 0) {
        return archiveSafe();
      }

      try {
        await tx.delete(shippingMethods).where(eq(shippingMethods.id, id));
        return {
          deleted: true as const,
          archived: false as const,
          id,
        };
      } catch (err: unknown) {
        if (isPgErrorCode(err, '23503')) {
          return archiveSafe();
        }
        throw err;
      }
    });
  }

  simulate(dto: SimulateShippingPricingDto) {
    const parsedConfig = validatePricingConfigForMode(dto.pricingMode, dto.pricingConfig);
    if (!parsedConfig.success) {
      const msg = parsedConfig.error.issues.map((i) => i.message).join('; ');
      throw new BadRequestException(`Konfigurasi tarif simulasi tidak valid: ${msg}`);
    }

    const points = simulateStructuredPricing({
      pricingMode: dto.pricingMode,
      pricingConfig: parsedConfig.data as StructuredPricingConfig,
      maxDistanceM: dto.maxDistanceM ?? null,
      sampleDistancesM: dto.sampleDistancesM,
    });

    return {
      pricingMode: dto.pricingMode,
      maxDistanceM: dto.maxDistanceM ?? null,
      points,
    };
  }

  private async assertAtLeastOneOtherActiveInTx(
    tx: Pick<DrizzleDb, 'select'>,
    excludeId: string,
  ) {
    const activeRows = await tx
      .select({ id: shippingMethods.id })
      .from(shippingMethods)
      .where(eq(shippingMethods.isActive, true))
      .orderBy(asc(shippingMethods.id))
      .for('update');

    const remainingActive = activeRows.filter((r) => r.id !== excludeId);
    if (remainingActive.length < 1) {
      throw new BadRequestException(
        'Minimal 1 metode pengiriman harus tetap aktif agar pelanggan dapat bertransaksi.',
      );
    }
  }
}
