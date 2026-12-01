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

@Injectable()
export class ShippingMethodsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async listPublic() {
    return this.db
      .select()
      .from(shippingMethods)
      .where(eq(shippingMethods.isActive, true))
      .orderBy(asc(shippingMethods.sortOrder), asc(shippingMethods.createdAt));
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
    const [existing] = await this.db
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
      await this.assertAtLeastOneOtherActive(id);
    }

    const [updated] = await this.db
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
  }

  async removeOrArchive(id: string) {
    const [existing] = await this.db
      .select()
      .from(shippingMethods)
      .where(eq(shippingMethods.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Metode pengiriman tidak ditemukan');
    }

    if (existing.isActive) {
      await this.assertAtLeastOneOtherActive(id);
    }

    const [usage] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(deliveries)
      .where(
        or(
          eq(deliveries.shippingMethodId, id),
          eq(deliveries.deliveryType, existing.code),
        ),
      );

    if ((usage?.count ?? 0) > 0) {
      const [archived] = await this.db
        .update(shippingMethods)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(shippingMethods.id, id))
        .returning();
      return {
        deleted: false,
        archived: true,
        message: 'Metode pengiriman memiliki riwayat pesanan sehingga dinonaktifkan (arsip aman).',
        item: archived,
      };
    }

    await this.db.delete(shippingMethods).where(eq(shippingMethods.id, id));
    return {
      deleted: true,
      archived: false,
      id,
    };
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

  private async assertAtLeastOneOtherActive(excludeId: string) {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(shippingMethods)
      .where(sql`${shippingMethods.isActive} = true and ${shippingMethods.id} <> ${excludeId}`);

    if ((row?.count ?? 0) < 1) {
      throw new BadRequestException(
        'Minimal 1 metode pengiriman harus tetap aktif agar pelanggan dapat bertransaksi.',
      );
    }
  }
}
