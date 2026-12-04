import {
  BadRequestException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import {
  bannerProducts,
  bannerPromotions,
  banners,
  categories,
  productAddonGroups,
  productAddonOptions,
  products,
  productVariants,
  promotions,
} from '../../database/schema';
import { CreateBannerDto, UpdateBannerDto } from './banners.dto';
import { mapPostgresError } from '../../common/http.common';
import { NotificationsService } from '../notifications/notifications.service';

function rethrowMappedPgError(err: unknown): never {
  if (err instanceof HttpException) throw err;
  const mapped = mapPostgresError(err);
  if (mapped) {
    throw new HttpException(mapped.message, mapped.status);
  }
  throw err;
}

@Injectable()
export class BannersService {
  private readonly logger = new Logger(BannersService.name);

  constructor(
    @Inject(DRIZZLE_DB)
    private readonly db: DrizzleDb,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  private async maybeBroadcastBanner(
    banner: typeof banners.$inferSelect,
    sendNotification?: boolean,
    adminUserId?: string,
  ) {
    if (!sendNotification || !banner.isActive || !this.notificationsService) return;
    const expiresAt =
      banner.endsAt && banner.endsAt.getTime() > Date.now()
        ? banner.endsAt.toISOString()
        : null;
    try {
      await this.notificationsService.createAdminBroadcast(
        {
          category: 'promo',
          title: banner.title.slice(0, 140),
          body:
            banner.subtitle?.trim() ||
            banner.content?.trim()?.slice(0, 240) ||
            'Lihat penawaran spesial terbaru dari Sangray Kopi & Culture!',
          imageUrl: banner.imageUrl ?? null,
          targetPath: banner.targetPath || `/promo/${banner.slug}`,
          expiresAt,
          isPinned: false,
          sendPush: true,
        },
        adminUserId,
        { bannerId: banner.id },
      );
    } catch (err) {
      this.logger.warn(
        `Gagal mengirim broadcast notifikasi banner (${banner.id}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  /**
   * Mengambil daftar banner aktif untuk carousel beranda publik
   */
  async listPublicBanners() {
    const now = new Date();

    const bannerRows = await this.db
      .select()
      .from(banners)
      .where(
        and(
          eq(banners.isActive, true),
          or(sql`${banners.startsAt} IS NULL`, sql`${banners.startsAt} <= ${now}`),
          or(sql`${banners.endsAt} IS NULL`, sql`${banners.endsAt} >= ${now}`),
        ),
      )
      .orderBy(asc(banners.sortOrder), desc(banners.createdAt));

    if (bannerRows.length === 0) {
      return [];
    }

    const bannerIds = bannerRows.map((b) => b.id);

    // Ambil relasi produk
    const relProducts = await this.db
      .select({
        bannerId: bannerProducts.bannerId,
        productId: bannerProducts.productId,
      })
      .from(bannerProducts)
      .where(inArray(bannerProducts.bannerId, bannerIds))
      .orderBy(asc(bannerProducts.sortOrder));

    // Ambil relasi promosi
    const relPromos = await this.db
      .select({
        bannerId: bannerPromotions.bannerId,
        promotionId: bannerPromotions.promotionId,
      })
      .from(bannerPromotions)
      .where(inArray(bannerPromotions.bannerId, bannerIds))
      .orderBy(asc(bannerPromotions.sortOrder));

    const productIds = Array.from(new Set(relProducts.map((r) => r.productId)));
    const promoIds = Array.from(new Set(relPromos.map((r) => r.promotionId)));

    // Hydrate produk ringkas
    const productMap = new Map<string, any>();
    if (productIds.length > 0) {
      const prods = await this.db
        .select({
          id: products.id,
          name: products.name,
          slug: products.slug,
          price: products.price,
          originalPrice: products.originalPrice,
          imagePath: products.imagePath,
          isAvailable: products.isAvailable,
          isPreorder: products.isPreorder,
        })
        .from(products)
        .where(inArray(products.id, productIds));

      for (const p of prods) {
        productMap.set(p.id, {
          ...p,
          price: p.price.toString(),
          originalPrice: p.originalPrice ? p.originalPrice.toString() : null,
        });
      }
    }

    // Hydrate promosi ringkas
    const promoMap = new Map<string, any>();
    if (promoIds.length > 0) {
      const prms = await this.db
        .select({
          id: promotions.id,
          name: promotions.name,
          code: promotions.code,
          discountType: promotions.discountType,
          discountValue: promotions.discountValue,
          isActive: promotions.isActive,
        })
        .from(promotions)
        .where(and(inArray(promotions.id, promoIds), eq(promotions.isActive, true)));

      for (const pr of prms) {
        promoMap.set(pr.id, {
          ...pr,
          discountValue: pr.discountValue.toString(),
        });
      }
    }

    return bannerRows.map((b) => {
      const bProds = relProducts
        .filter((r) => r.bannerId === b.id)
        .map((r) => productMap.get(r.productId))
        .filter(Boolean);

      const bPromos = relPromos
        .filter((r) => r.bannerId === b.id)
        .map((r) => promoMap.get(r.promotionId))
        .filter(Boolean);

      return {
        ...b,
        products: bProds,
        promotions: bPromos,
      };
    });
  }

  /**
   * Mengambil detail lengkap sebuah banner berdasarkan slug untuk halaman /promo/:slug
   */
  async getBannerBySlug(slug: string, publicMode = true) {
    const filters = [eq(banners.slug, slug)];
    if (publicMode) {
      const now = new Date();
      filters.push(
        eq(banners.isActive, true),
        or(sql`${banners.startsAt} IS NULL`, sql`${banners.startsAt} <= ${now}`)!,
        or(sql`${banners.endsAt} IS NULL`, sql`${banners.endsAt} >= ${now}`)!,
      );
    }

    const [banner] = await this.db
      .select()
      .from(banners)
      .where(and(...filters));

    if (!banner) {
      throw new NotFoundException(`Banner promosi dengan slug '${slug}' tidak ditemukan`);
    }

    // Ambil relasi produk lengkap
    const relProducts = await this.db
      .select()
      .from(bannerProducts)
      .where(eq(bannerProducts.bannerId, banner.id))
      .orderBy(asc(bannerProducts.sortOrder));

    const productIds = relProducts.map((r) => r.productId);
    let fullProducts: any[] = [];

    if (productIds.length > 0) {
      const prods = await this.db
        .select({
          id: products.id,
          name: products.name,
          slug: products.slug,
          description: products.description,
          imagePath: products.imagePath,
          price: products.price,
          originalPrice: products.originalPrice,
          badge: products.badge,
          tag: products.tag,
          prepTime: products.prepTime,
          nutritionNote: products.nutritionNote,
          isAvailable: products.isAvailable,
          isActive: products.isActive,
          isPreorder: products.isPreorder,
          preorderLeadDays: products.preorderLeadDays,
          preorderNote: products.preorderNote,
          categoryName: categories.name,
        })
        .from(products)
        .leftJoin(categories, eq(products.categoryId, categories.id))
        .where(
          and(
            inArray(products.id, productIds),
            publicMode ? eq(products.isActive, true) : sql`TRUE`,
          ),
        );

      // Hydrate variants
      const variants = await this.db
        .select()
        .from(productVariants)
        .where(
          and(
            inArray(productVariants.productId, productIds),
            publicMode ? eq(productVariants.isAvailable, true) : sql`TRUE`,
          ),
        )
        .orderBy(asc(productVariants.name));

      // Hydrate addon groups & options
      const groups = await this.db
        .select()
        .from(productAddonGroups)
        .where(
          and(
            inArray(productAddonGroups.productId, productIds),
            publicMode ? eq(productAddonGroups.isActive, true) : sql`TRUE`,
          ),
        )
        .orderBy(asc(productAddonGroups.sortOrder));

      const groupIds = groups.map((g) => g.id);
      const options =
        groupIds.length > 0
          ? await this.db
              .select()
              .from(productAddonOptions)
              .where(
                and(
                  inArray(productAddonOptions.groupId, groupIds),
                  publicMode ? eq(productAddonOptions.isAvailable, true) : sql`TRUE`,
                ),
              )
              .orderBy(asc(productAddonOptions.sortOrder))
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

      const productById = new Map<string, any>();
      for (const p of prods) {
        productById.set(p.id, {
          ...p,
          price: p.price.toString(),
          originalPrice: p.originalPrice ? p.originalPrice.toString() : null,
          variants: variantsByProduct[p.id] || [],
          addonGroups: groupsByProduct[p.id] || [],
        });
      }
      fullProducts = relProducts
        .map((r) => productById.get(r.productId))
        .filter(Boolean);
    }

    // Ambil relasi promosi lengkap
    const relPromos = await this.db
      .select()
      .from(bannerPromotions)
      .where(eq(bannerPromotions.bannerId, banner.id))
      .orderBy(asc(bannerPromotions.sortOrder));

    const promoIds = relPromos.map((r) => r.promotionId);
    let fullPromos: any[] = [];

    if (promoIds.length > 0) {
      const prms = publicMode
        ? await this.db
            .select({
              id: promotions.id,
              name: promotions.name,
              description: promotions.description,
              code: promotions.code,
              discountType: promotions.discountType,
              discountValue: promotions.discountValue,
              minimumSubtotal: promotions.minimumSubtotal,
              maximumDiscount: promotions.maximumDiscount,
              maximumDeliverySubsidy: promotions.maximumDeliverySubsidy,
              startsAt: promotions.startsAt,
              endsAt: promotions.endsAt,
              isActive: promotions.isActive,
              isStackable: promotions.isStackable,
            })
            .from(promotions)
            .where(and(inArray(promotions.id, promoIds), eq(promotions.isActive, true)))
        : await this.db
            .select()
            .from(promotions)
            .where(inArray(promotions.id, promoIds));

      const promoById = new Map<string, any>();
      for (const pr of prms) {
        const discountValue = pr.discountValue.toString();
        const minimumSubtotal = pr.minimumSubtotal.toString();
        const maximumDiscount = pr.maximumDiscount ? pr.maximumDiscount.toString() : null;
        const maximumDeliverySubsidy = pr.maximumDeliverySubsidy
          ? pr.maximumDeliverySubsidy.toString()
          : null;

        if (publicMode) {
          promoById.set(pr.id, {
            id: pr.id,
            name: pr.name,
            description: pr.description,
            code: pr.code,
            discountType: pr.discountType,
            discountValue,
            minimumSubtotal,
            maximumDiscount,
            maximumDeliverySubsidy,
            startsAt: pr.startsAt,
            endsAt: pr.endsAt,
            isActive: pr.isActive,
            isStackable: pr.isStackable,
          });
        } else {
          promoById.set(pr.id, {
            ...pr,
            discountValue,
            minimumSubtotal,
            maximumDiscount,
            maximumDeliverySubsidy,
          });
        }
      }
      fullPromos = relPromos
        .map((r) => promoById.get(r.promotionId))
        .filter(Boolean);
    }

    return {
      ...banner,
      products: fullProducts,
      promotions: fullPromos,
    };
  }

  /**
   * Menampilkan semua banner untuk dasbor admin
   */
  async listAdminBanners() {
    const rows = await this.db
      .select()
      .from(banners)
      .orderBy(asc(banners.sortOrder), desc(banners.createdAt));

    if (rows.length === 0) return [];

    const bannerIds = rows.map((r) => r.id);
    const relProducts = await this.db
      .select()
      .from(bannerProducts)
      .where(inArray(bannerProducts.bannerId, bannerIds));

    const relPromos = await this.db
      .select()
      .from(bannerPromotions)
      .where(inArray(bannerPromotions.bannerId, bannerIds));

    return rows.map((b) => ({
      ...b,
      productIds: relProducts.filter((r) => r.bannerId === b.id).map((r) => r.productId),
      promotionIds: relPromos.filter((r) => r.bannerId === b.id).map((r) => r.promotionId),
    }));
  }

  /**
   * Validasi eksistensi productIds & promotionIds di database sebelum menulis relasi banner
   */
  private async assertRelationsExist(
    productIds?: string[],
    promotionIds?: string[],
  ) {
    if (productIds && productIds.length > 0) {
      const foundProducts = await this.db
        .select({ id: products.id })
        .from(products)
        .where(inArray(products.id, productIds));
      const foundSet = new Set(foundProducts.map((p) => p.id));
      const missing = productIds.filter((id) => !foundSet.has(id));
      if (missing.length > 0) {
        throw new BadRequestException(
          `productIds tidak ditemukan di katalog: ${missing.join(', ')}`,
        );
      }
    }

    if (promotionIds && promotionIds.length > 0) {
      const foundPromos = await this.db
        .select({ id: promotions.id })
        .from(promotions)
        .where(inArray(promotions.id, promotionIds));
      const foundSet = new Set(foundPromos.map((pr) => pr.id));
      const missing = promotionIds.filter((id) => !foundSet.has(id));
      if (missing.length > 0) {
        throw new BadRequestException(
          `promotionIds tidak ditemukan: ${missing.join(', ')}`,
        );
      }
    }
  }

  /**
   * Membuat banner baru oleh admin
   */
  async createBanner(dto: CreateBannerDto, adminUserId?: string) {
    const [existingSlug] = await this.db
      .select({ id: banners.id })
      .from(banners)
      .where(eq(banners.slug, dto.slug))
      .limit(1);

    if (existingSlug) {
      throw new ConflictException(`Banner dengan slug '${dto.slug}' sudah ada`);
    }

    const uniqueProductIds = Array.from(new Set(dto.productIds ?? []));
    const uniquePromotionIds = Array.from(new Set(dto.promotionIds ?? []));
    await this.assertRelationsExist(uniqueProductIds, uniquePromotionIds);

    try {
      const created = await this.db.transaction(async (tx) => {
        const [newBanner] = await tx
          .insert(banners)
          .values({
            title: dto.title,
            slug: dto.slug,
            subtitle: dto.subtitle ?? null,
            content: dto.content ?? null,
            imageUrl: dto.imageUrl ?? null,
            badge: dto.badge ?? null,
            theme: dto.theme ?? 'forest',
            targetPath: dto.targetPath ?? null,
            promoCode: dto.promoCode ?? null,
            ctaText: dto.ctaText || 'Lihat Promo',
            sortOrder: dto.sortOrder,
            isActive: dto.isActive,
            startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
            endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
          })
          .returning();

        if (uniqueProductIds.length > 0) {
          await tx.insert(bannerProducts).values(
            uniqueProductIds.map((pId, idx) => ({
              bannerId: newBanner.id,
              productId: pId,
              sortOrder: idx,
            })),
          );
        }

        if (uniquePromotionIds.length > 0) {
          await tx.insert(bannerPromotions).values(
            uniquePromotionIds.map((prId, idx) => ({
              bannerId: newBanner.id,
              promotionId: prId,
              sortOrder: idx,
            })),
          );
        }

        return newBanner;
      });
      await this.maybeBroadcastBanner(created, dto.sendNotification, adminUserId);
      return {
        ...created,
        productIds: uniqueProductIds,
        promotionIds: uniquePromotionIds,
      };
    } catch (err) {
      rethrowMappedPgError(err);
    }
  }

  /**
   * Mengubah banner oleh admin
   */
  async updateBanner(id: string, dto: UpdateBannerDto, adminUserId?: string) {
    const uniqueProductIds =
      dto.productIds !== undefined ? Array.from(new Set(dto.productIds)) : undefined;
    const uniquePromotionIds =
      dto.promotionIds !== undefined ? Array.from(new Set(dto.promotionIds)) : undefined;
    await this.assertRelationsExist(uniqueProductIds, uniquePromotionIds);

    try {
      const result = await this.db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(banners)
          .where(eq(banners.id, id))
          .for('update');

        if (!existing) {
          throw new NotFoundException(`Banner dengan ID '${id}' tidak ditemukan`);
        }

        if (dto.slug && dto.slug !== existing.slug) {
          const [slugConflict] = await tx
            .select({ id: banners.id })
            .from(banners)
            .where(eq(banners.slug, dto.slug))
            .limit(1);

          if (slugConflict) {
            throw new ConflictException(`Banner dengan slug '${dto.slug}' sudah ada`);
          }
        }

        const effectiveStartsAt =
          dto.startsAt !== undefined
            ? dto.startsAt
              ? new Date(dto.startsAt)
              : null
            : existing.startsAt;
        const effectiveEndsAt =
          dto.endsAt !== undefined
            ? dto.endsAt
              ? new Date(dto.endsAt)
              : null
            : existing.endsAt;

        if (
          effectiveStartsAt &&
          effectiveEndsAt &&
          effectiveEndsAt.getTime() <= effectiveStartsAt.getTime()
        ) {
          throw new BadRequestException(
            'Tanggal berakhir (endsAt) harus lebih akhir dari tanggal mulai (startsAt)',
          );
        }

        const updateData: Partial<typeof banners.$inferInsert> = {
          updatedAt: new Date(),
        };

        if (dto.title !== undefined) updateData.title = dto.title;
        if (dto.slug !== undefined) updateData.slug = dto.slug;
        if (dto.subtitle !== undefined) updateData.subtitle = dto.subtitle;
        if (dto.content !== undefined) updateData.content = dto.content;
        if (dto.imageUrl !== undefined) updateData.imageUrl = dto.imageUrl;
        if (dto.badge !== undefined) updateData.badge = dto.badge;
        if (dto.theme !== undefined) updateData.theme = dto.theme;
        if (dto.targetPath !== undefined) updateData.targetPath = dto.targetPath;
        if (dto.promoCode !== undefined) updateData.promoCode = dto.promoCode;
        if (dto.ctaText !== undefined) updateData.ctaText = dto.ctaText;
        if (dto.sortOrder !== undefined) updateData.sortOrder = dto.sortOrder;
        if (dto.isActive !== undefined) updateData.isActive = dto.isActive;
        if (dto.startsAt !== undefined) {
          updateData.startsAt = effectiveStartsAt;
        }
        if (dto.endsAt !== undefined) {
          updateData.endsAt = effectiveEndsAt;
        }

        const [updated] = await tx
          .update(banners)
          .set(updateData)
          .where(eq(banners.id, id))
          .returning();

        let finalProductIds: string[];
        if (uniqueProductIds !== undefined) {
          await tx.delete(bannerProducts).where(eq(bannerProducts.bannerId, id));
          if (uniqueProductIds.length > 0) {
            await tx.insert(bannerProducts).values(
              uniqueProductIds.map((pId, idx) => ({
                bannerId: id,
                productId: pId,
                sortOrder: idx,
              })),
            );
          }
          finalProductIds = uniqueProductIds;
        } else {
          const existingProds = await tx
            .select({ productId: bannerProducts.productId })
            .from(bannerProducts)
            .where(eq(bannerProducts.bannerId, id))
            .orderBy(asc(bannerProducts.sortOrder));
          finalProductIds = existingProds.map((r) => r.productId);
        }

        let finalPromotionIds: string[];
        if (uniquePromotionIds !== undefined) {
          await tx.delete(bannerPromotions).where(eq(bannerPromotions.bannerId, id));
          if (uniquePromotionIds.length > 0) {
            await tx.insert(bannerPromotions).values(
              uniquePromotionIds.map((prId, idx) => ({
                bannerId: id,
                promotionId: prId,
                sortOrder: idx,
              })),
            );
          }
          finalPromotionIds = uniquePromotionIds;
        } else {
          const existingPromos = await tx
            .select({ promotionId: bannerPromotions.promotionId })
            .from(bannerPromotions)
            .where(eq(bannerPromotions.bannerId, id))
            .orderBy(asc(bannerPromotions.sortOrder));
          finalPromotionIds = existingPromos.map((r) => r.promotionId);
        }

        return {
          ...updated,
          productIds: finalProductIds,
          promotionIds: finalPromotionIds,
        };
      });
      await this.maybeBroadcastBanner(result, dto.sendNotification, adminUserId);
      return result;
    } catch (err) {
      rethrowMappedPgError(err);
    }
  }

  /**
   * Menghapus banner oleh admin
   */
  async deleteBanner(id: string) {
    const [deleted] = await this.db
      .delete(banners)
      .where(eq(banners.id, id))
      .returning({ id: banners.id });

    if (!deleted) {
      throw new NotFoundException(`Banner dengan ID '${id}' tidak ditemukan`);
    }

    return { message: `Banner '${id}' berhasil dihapus` };
  }
}
