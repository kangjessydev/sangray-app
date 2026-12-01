import {
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  HttpException,
} from '@nestjs/common';
import { eq, ne, desc, and, sql, inArray, asc } from 'drizzle-orm';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import {
  poBatches,
  products,
  categories,
  productVariants,
  productAddonGroups,
  productAddonOptions,
  orders,
  orderItems,
  promotions,
} from '../../database/schema';
import {
  CreatePoBatchDto,
  UpdatePoBatchDto,
  isDeliveryDateOnOrAfterClose,
} from './preorder.dto';
import { mapPostgresError } from '../../common/http.common';

function rethrowMappedPgError(err: unknown): never {
  if (err instanceof HttpException) throw err;
  const mapped = mapPostgresError(err);
  if (mapped) {
    throw new HttpException(mapped.message, mapped.status);
  }
  throw err;
}

@Injectable()
export class PreorderService {
  constructor(
    @Inject(DRIZZLE_DB)
    private readonly db: DrizzleDb,
  ) {}

  /**
   * Mengambil batch Pre-Order aktif saat ini untuk ditampilkan di halaman publik /preorder
   */
  async getActiveBatch() {
    const now = new Date();
    const [batch] = await this.db
      .select()
      .from(poBatches)
      .where(
        and(
          eq(poBatches.isActive, true),
          sql`${poBatches.orderClosesAt} > ${now}`,
        ),
      )
      .orderBy(
        desc(sql`(${poBatches.orderOpensAt} <= ${now})`),
        desc(poBatches.createdAt),
      )
      .limit(1);

    if (!batch) {
      return null;
    }

    // Hitung kuota terpakai akurat dari orders (mengecualikan status 'cancelled')
    const [quotaRow] = await this.db
      .select({
        bookedCount: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(
        and(
          eq(orders.poBatchId, batch.id),
          ne(orders.status, 'cancelled'),
        ),
      );

    const bookedCount = Number(quotaRow?.bookedCount ?? 0);
    const remainingQuota =
      batch.maxQuota !== null ? Math.max(0, batch.maxQuota - bookedCount) : null;

    const batchWithQuota = {
      ...batch,
      bookedCount,
      remainingQuota,
    };

    // Ambil hanya produk aktif yang secara eksplisit terikat pada batch ini
    const batchProducts = await this.db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        description: products.description,
        imagePath: products.imagePath,
        price: products.price,
        originalPrice: products.originalPrice,
        isAvailable: products.isAvailable,
        isActive: products.isActive,
        isPreorder: products.isPreorder,
        poBatchId: products.poBatchId,
        preorderLeadDays: products.preorderLeadDays,
        preorderNote: products.preorderNote,
        categoryName: categories.name,
      })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(
        and(
          eq(products.isActive, true),
          eq(products.isAvailable, true),
          eq(products.isPreorder, true),
          eq(products.poBatchId, batch.id),
        ),
      );

    const isOpen = now >= batch.orderOpensAt && now <= batch.orderClosesAt;

    if (batchProducts.length === 0) {
      return {
        batch: batchWithQuota,
        bookedCount,
        remainingQuota,
        products: [],
        isOpen,
      };
    }

    const productIds = batchProducts.map((p) => p.id);

    // Muat relasi variants
    const variants = await this.db
      .select()
      .from(productVariants)
      .where(
        and(
          inArray(productVariants.productId, productIds),
          eq(productVariants.isAvailable, true),
        ),
      )
      .orderBy(asc(productVariants.name));

    // Muat relasi addon groups dan options
    const groups = await this.db
      .select()
      .from(productAddonGroups)
      .where(
        and(
          inArray(productAddonGroups.productId, productIds),
          eq(productAddonGroups.isActive, true),
        ),
      )
      .orderBy(asc(productAddonGroups.sortOrder), asc(productAddonGroups.name));

    const groupIds = groups.map((g) => g.id);
    const options =
      groupIds.length > 0
        ? await this.db
            .select()
            .from(productAddonOptions)
            .where(
              and(
                inArray(productAddonOptions.groupId, groupIds),
                eq(productAddonOptions.isAvailable, true),
              ),
            )
            .orderBy(asc(productAddonOptions.sortOrder), asc(productAddonOptions.name))
        : [];

    const optionsByGroup: Record<string, any[]> = {};
    for (const opt of options) {
      if (!optionsByGroup[opt.groupId]) optionsByGroup[opt.groupId] = [];
      optionsByGroup[opt.groupId].push({
        ...opt,
        price: opt.price.toString(),
      });
    }

    const groupsByProduct: Record<string, any[]> = {};
    for (const grp of groups) {
      if (!groupsByProduct[grp.productId]) groupsByProduct[grp.productId] = [];
      groupsByProduct[grp.productId].push({
        ...grp,
        options: optionsByGroup[grp.id] || [],
      });
    }

    const variantsByProduct: Record<string, any[]> = {};
    for (const v of variants) {
      if (!variantsByProduct[v.productId]) variantsByProduct[v.productId] = [];
      variantsByProduct[v.productId].push({
        ...v,
        priceAdjustment: v.priceAdjustment.toString(),
      });
    }

    const hydratedProducts = batchProducts.map((p) => ({
      ...p,
      price: p.price.toString(),
      originalPrice: p.originalPrice ? p.originalPrice.toString() : null,
      variants: variantsByProduct[p.id] || [],
      addonGroups: groupsByProduct[p.id] || [],
    }));

    return {
      batch: batchWithQuota,
      bookedCount,
      remainingQuota,
      products: hydratedProducts,
      isOpen,
    };
  }

  async listBatches() {
    return this.db
      .select()
      .from(poBatches)
      .orderBy(desc(poBatches.createdAt));
  }

  async getBatchById(id: string) {
    const [batch] = await this.db
      .select()
      .from(poBatches)
      .where(eq(poBatches.id, id));

    if (!batch) {
      throw new NotFoundException(`Batch Pre-Order dengan ID '${id}' tidak ditemukan`);
    }
    return batch;
  }

  async createBatch(dto: CreatePoBatchDto) {
    try {
      const [created] = await this.db
        .insert(poBatches)
        .values({
          name: dto.name,
          description: dto.description ?? null,
          orderOpensAt: new Date(dto.orderOpensAt),
          orderClosesAt: new Date(dto.orderClosesAt),
          deliveryDate: dto.deliveryDate,
          deliveryNotes: dto.deliveryNotes ?? null,
          maxQuota: dto.maxQuota ?? null,
          isActive: dto.isActive,
        })
        .returning();

      return created;
    } catch (err) {
      rethrowMappedPgError(err);
    }
  }

  async updateBatch(id: string, dto: UpdatePoBatchDto) {
    const existing = await this.getBatchById(id);

    const effectiveOpensAt =
      dto.orderOpensAt !== undefined ? new Date(dto.orderOpensAt) : existing.orderOpensAt;
    const effectiveClosesAt =
      dto.orderClosesAt !== undefined ? new Date(dto.orderClosesAt) : existing.orderClosesAt;
    const effectiveDeliveryDate =
      dto.deliveryDate !== undefined ? dto.deliveryDate : existing.deliveryDate;

    if (effectiveClosesAt.getTime() <= effectiveOpensAt.getTime()) {
      throw new BadRequestException(
        'Tanggal tutup pemesanan (orderClosesAt) harus setelah tanggal buka (orderOpensAt)',
      );
    }

    if (!isDeliveryDateOnOrAfterClose(effectiveDeliveryDate, effectiveClosesAt)) {
      throw new BadRequestException(
        'Tanggal pengiriman (deliveryDate) tidak boleh lebih awal dari tanggal tutup pemesanan (orderClosesAt)',
      );
    }

    const updatePayload: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (dto.name !== undefined) updatePayload.name = dto.name;
    if (dto.description !== undefined) updatePayload.description = dto.description;
    if (dto.orderOpensAt !== undefined) updatePayload.orderOpensAt = effectiveOpensAt;
    if (dto.orderClosesAt !== undefined) updatePayload.orderClosesAt = effectiveClosesAt;
    if (dto.deliveryDate !== undefined) updatePayload.deliveryDate = effectiveDeliveryDate;
    if (dto.deliveryNotes !== undefined) updatePayload.deliveryNotes = dto.deliveryNotes;
    if (dto.maxQuota !== undefined) updatePayload.maxQuota = dto.maxQuota;
    if (dto.isActive !== undefined) updatePayload.isActive = dto.isActive;

    try {
      const [updated] = await this.db
        .update(poBatches)
        .set(updatePayload)
        .where(eq(poBatches.id, id))
        .returning();

      return updated;
    } catch (err) {
      rethrowMappedPgError(err);
    }
  }

  async deleteBatch(id: string) {
    try {
      return await this.db.transaction(async (tx) => {
        const [lockedBatch] = await tx
          .select()
          .from(poBatches)
          .where(eq(poBatches.id, id))
          .for('update');

        if (!lockedBatch) {
          throw new NotFoundException(`PO Batch dengan ID '${id}' tidak ditemukan`);
        }

        const [{ orderCount }] = await tx
          .select({ orderCount: sql<number>`count(*)::int` })
          .from(orders)
          .where(eq(orders.poBatchId, id));

        const [{ promoCount }] = await tx
          .select({ promoCount: sql<number>`count(*)::int` })
          .from(promotions)
          .where(eq(promotions.poBatchId, id));

        if (orderCount > 0 || promoCount > 0) {
          throw new ConflictException(
            'Batch Pre-Order tidak dapat dihapus karena masih memiliki riwayat pesanan atau promo terkait. Silakan nonaktifkan/arsipkan batch (isActive: false).',
          );
        }

        await tx
          .update(products)
          .set({ poBatchId: null })
          .where(eq(products.poBatchId, id));

        const [deleted] = await tx
          .delete(poBatches)
          .where(eq(poBatches.id, id))
          .returning();

        return { deleted: true, batch: deleted };
      });
    } catch (err) {
      rethrowMappedPgError(err);
    }
  }
}
