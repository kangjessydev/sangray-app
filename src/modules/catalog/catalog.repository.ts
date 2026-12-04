import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, isNull, or, SQL, sql } from 'drizzle-orm';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import {
  categories,
  orderItems,
  poBatches,
  productAddonGroups,
  productAddonOptions,
  products,
  productVariants,
} from '../../database/schema';
import {
  AtomicUpdateProductDto,
  CatalogQueryDto,
  CreateAddonGroupDto,
  CreateAddonOptionDto,
  CreateCategoryDto,
  CreateProductDto,
  CreateVariantDto,
  UpdateAddonGroupDto,
  UpdateAddonOptionDto,
  UpdateCategoryDto,
  UpdateProductDto,
  UpdateVariantDto,
  validateOriginalPriceRule,
  validateVariantEffectivePrice,
} from './catalog.dto';

export function escapeIlikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export function deriveIsBestSeller(badge: string | null | undefined): boolean {
  if (!badge) return false;
  const normalized = badge.trim().toLowerCase();
  return normalized.includes('best seller') || normalized.includes('terlaris');
}

export function resolveVisibleVariantIds(
  rawIds: string[] | null | undefined,
  variantLookup: Map<string, string>,
  groupName: string,
): string[] | null {
  if (!rawIds || rawIds.length === 0) return null;

  const resolved: string[] = [];
  const seen = new Set<string>();
  for (const rawRef of rawIds) {
    const trimmed = rawRef.trim();
    const mapped = variantLookup.get(trimmed) ?? variantLookup.get(trimmed.toLowerCase());
    if (!mapped) {
      throw new BadRequestException(
        `Referensi varian '${rawRef}' pada visibleVariantIds grup '${groupName}' tidak ditemukan pada produk ini`,
      );
    }
    if (!seen.has(mapped)) {
      seen.add(mapped);
      resolved.push(mapped);
    }
  }
  return resolved.length > 0 ? resolved : null;
}

@Injectable()
export class CatalogRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async listCategories(onlyActive = false) {
    if (onlyActive) {
      return this.db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          description: categories.description,
          imagePath: categories.imagePath,
          sortOrder: categories.sortOrder,
          isActive: categories.isActive,
        })
        .from(categories)
        .where(eq(categories.isActive, true))
        .orderBy(asc(categories.sortOrder), asc(categories.name));
    }

    return this.db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
  }

  async findCategoryById(id: string) {
    const [row] = await this.db.select().from(categories).where(eq(categories.id, id));
    return row ?? null;
  }

  async findPoBatchById(id: string) {
    const [row] = await this.db.select().from(poBatches).where(eq(poBatches.id, id));
    return row ?? null;
  }

  async createCategory(dto: CreateCategoryDto) {
    const [row] = await this.db.insert(categories).values(dto).returning();
    return row;
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    const [row] = await this.db
      .update(categories)
      .set({ ...dto, updatedAt: new Date() })
      .where(eq(categories.id, id))
      .returning();
    return row ?? null;
  }

  async deleteCategory(id: string) {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(categories)
        .where(eq(categories.id, id))
        .for('update');
      if (!existing) return null;

      const [{ productCount }] = await tx
        .select({ productCount: sql<number>`count(*)::int` })
        .from(products)
        .where(eq(products.categoryId, id));

      if (productCount > 0) {
        throw new ConflictException(
          `Kategori '${existing.name}' tidak dapat dihapus karena masih memiliki ${productCount} produk terkait. Pindahkan atau hapus produk terlebih dahulu.`,
        );
      }

      const [deleted] = await tx.delete(categories).where(eq(categories.id, id)).returning();
      return deleted ?? null;
    });
  }

  async listProducts(query: CatalogQueryDto, publicMode = false) {
    const filters: SQL[] = [];
    if (publicMode || !query.includeInactive) {
      filters.push(eq(products.isActive, true));
    }
    if (publicMode) {
      filters.push(or(isNull(products.categoryId), eq(categories.isActive, true))!);
    }
    if (query.availableOnly) {
      filters.push(eq(products.isAvailable, true));
    }
    if (query.categoryId) {
      filters.push(eq(products.categoryId, query.categoryId));
    }
    if (query.search) {
      const pattern = `%${escapeIlikePattern(query.search)}%`;
      filters.push(
        or(
          sql`${products.name} ILIKE ${pattern} ESCAPE '\\'`,
          sql`${products.description} ILIKE ${pattern} ESCAPE '\\'`,
        )!,
      );
    }

    const whereClause = filters.length > 0 ? and(...filters) : undefined;
    const offset = (query.page - 1) * query.limit;

    const [{ total }] = publicMode
      ? await this.db
          .select({ total: sql<number>`count(*)::int` })
          .from(products)
          .leftJoin(categories, eq(products.categoryId, categories.id))
          .where(whereClause)
      : await this.db
          .select({ total: sql<number>`count(*)::int` })
          .from(products)
          .where(whereClause);

    const rows = publicMode
      ? (
          await this.db
            .select({ product: products })
            .from(products)
            .leftJoin(categories, eq(products.categoryId, categories.id))
            .where(whereClause)
            .orderBy(asc(products.sortOrder), asc(products.name))
            .limit(query.limit)
            .offset(offset)
        ).map((r) => r.product)
      : await this.db
          .select()
          .from(products)
          .where(whereClause)
          .orderBy(asc(products.sortOrder), asc(products.name))
          .limit(query.limit)
          .offset(offset);

    const items = await this.hydrateProducts(rows, publicMode);
    return {
      items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async findProductBySlug(slug: string, publicMode = false) {
    const filters: SQL[] = [eq(products.slug, slug)];
    if (publicMode) {
      filters.push(eq(products.isActive, true));
      filters.push(or(isNull(products.categoryId), eq(categories.isActive, true))!);
    }

    if (publicMode) {
      const joinedRows = await this.db
        .select({
          product: products,
          category: {
            id: categories.id,
            name: categories.name,
            slug: categories.slug,
          },
        })
        .from(products)
        .leftJoin(categories, eq(products.categoryId, categories.id))
        .where(and(...filters));

      const first = joinedRows[0];
      if (!first?.product) return null;
      const [hydrated] = await this.hydrateProducts([first.product], true);
      const category = first.category?.id
        ? {
            id: first.category.id,
            name: first.category.name ?? '',
            slug: first.category.slug ?? '',
          }
        : null;
      return { ...hydrated, category };
    }

    const row = (await this.db.select().from(products).where(and(...filters)))[0];
    if (!row) return null;
    const [hydrated] = await this.hydrateProducts([row], false);
    return hydrated;
  }

  async findProductRawById(id: string) {
    const [row] = await this.db.select().from(products).where(eq(products.id, id));
    return row ?? null;
  }

  async findProductById(id: string) {
    const [row] = await this.db.select().from(products).where(eq(products.id, id));
    if (!row) return null;
    const [hydrated] = await this.hydrateProducts([row], false);
    return hydrated;
  }

  private async hydrateProducts(productRows: (typeof products.$inferSelect)[], publicMode: boolean) {
    if (productRows.length === 0) return [];
    const productIds = productRows.map((p) => p.id);

    const variants = await this.db
      .select()
      .from(productVariants)
      .where(inArray(productVariants.productId, productIds))
      .orderBy(asc(productVariants.name));

    const groupFilters: SQL[] = [inArray(productAddonGroups.productId, productIds)];
    if (publicMode) groupFilters.push(eq(productAddonGroups.isActive, true));

    const groups = await this.db
      .select()
      .from(productAddonGroups)
      .where(and(...groupFilters))
      .orderBy(asc(productAddonGroups.sortOrder), asc(productAddonGroups.name));

    const groupIds = groups.map((g) => g.id);
    const options =
      groupIds.length > 0
        ? await this.db
            .select()
            .from(productAddonOptions)
            .where(inArray(productAddonOptions.groupId, groupIds))
            .orderBy(asc(productAddonOptions.sortOrder), asc(productAddonOptions.name))
        : [];

    const optionsByGroup = new Map<string, (typeof productAddonOptions.$inferSelect)[]>();
    for (const opt of options) {
      const mappedOpt = publicMode
        ? ({
            id: opt.id,
            groupId: opt.groupId,
            name: opt.name,
            price: opt.price,
            description: opt.description,
            badge: opt.badge,
            icon: opt.icon,
            isAvailable: opt.isAvailable,
            sortOrder: opt.sortOrder,
            createdAt: opt.createdAt,
            updatedAt: opt.updatedAt,
          } as typeof productAddonOptions.$inferSelect)
        : opt;
      const list = optionsByGroup.get(opt.groupId) ?? [];
      list.push(mappedOpt);
      optionsByGroup.set(opt.groupId, list);
    }

    const groupsByProduct = new Map<
      string,
      Array<(typeof productAddonGroups.$inferSelect) & { options: (typeof productAddonOptions.$inferSelect)[] }>
    >();
    for (const grp of groups) {
      const list = groupsByProduct.get(grp.productId) ?? [];
      if (publicMode) {
        list.push({
          id: grp.id,
          productId: grp.productId,
          name: grp.name,
          minSelections: grp.minSelections,
          maxSelections: grp.maxSelections,
          displayType: grp.displayType,
          visibleVariantIds: grp.visibleVariantIds,
          sortOrder: grp.sortOrder,
          isActive: grp.isActive,
          createdAt: grp.createdAt,
          updatedAt: grp.updatedAt,
          options: optionsByGroup.get(grp.id) ?? [],
        });
      } else {
        list.push({ ...grp, options: optionsByGroup.get(grp.id) ?? [] });
      }
      groupsByProduct.set(grp.productId, list);
    }

    const variantsByProduct = new Map<string, (typeof productVariants.$inferSelect)[]>();
    for (const v of variants) {
      const mappedVar = publicMode
        ? ({
            id: v.id,
            productId: v.productId,
            name: v.name,
            priceAdjustment: v.priceAdjustment,
            icon: v.icon,
            isAvailable: v.isAvailable,
            createdAt: v.createdAt,
            updatedAt: v.updatedAt,
          } as typeof productVariants.$inferSelect)
        : v;
      const list = variantsByProduct.get(v.productId) ?? [];
      list.push(mappedVar);
      variantsByProduct.set(v.productId, list);
    }

    return productRows.map((p) => {
      const isBestSeller = deriveIsBestSeller(p.badge);
      if (publicMode) {
        return {
          id: p.id,
          categoryId: p.categoryId,
          poBatchId: p.poBatchId,
          name: p.name,
          slug: p.slug,
          description: p.description,
          imagePath: p.imagePath,
          price: p.price,
          originalPrice: p.originalPrice,
          badge: p.badge,
          tag: p.tag,
          prepTime: p.prepTime,
          nutritionNote: p.nutritionNote,
          isAvailable: p.isAvailable,
          isActive: p.isActive,
          isPreorder: p.isPreorder,
          preorderLeadDays: p.preorderLeadDays,
          preorderNote: p.preorderNote,
          isBestSeller,
          sortOrder: p.sortOrder,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          variants: variantsByProduct.get(p.id) ?? [],
          addonGroups: groupsByProduct.get(p.id) ?? [],
        };
      }
      return {
        ...p,
        isBestSeller,
        variants: variantsByProduct.get(p.id) ?? [],
        addonGroups: groupsByProduct.get(p.id) ?? [],
      };
    });
  }

  async createProductWithRelations(dto: CreateProductDto) {
    const productId = await this.db.transaction(async (tx) => {
      const { variants, addonGroups, ...productData } = dto;
      const [created] = await tx.insert(products).values(productData).returning();

      const variantLookup = new Map<string, string>();
      if (variants && variants.length > 0) {
        const insertedVariants = await tx
          .insert(productVariants)
          .values(
            variants.map(({ clientKey: _clientKey, ...v }) => ({
              ...v,
              productId: created.id,
            })),
          )
          .returning();

        insertedVariants.forEach((row, idx) => {
          const inputVar = variants[idx];
          variantLookup.set(row.id, row.id);
          variantLookup.set(row.name.trim().toLowerCase(), row.id);
          if (inputVar?.clientKey) {
            variantLookup.set(inputVar.clientKey.trim(), row.id);
            variantLookup.set(inputVar.clientKey.trim().toLowerCase(), row.id);
          }
        });
      }

      if (addonGroups && addonGroups.length > 0) {
        for (const groupDto of addonGroups) {
          const { options, visibleVariantIds, ...groupData } = groupDto;
          if (groupData.minSelections > 0 && (options?.length ?? 0) < groupData.minSelections) {
            throw new BadRequestException(
              `Grup addon '${groupData.name}' membutuhkan minimal ${groupData.minSelections} opsi`,
            );
          }
          const resolvedVisibleIds = resolveVisibleVariantIds(
            visibleVariantIds,
            variantLookup,
            groupData.name,
          );
          const [createdGroup] = await tx
            .insert(productAddonGroups)
            .values({
              ...groupData,
              visibleVariantIds: resolvedVisibleIds,
              productId: created.id,
            })
            .returning();

          if (options && options.length > 0) {
            await tx
              .insert(productAddonOptions)
              .values(options.map((o) => ({ ...o, groupId: createdGroup.id })));
          }
        }
      }

      return created.id;
    });

    return (await this.findProductById(productId))!;
  }

  async updateProduct(id: string, dto: UpdateProductDto) {
    const updatedId = await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(products)
        .where(eq(products.id, id))
        .for('update');
      if (!existing) return null;

      const nextPrice = dto.price ?? existing.price;
      const nextOriginalPrice =
        dto.originalPrice !== undefined ? dto.originalPrice : existing.originalPrice;
      const origErr = validateOriginalPriceRule(nextPrice, nextOriginalPrice);
      if (origErr) {
        throw new BadRequestException(origErr);
      }

      if (dto.price !== undefined) {
        const existingVariants = await tx
          .select()
          .from(productVariants)
          .where(eq(productVariants.productId, id));
        for (const v of existingVariants) {
          const varErr = validateVariantEffectivePrice(dto.price, v.name, v.priceAdjustment);
          if (varErr) {
            throw new BadRequestException(varErr);
          }
        }
      }

      const patchPayload: UpdateProductDto & { poBatchId?: string | null } = { ...dto };
      if (dto.isPreorder === false && dto.poBatchId === undefined) {
        patchPayload.poBatchId = null;
      }

      await tx
        .update(products)
        .set({ ...patchPayload, updatedAt: new Date() })
        .where(eq(products.id, id));
      return id;
    });

    return updatedId ? this.findProductById(updatedId) : null;
  }

  async atomicUpdateProduct(id: string, dto: AtomicUpdateProductDto) {
    const updatedProductId = await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(products)
        .where(eq(products.id, id))
        .for('update');
      if (!existing) return null;

      const { variants: inputVariants, addonGroups: inputAddonGroups, ...rawUpdates } = dto;
      const productUpdates: typeof rawUpdates & { poBatchId?: string | null } = { ...rawUpdates };
      if (productUpdates.isPreorder === false && productUpdates.poBatchId === undefined) {
        productUpdates.poBatchId = null;
      }
      const nextPrice = productUpdates.price ?? existing.price;
      const nextOriginalPrice =
        productUpdates.originalPrice !== undefined
          ? productUpdates.originalPrice
          : existing.originalPrice;

      const origPriceErr = validateOriginalPriceRule(nextPrice, nextOriginalPrice);
      if (origPriceErr) {
        throw new BadRequestException(origPriceErr);
      }

      if (Object.keys(productUpdates).length > 0) {
        await tx
          .update(products)
          .set({ ...productUpdates, updatedAt: new Date() })
          .where(eq(products.id, id));
      }

      const existingVariants = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, id));
      const existingVariantById = new Map(existingVariants.map((v) => [v.id, v]));

      const variantLookup = new Map<string, string>();
      const deletedVariantIds = new Set<string>();

      if (inputVariants !== undefined) {
        const keptVariantIds = new Set<string>();

        for (const v of inputVariants) {
          if (v.id) {
            if (!existingVariantById.has(v.id)) {
              throw new BadRequestException(
                `Varian '${v.id}' tidak ditemukan pada produk ini`,
              );
            }
            keptVariantIds.add(v.id);
          }
          const priceErr = validateVariantEffectivePrice(nextPrice, v.name, v.priceAdjustment);
          if (priceErr) {
            throw new BadRequestException(priceErr);
          }
        }

        // 1. Hapus varian yang dibuang (tolak jika masih direferensikan order_items)
        for (const ev of existingVariants) {
          if (!keptVariantIds.has(ev.id)) {
            deletedVariantIds.add(ev.id);
          }
        }
        if (deletedVariantIds.size > 0) {
          const deletedIdList = Array.from(deletedVariantIds);
          const [{ refCount }] = await tx
            .select({ refCount: sql<number>`count(*)::int` })
            .from(orderItems)
            .where(inArray(orderItems.variantId, deletedIdList));
          if (refCount > 0) {
            throw new ConflictException(
              'Varian yang sedang dipakai pada riwayat pesanan tidak dapat dihapus. Nonaktifkan ketersediaan varian (isAvailable: false) sebagai gantinya.',
            );
          }
          await tx
            .delete(productVariants)
            .where(inArray(productVariants.id, deletedIdList));
        }

        // 2. Phase A: Rename sementara varian yang dipertahankan jika namanya berubah
        // agar tukar nama 2 varian (misal Regular <-> Large) tidak menabrak unique index lower(name)
        const variantsToUpdate = inputVariants.filter(
          (v): v is typeof v & { id: string } => Boolean(v.id),
        );
        for (const v of variantsToUpdate) {
          const prev = existingVariantById.get(v.id)!;
          if (prev.name.trim().toLowerCase() !== v.name.trim().toLowerCase()) {
            await tx
              .update(productVariants)
              .set({ name: `__swap_${v.id}`, updatedAt: new Date() })
              .where(eq(productVariants.id, v.id));
          }
        }

        // 3. Phase B: Update ke nilai final
        for (const v of variantsToUpdate) {
          const [updatedVar] = await tx
            .update(productVariants)
            .set({
              name: v.name,
              priceAdjustment: v.priceAdjustment,
              icon: v.icon ?? null,
              isAvailable: v.isAvailable,
              updatedAt: new Date(),
            })
            .where(eq(productVariants.id, v.id))
            .returning();

          variantLookup.set(updatedVar.id, updatedVar.id);
          variantLookup.set(updatedVar.name.trim().toLowerCase(), updatedVar.id);
          if (v.clientKey) {
            variantLookup.set(v.clientKey.trim(), updatedVar.id);
            variantLookup.set(v.clientKey.trim().toLowerCase(), updatedVar.id);
          }
        }

        // 4. Phase C: Insert varian baru
        const variantsToCreate = inputVariants.filter((v) => !v.id);
        if (variantsToCreate.length > 0) {
          const inserted = await tx
            .insert(productVariants)
            .values(
              variantsToCreate.map(({ id: _id, clientKey: _ck, ...v }) => ({
                ...v,
                productId: id,
              })),
            )
            .returning();

          inserted.forEach((row, idx) => {
            const src = variantsToCreate[idx];
            variantLookup.set(row.id, row.id);
            variantLookup.set(row.name.trim().toLowerCase(), row.id);
            if (src?.clientKey) {
              variantLookup.set(src.clientKey.trim(), row.id);
              variantLookup.set(src.clientKey.trim().toLowerCase(), row.id);
            }
          });
        }
      } else {
        for (const ev of existingVariants) {
          const priceErr = validateVariantEffectivePrice(nextPrice, ev.name, ev.priceAdjustment);
          if (priceErr) {
            throw new BadRequestException(priceErr);
          }
          variantLookup.set(ev.id, ev.id);
          variantLookup.set(ev.name.trim().toLowerCase(), ev.id);
        }
      }

      if (inputAddonGroups !== undefined) {
        const existingGroups = await tx
          .select()
          .from(productAddonGroups)
          .where(eq(productAddonGroups.productId, id));
        const existingGroupById = new Map(existingGroups.map((g) => [g.id, g]));

        const keptGroupIds = new Set<string>();
        for (const g of inputAddonGroups) {
          if (g.id) {
            if (!existingGroupById.has(g.id)) {
              throw new BadRequestException(
                `Grup addon '${g.id}' tidak ditemukan pada produk ini`,
              );
            }
            keptGroupIds.add(g.id);
          }
        }

        const groupsToDelete = existingGroups
          .filter((eg) => !keptGroupIds.has(eg.id))
          .map((eg) => eg.id);
        if (groupsToDelete.length > 0) {
          await tx
            .delete(productAddonGroups)
            .where(inArray(productAddonGroups.id, groupsToDelete));
        }

        for (const groupDto of inputAddonGroups) {
          const { id: groupId, options, visibleVariantIds, ...groupData } = groupDto;
          const resolvedVisibleIds = resolveVisibleVariantIds(
            visibleVariantIds,
            variantLookup,
            groupData.name,
          );

          if (groupId) {
            await tx
              .update(productAddonGroups)
              .set({
                ...groupData,
                visibleVariantIds: resolvedVisibleIds,
                updatedAt: new Date(),
              })
              .where(eq(productAddonGroups.id, groupId));

            const existingOptions = await tx
              .select()
              .from(productAddonOptions)
              .where(eq(productAddonOptions.groupId, groupId));
            const existingOptById = new Map(existingOptions.map((o) => [o.id, o]));

            const keptOptIds = new Set<string>();
            for (const o of options) {
              if (o.id) {
                if (!existingOptById.has(o.id)) {
                  throw new BadRequestException(
                    `Opsi addon '${o.id}' tidak ditemukan pada grup '${groupData.name}'`,
                  );
                }
                keptOptIds.add(o.id);
              }
            }

            const optsToDelete = existingOptions
              .filter((eo) => !keptOptIds.has(eo.id))
              .map((eo) => eo.id);
            if (optsToDelete.length > 0) {
              await tx
                .delete(productAddonOptions)
                .where(inArray(productAddonOptions.id, optsToDelete));
            }

            for (const o of options) {
              if (o.id) {
                const { id: optId, ...optData } = o;
                await tx
                  .update(productAddonOptions)
                  .set({ ...optData, updatedAt: new Date() })
                  .where(eq(productAddonOptions.id, optId));
              } else {
                const { id: _optId, ...optData } = o;
                await tx
                  .insert(productAddonOptions)
                  .values({ ...optData, groupId });
              }
            }
          } else {
            const [createdGroup] = await tx
              .insert(productAddonGroups)
              .values({
                ...groupData,
                visibleVariantIds: resolvedVisibleIds,
                productId: id,
              })
              .returning();

            if (options.length > 0) {
              await tx
                .insert(productAddonOptions)
                .values(options.map(({ id: _optId, ...o }) => ({ ...o, groupId: createdGroup.id })));
            }
          }
        }
      } else if (deletedVariantIds.size > 0) {
        // Bersihkan ID varian yang terhapus dari visibleVariantIds grup addon eksisting
        const existingGroups = await tx
          .select()
          .from(productAddonGroups)
          .where(eq(productAddonGroups.productId, id));

        for (const grp of existingGroups) {
          if (!Array.isArray(grp.visibleVariantIds) || grp.visibleVariantIds.length === 0) continue;
          const filtered = grp.visibleVariantIds.filter((vid) => !deletedVariantIds.has(vid));
          if (filtered.length !== grp.visibleVariantIds.length) {
            await tx
              .update(productAddonGroups)
              .set({
                visibleVariantIds: filtered.length > 0 ? filtered : null,
                updatedAt: new Date(),
              })
              .where(eq(productAddonGroups.id, grp.id));
          }
        }
      }

      return id;
    });

    return updatedProductId ? this.findProductById(updatedProductId) : null;
  }

  async reorderProducts(items: Array<{ id: string; sortOrder: number }>) {
    return this.db.transaction(async (tx) => {
      const ids = items.map((i) => i.id);
      const existing = await tx
        .select({ id: products.id })
        .from(products)
        .where(inArray(products.id, ids));

      if (existing.length !== ids.length) {
        const existingSet = new Set(existing.map((e) => e.id));
        const missing = ids.filter((id) => !existingSet.has(id));
        throw new NotFoundException(`Produk tidak ditemukan untuk reorder: ${missing.join(', ')}`);
      }

      const caseChunks = items.map((i) => sql`WHEN ${products.id} = ${i.id} THEN ${i.sortOrder}`);
      await tx.execute(
        sql`UPDATE ${products}
            SET sort_order = CASE ${sql.join(caseChunks, sql` `)} ELSE sort_order END,
                updated_at = NOW()
            WHERE ${inArray(products.id, ids)}`,
      );

      return { updated: items.length, items };
    });
  }

  async deleteOrArchiveProduct(id: string) {
    const result = await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(products)
        .where(eq(products.id, id))
        .for('update');
      if (!existing) return null;

      const [{ refCount }] = await tx
        .select({ refCount: sql<number>`count(*)::int` })
        .from(orderItems)
        .where(eq(orderItems.productId, id));

      if (refCount > 0) {
        await tx
          .update(products)
          .set({ isActive: false, isAvailable: false, updatedAt: new Date() })
          .where(eq(products.id, id));
        return { deleted: false as const, archived: true as const, id: existing.id };
      }

      const [deleted] = await tx.delete(products).where(eq(products.id, id)).returning();
      return deleted
        ? { deleted: true as const, archived: false as const, id: deleted.id }
        : null;
    });

    if (!result) return null;
    if (result.archived) {
      const product = await this.findProductById(result.id);
      return { ...result, product };
    }
    return result;
  }

  async findVariantById(id: string) {
    const [row] = await this.db.select().from(productVariants).where(eq(productVariants.id, id));
    return row ?? null;
  }

  async listVariantsByProductId(productId: string) {
    return this.db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, productId))
      .orderBy(asc(productVariants.name));
  }

  async createVariant(productId: string, dto: CreateVariantDto) {
    return this.db.transaction(async (tx) => {
      const [product] = await tx
        .select()
        .from(products)
        .where(eq(products.id, productId))
        .for('update');
      if (!product) {
        throw new NotFoundException(`Produk '${productId}' tidak ditemukan`);
      }

      const priceErr = validateVariantEffectivePrice(product.price, dto.name, dto.priceAdjustment);
      if (priceErr) {
        throw new BadRequestException(priceErr);
      }

      const { clientKey: _ck, ...data } = dto;
      const [row] = await tx.insert(productVariants).values({ ...data, productId }).returning();
      return row;
    });
  }

  async updateVariant(id: string, dto: UpdateVariantDto) {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.id, id));
      if (!existing) return null;

      const [product] = await tx
        .select()
        .from(products)
        .where(eq(products.id, existing.productId))
        .for('update');
      if (!product) {
        throw new NotFoundException(`Produk '${existing.productId}' tidak ditemukan`);
      }

      if (dto.priceAdjustment !== undefined) {
        const priceErr = validateVariantEffectivePrice(
          product.price,
          dto.name ?? existing.name,
          dto.priceAdjustment,
        );
        if (priceErr) {
          throw new BadRequestException(priceErr);
        }
      }

      const [row] = await tx
        .update(productVariants)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(productVariants.id, id))
        .returning();
      return row ?? null;
    });
  }

  async deleteVariant(id: string) {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.id, id))
        .for('update');
      if (!existing) return null;

      const [{ refCount }] = await tx
        .select({ refCount: sql<number>`count(*)::int` })
        .from(orderItems)
        .where(eq(orderItems.variantId, id));
      if (refCount > 0) {
        throw new ConflictException(
          `Varian '${existing.name}' tidak dapat dihapus karena masih direferensikan oleh ${refCount} item pesanan. Nonaktifkan varian (isAvailable: false) sebagai gantinya.`,
        );
      }

      const [deleted] = await tx
        .delete(productVariants)
        .where(eq(productVariants.id, id))
        .returning();
      if (!deleted) return null;

      // Bersihkan ID varian dari visibleVariantIds seluruh grup addon produk ini
      const groups = await tx
        .select()
        .from(productAddonGroups)
        .where(eq(productAddonGroups.productId, deleted.productId));

      for (const grp of groups) {
        if (!Array.isArray(grp.visibleVariantIds) || grp.visibleVariantIds.length === 0) continue;
        if (!grp.visibleVariantIds.includes(deleted.id)) continue;
        const filtered = grp.visibleVariantIds.filter((vid) => vid !== deleted.id);
        await tx
          .update(productAddonGroups)
          .set({
            visibleVariantIds: filtered.length > 0 ? filtered : null,
            updatedAt: new Date(),
          })
          .where(eq(productAddonGroups.id, grp.id));
      }

      return deleted;
    });
  }

  async findAddonGroupById(id: string) {
    const [row] = await this.db
      .select()
      .from(productAddonGroups)
      .where(eq(productAddonGroups.id, id));
    return row ?? null;
  }

  async countAddonOptionsByGroupId(groupId: string): Promise<number> {
    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(productAddonOptions)
      .where(eq(productAddonOptions.groupId, groupId));
    return count;
  }

  async createAddonGroup(productId: string, dto: CreateAddonGroupDto) {
    return this.db.transaction(async (tx) => {
      const { options, ...groupData } = dto;
      const [group] = await tx
        .insert(productAddonGroups)
        .values({ ...groupData, productId })
        .returning();

      const insertedOptions =
        options && options.length > 0
          ? await tx
              .insert(productAddonOptions)
              .values(options.map((o) => ({ ...o, groupId: group.id })))
              .returning()
          : [];

      return { ...group, options: insertedOptions };
    });
  }

  async updateAddonGroup(id: string, dto: UpdateAddonGroupDto) {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(productAddonGroups)
        .where(eq(productAddonGroups.id, id))
        .for('update');
      if (!existing) return null;

      const nextMin = dto.minSelections ?? existing.minSelections;
      const nextMax = dto.maxSelections ?? existing.maxSelections;
      const nextDisplayType = dto.displayType ?? existing.displayType;

      if (nextMax < nextMin) {
        throw new BadRequestException('maxSelections harus >= minSelections');
      }
      if ((nextDisplayType === 'radio' || nextDisplayType === 'tab') && nextMax > 1) {
        throw new BadRequestException(
          `Grup addon dengan tampilan '${nextDisplayType}' hanya boleh memiliki maxSelections = 1`,
        );
      }
      if (nextMin > 0) {
        const [{ count: optionCount }] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(productAddonOptions)
          .where(eq(productAddonOptions.groupId, id));
        if (optionCount < nextMin) {
          throw new BadRequestException(
            `Grup addon '${existing.name}' hanya memiliki ${optionCount} opsi, tidak cukup untuk minSelections = ${nextMin}`,
          );
        }
      }

      let nextDto: UpdateAddonGroupDto = dto;
      if (dto.visibleVariantIds !== undefined) {
        const variants = await tx
          .select()
          .from(productVariants)
          .where(eq(productVariants.productId, existing.productId))
          .orderBy(asc(productVariants.name));
        const variantLookup = new Map<string, string>();
        for (const v of variants) {
          variantLookup.set(v.id, v.id);
          variantLookup.set(v.name.trim().toLowerCase(), v.id);
        }
        const resolvedVisibleIds = resolveVisibleVariantIds(
          dto.visibleVariantIds,
          variantLookup,
          dto.name ?? existing.name,
        );
        nextDto = { ...dto, visibleVariantIds: resolvedVisibleIds };
      }

      const [row] = await tx
        .update(productAddonGroups)
        .set({ ...nextDto, updatedAt: new Date() })
        .where(eq(productAddonGroups.id, id))
        .returning();
      return row ?? null;
    });
  }

  async deleteAddonGroup(id: string) {
    const [row] = await this.db
      .delete(productAddonGroups)
      .where(eq(productAddonGroups.id, id))
      .returning();
    return row ?? null;
  }

  async createAddonOption(groupId: string, dto: CreateAddonOptionDto) {
    const [row] = await this.db.insert(productAddonOptions).values({ ...dto, groupId }).returning();
    return row;
  }

  async updateAddonOption(id: string, dto: UpdateAddonOptionDto) {
    const [row] = await this.db
      .update(productAddonOptions)
      .set({ ...dto, updatedAt: new Date() })
      .where(eq(productAddonOptions.id, id))
      .returning();
    return row ?? null;
  }

  async deleteAddonOption(id: string) {
    return this.db.transaction(async (tx) => {
      const [opt] = await tx
        .select()
        .from(productAddonOptions)
        .where(eq(productAddonOptions.id, id))
        .for('update');
      if (!opt) return null;

      const [group] = await tx
        .select()
        .from(productAddonGroups)
        .where(eq(productAddonGroups.id, opt.groupId))
        .for('update');

      if (group && group.minSelections > 0) {
        const [{ count }] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(productAddonOptions)
          .where(eq(productAddonOptions.groupId, opt.groupId));

        if (count - 1 < group.minSelections) {
          throw new BadRequestException(
            `Opsi '${opt.name}' tidak dapat dihapus karena grup addon '${group.name}' mensyaratkan minimal ${group.minSelections} opsi (tersisa ${count - 1})`,
          );
        }
      }

      const [deleted] = await tx
        .delete(productAddonOptions)
        .where(eq(productAddonOptions.id, id))
        .returning();
      return deleted ?? null;
    });
  }
}
