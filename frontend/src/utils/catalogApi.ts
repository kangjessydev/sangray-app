import { request } from '@/api/client';
import {
  slugifyV2,
  type V2AddonDisplayType,
  type V2CatalogCategory,
  type V2CatalogProduct,
  type V2OptionIcon,
  type V2ProductAddonGroup,
  type V2ProductAddonOption,
  type V2ProductVariant,
} from './catalogStorage';

export type {
  V2AddonDisplayType,
  V2CatalogCategory,
  V2CatalogProduct,
  V2OptionIcon,
  V2ProductAddonGroup,
  V2ProductAddonOption,
  V2ProductVariant,
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_ICONS = new Set<V2OptionIcon>(['snowflake', 'flame', 'coffee', 'sparkles']);
const VALID_DISPLAY_TYPES = new Set<V2AddonDisplayType>(['tab', 'radio', 'checkbox']);

export function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

interface ApiCategoryRow {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imagePath?: string | null;
  sortOrder?: number | null;
  isActive?: boolean | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

interface ApiVariantRow {
  id: string;
  productId?: string;
  name: string;
  priceAdjustment: string | number | bigint;
  icon?: string | null;
  isAvailable?: boolean | null;
}

interface ApiAddonOptionRow {
  id: string;
  groupId?: string;
  name: string;
  price: string | number | bigint;
  description?: string | null;
  badge?: string | null;
  icon?: string | null;
  isAvailable?: boolean | null;
  sortOrder?: number | null;
}

interface ApiAddonGroupRow {
  id: string;
  productId?: string;
  name: string;
  minSelections?: number | null;
  maxSelections?: number | null;
  displayType?: string | null;
  visibleVariantIds?: string[] | null;
  sortOrder?: number | null;
  isActive?: boolean | null;
  options?: ApiAddonOptionRow[];
}

interface ApiProductRow {
  id: string;
  categoryId?: string | null;
  poBatchId?: string | null;
  name: string;
  slug: string;
  description?: string | null;
  imagePath?: string | null;
  price: string | number | bigint;
  originalPrice?: string | number | bigint | null;
  badge?: string | null;
  tag?: string | null;
  prepTime?: string | null;
  nutritionNote?: string | null;
  isAvailable?: boolean | null;
  isActive?: boolean | null;
  isPreorder?: boolean | null;
  preorderLeadDays?: number | null;
  preorderNote?: string | null;
  isBestSeller?: boolean | null;
  sortOrder?: number | null;
  category?: { id: string; name: string; slug: string } | null;
  variants?: ApiVariantRow[];
  addonGroups?: ApiAddonGroupRow[];
  createdAt?: string | null;
  updatedAt?: string | null;
}

interface ApiPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface ApiPaginatedProductsResponse {
  items: ApiProductRow[];
  meta: ApiPaginationMeta;
}

interface ApiPublicCatalogResponse extends ApiPaginatedProductsResponse {
  categories: ApiCategoryRow[];
}

function parseMoneyToNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round(value) : fallback;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    if (/^-?\d+$/.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 10);
      return Number.isFinite(parsed) ? parsed : fallback;
    }
    const parsedFloat = Number(trimmed);
    return Number.isFinite(parsedFloat) ? Math.round(parsedFloat) : fallback;
  }
  return fallback;
}

function parseNullableMoneyToNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = parseMoneyToNumber(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function toNonNegativeMoneyString(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return String(safe);
}

function toSignedMoneyString(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return String(safe);
}

function normalizeNullableText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionIcon(value: unknown): V2OptionIcon | null {
  if (typeof value === 'string' && VALID_ICONS.has(value as V2OptionIcon)) {
    return value as V2OptionIcon;
  }
  return null;
}

function normalizeDisplayType(value: unknown, maxSelections?: number | null): V2AddonDisplayType {
  if (typeof value === 'string' && VALID_DISPLAY_TYPES.has(value as V2AddonDisplayType)) {
    return value as V2AddonDisplayType;
  }
  return Number(maxSelections ?? 1) > 1 ? 'checkbox' : 'radio';
}

function normalizeIsoTimestamp(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value;
  return new Date().toISOString();
}

export function mapApiCategory(row: ApiCategoryRow): V2CatalogCategory {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description ?? '',
    imagePath: row.imagePath ?? null,
    sortOrder: Number(row.sortOrder ?? 0),
    isActive: row.isActive !== false,
    createdAt: normalizeIsoTimestamp(row.createdAt),
    updatedAt: normalizeIsoTimestamp(row.updatedAt),
  };
}

export function mapApiVariant(row: ApiVariantRow): V2ProductVariant {
  return {
    id: row.id,
    name: row.name,
    priceAdjustment: parseMoneyToNumber(row.priceAdjustment, 0),
    isAvailable: row.isAvailable !== false,
    icon: normalizeOptionIcon(row.icon),
  };
}

export function mapApiAddonOption(row: ApiAddonOptionRow): V2ProductAddonOption {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    badge: row.badge ?? null,
    icon: normalizeOptionIcon(row.icon),
    price: Math.max(0, parseMoneyToNumber(row.price, 0)),
    isAvailable: row.isAvailable !== false,
    sortOrder: Number(row.sortOrder ?? 0),
  };
}

export function mapApiAddonGroup(row: ApiAddonGroupRow): V2ProductAddonGroup {
  const minSelections = Math.max(0, Number(row.minSelections ?? 0));
  const maxSelections = Math.max(minSelections || 1, Number(row.maxSelections ?? 1));
  const visibleVariantIds =
    Array.isArray(row.visibleVariantIds) && row.visibleVariantIds.length > 0
      ? row.visibleVariantIds.filter((id) => typeof id === 'string' && id.trim().length > 0)
      : null;

  return {
    id: row.id,
    name: row.name,
    displayType: normalizeDisplayType(row.displayType, maxSelections),
    visibleVariantIds: visibleVariantIds && visibleVariantIds.length > 0 ? visibleVariantIds : null,
    minSelections,
    maxSelections,
    sortOrder: Number(row.sortOrder ?? 0),
    isActive: row.isActive !== false,
    options: (row.options ?? [])
      .map(mapApiAddonOption)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
  };
}

export function mapApiProduct(row: ApiProductRow): V2CatalogProduct {
  const badgeLower = (row.badge ?? '').trim().toLowerCase();
  const isBestSeller =
    typeof row.isBestSeller === 'boolean'
      ? row.isBestSeller
      : badgeLower.includes('best seller') || badgeLower.includes('terlaris');
  const price = Math.max(0, parseMoneyToNumber(row.price, 0));
  const originalPrice = parseNullableMoneyToNumber(row.originalPrice);

  return {
    id: row.id,
    categoryId: row.categoryId ?? null,
    poBatchId: row.poBatchId ?? null,
    name: row.name,
    slug: row.slug,
    description: row.description ?? '',
    imagePath: row.imagePath ?? '',
    price,
    originalPrice: originalPrice !== null && originalPrice >= 0 ? originalPrice : null,
    isAvailable: row.isAvailable !== false,
    isActive: row.isActive !== false,
    isPreorder: Boolean(row.isPreorder),
    preorderLeadDays: Math.max(1, Number(row.preorderLeadDays ?? 1)),
    preorderNote: row.preorderNote ?? null,
    isBestSeller,
    sortOrder: Number(row.sortOrder ?? 0),
    badge: row.badge ?? null,
    tag: row.tag ?? null,
    prepTime: row.prepTime ?? null,
    nutritionNote: row.nutritionNote ?? null,
    variants: (row.variants ?? []).map(mapApiVariant),
    addonGroups: (row.addonGroups ?? [])
      .map(mapApiAddonGroup)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    createdAt: normalizeIsoTimestamp(row.createdAt),
    updatedAt: normalizeIsoTimestamp(row.updatedAt),
  };
}

// ============================================================================
// PUBLIC CATALOG API (Dipakai di Fase Live-1B Customer Views)
// ============================================================================

export interface CatalogQueryParams {
  search?: string;
  categoryId?: string;
  availableOnly?: boolean;
  includeInactive?: boolean;
}

function buildCatalogQueryString(page: number, limit: number, params?: CatalogQueryParams): string {
  const searchParams = new URLSearchParams();
  searchParams.set('page', String(page));
  searchParams.set('limit', String(limit));
  if (params?.search?.trim()) searchParams.set('search', params.search.trim());
  if (params?.categoryId && isUuid(params.categoryId)) searchParams.set('categoryId', params.categoryId);
  if (params?.availableOnly !== undefined) searchParams.set('availableOnly', String(params.availableOnly));
  if (params?.includeInactive !== undefined) searchParams.set('includeInactive', String(params.includeInactive));
  return searchParams.toString();
}

export async function fetchPublicCatalog(params?: {
  search?: string;
  categoryId?: string;
  availableOnly?: boolean;
}): Promise<{ categories: V2CatalogCategory[]; products: V2CatalogProduct[] }> {
  const limit = 100;
  const firstRes = await request<ApiPublicCatalogResponse>(
    `/catalog?${buildCatalogQueryString(1, limit, params)}`,
  );

  const categories = (firstRes.categories ?? [])
    .map(mapApiCategory)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const allItems: ApiProductRow[] = [...(firstRes.items ?? [])];
  const totalPages = Math.max(1, Number(firstRes.meta?.totalPages ?? 1));

  for (let page = 2; page <= totalPages; page++) {
    const nextRes = await request<ApiPublicCatalogResponse>(
      `/catalog?${buildCatalogQueryString(page, limit, params)}`,
    );
    allItems.push(...(nextRes.items ?? []));
  }

  const products = allItems
    .map(mapApiProduct)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));

  return { categories, products };
}

export type PublicProductDetailResult = V2CatalogProduct & {
  category?: { id: string; name: string; slug: string } | null;
};

export async function fetchPublicProductBySlug(slug: string): Promise<PublicProductDetailResult> {
  const row = await request<ApiProductRow>(`/catalog/${encodeURIComponent(slug)}`);
  const mapped = mapApiProduct(row);
  if (row.category !== undefined) {
    return { ...mapped, category: row.category };
  }
  return mapped;
}

// ============================================================================
// ADMIN CATEGORY API
// ============================================================================

export interface CreateAdminCategoryInput {
  name: string;
  slug?: string;
  description?: string | null;
  imagePath?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

export interface UpdateAdminCategoryInput {
  name?: string;
  slug?: string;
  description?: string | null;
  imagePath?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

export async function fetchAdminCategories(): Promise<V2CatalogCategory[]> {
  const rows = await request<ApiCategoryRow[]>('/admin/catalog/categories');
  return (rows ?? [])
    .map(mapApiCategory)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));
}

export async function createAdminCategory(input: CreateAdminCategoryInput): Promise<V2CatalogCategory> {
  const trimmedName = input.name.trim();
  const resolvedSlug = slugifyV2(input.slug?.trim() || trimmedName);
  const payload = {
    name: trimmedName,
    slug: resolvedSlug,
    description: normalizeNullableText(input.description),
    imagePath: normalizeNullableText(input.imagePath),
    sortOrder: Math.max(0, Math.floor(Number(input.sortOrder ?? 0))),
    isActive: input.isActive ?? true,
  };

  const row = await request<ApiCategoryRow>('/admin/catalog/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return mapApiCategory(row);
}

export async function updateAdminCategory(
  id: string,
  input: UpdateAdminCategoryInput,
): Promise<V2CatalogCategory> {
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name.trim();
  if (input.slug !== undefined) payload.slug = slugifyV2(input.slug);
  if (input.description !== undefined) payload.description = normalizeNullableText(input.description);
  if (input.imagePath !== undefined) payload.imagePath = normalizeNullableText(input.imagePath);
  if (input.sortOrder !== undefined) payload.sortOrder = Math.max(0, Math.floor(Number(input.sortOrder)));
  if (input.isActive !== undefined) payload.isActive = Boolean(input.isActive);

  const row = await request<ApiCategoryRow>(`/admin/catalog/categories/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return mapApiCategory(row);
}

export async function deleteAdminCategory(id: string): Promise<{ deleted: boolean; id: string }> {
  return request<{ deleted: boolean; id: string }>(`/admin/catalog/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// ============================================================================
// ADMIN PRODUCT, VARIANT, & ADDON API
// ============================================================================

export async function fetchAdminProductCount(): Promise<number> {
  const res = await request<ApiPaginatedProductsResponse>(
    `/admin/catalog/products?${buildCatalogQueryString(1, 1, { includeInactive: true })}`,
  );
  return Math.max(0, Number(res.meta?.total ?? res.items?.length ?? 0));
}

export async function fetchAdminProducts(params?: CatalogQueryParams): Promise<V2CatalogProduct[]> {
  const limit = 100;
  const effectiveParams: CatalogQueryParams = {
    includeInactive: true,
    ...params,
  };

  const firstRes = await request<ApiPaginatedProductsResponse>(
    `/admin/catalog/products?${buildCatalogQueryString(1, limit, effectiveParams)}`,
  );

  const allItems: ApiProductRow[] = [...(firstRes.items ?? [])];
  const totalPages = Math.max(1, Number(firstRes.meta?.totalPages ?? 1));

  for (let page = 2; page <= totalPages; page++) {
    const nextRes = await request<ApiPaginatedProductsResponse>(
      `/admin/catalog/products?${buildCatalogQueryString(page, limit, effectiveParams)}`,
    );
    allItems.push(...(nextRes.items ?? []));
  }

  return allItems
    .map(mapApiProduct)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));
}

export async function fetchAdminProductById(id: string): Promise<V2CatalogProduct> {
  const row = await request<ApiProductRow>(`/admin/catalog/products/${encodeURIComponent(id)}`);
  return mapApiProduct(row);
}

export async function toggleAdminProductAvailability(
  id: string,
  isAvailable: boolean,
): Promise<V2CatalogProduct> {
  const row = await request<ApiProductRow>(
    `/admin/catalog/products/${encodeURIComponent(id)}/availability`,
    {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable: Boolean(isAvailable) }),
    },
  );
  return mapApiProduct(row);
}

export async function reorderAdminProducts(
  items: Array<{ id: string; sortOrder: number }>,
): Promise<{ updated: number; items: Array<{ id: string; sortOrder: number }> }> {
  return request<{ updated: number; items: Array<{ id: string; sortOrder: number }> }>(
    '/admin/catalog/products/reorder',
    {
      method: 'PATCH',
      body: JSON.stringify({
        items: items.map((item) => ({
          id: item.id,
          sortOrder: Math.max(0, Math.floor(Number(item.sortOrder) || 0)),
        })),
      }),
    },
  );
}

export interface DeleteAdminProductResult {
  deleted: boolean;
  archived: boolean;
  id: string;
  product?: V2CatalogProduct | null;
}

export async function deleteAdminProduct(id: string): Promise<DeleteAdminProductResult> {
  const res = await request<{
    deleted?: boolean;
    archived?: boolean;
    id: string;
    product?: ApiProductRow | null;
  }>(`/admin/catalog/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return {
    deleted: Boolean(res.deleted),
    archived: Boolean(res.archived),
    id: res.id,
    product: res.product ? mapApiProduct(res.product) : null,
  };
}

export interface SaveAdminProductInput {
  categoryId: string | null;
  poBatchId?: string | null;
  name: string;
  slug: string;
  description: string;
  imagePath: string;
  price: number;
  originalPrice: number | null;
  badge?: string | null;
  tag?: string | null;
  prepTime?: string | null;
  nutritionNote?: string | null;
  isAvailable: boolean;
  isActive: boolean;
  isPreorder: boolean;
  preorderLeadDays: number;
  preorderNote: string | null;
  sortOrder: number;
  variants: V2ProductVariant[];
  addonGroups: V2ProductAddonGroup[];
}

function buildProductBasePayload(input: SaveAdminProductInput) {
  return {
    categoryId: input.categoryId && isUuid(input.categoryId) ? input.categoryId : null,
    poBatchId: input.poBatchId && isUuid(input.poBatchId) ? input.poBatchId : null,
    name: input.name.trim(),
    slug: slugifyV2(input.slug.trim() || input.name.trim()),
    description: normalizeNullableText(input.description),
    imagePath: normalizeNullableText(input.imagePath),
    price: toNonNegativeMoneyString(input.price),
    originalPrice:
      input.originalPrice !== null && input.originalPrice !== undefined
        ? toNonNegativeMoneyString(input.originalPrice)
        : null,
    badge: normalizeNullableText(input.badge),
    tag: normalizeNullableText(input.tag),
    prepTime: normalizeNullableText(input.prepTime),
    nutritionNote: normalizeNullableText(input.nutritionNote),
    isAvailable: Boolean(input.isAvailable),
    isActive: Boolean(input.isActive),
    isPreorder: Boolean(input.isPreorder),
    preorderLeadDays: input.isPreorder ? Math.max(1, Math.floor(Number(input.preorderLeadDays) || 1)) : 1,
    preorderNote: input.isPreorder ? normalizeNullableText(input.preorderNote) : null,
    sortOrder: Math.max(0, Math.floor(Number(input.sortOrder) || 0)),
  };
}

function buildVariantPayload(
  v: V2ProductVariant,
  options?: { existingId?: string; includeClientKey?: boolean },
) {
  const payload: {
    id?: string;
    clientKey?: string;
    name: string;
    priceAdjustment: string;
    icon: V2OptionIcon | null;
    isAvailable: boolean;
  } = {
    name: v.name.trim(),
    priceAdjustment: toSignedMoneyString(Number(v.priceAdjustment) || 0),
    icon: normalizeOptionIcon(v.icon),
    isAvailable: Boolean(v.isAvailable),
  };
  if (options?.existingId) {
    payload.id = options.existingId;
  }
  if (options?.includeClientKey && v.id && v.id.trim().length > 0) {
    payload.clientKey = v.id.trim().slice(0, 120);
  }
  return payload;
}

function buildAddonOptionPayload(
  o: V2ProductAddonOption,
  sortOrder: number,
  displayType: V2AddonDisplayType,
  existingId?: string,
) {
  const payload: {
    id?: string;
    name: string;
    price: string;
    description: string | null;
    badge: string | null;
    icon: V2OptionIcon | null;
    isAvailable: boolean;
    sortOrder: number;
  } = {
    name: o.name.trim(),
    price: toNonNegativeMoneyString(Math.max(0, Number(o.price) || 0)),
    description: normalizeNullableText(o.description),
    badge: normalizeNullableText(o.badge),
    icon: displayType === 'tab' ? normalizeOptionIcon(o.icon) : null,
    isAvailable: Boolean(o.isAvailable),
    sortOrder: Math.max(0, Math.floor(sortOrder)),
  };
  if (existingId) {
    payload.id = existingId;
  }
  return payload;
}

function buildAddonGroupBasePayload(
  g: V2ProductAddonGroup,
  sortOrder: number,
  visibleVariantIds: string[] | null,
) {
  const rawMin = Math.max(0, Math.floor(Number(g.minSelections) || 0));
  const rawMax = Math.max(rawMin || 1, Math.floor(Number(g.maxSelections) || 1));
  const displayType = normalizeDisplayType(g.displayType, rawMax);
  const maxSelections = displayType === 'radio' || displayType === 'tab' ? 1 : rawMax;
  const minSelections = Math.min(rawMin, maxSelections);

  return {
    name: g.name.trim(),
    minSelections,
    maxSelections,
    displayType,
    visibleVariantIds:
      visibleVariantIds && visibleVariantIds.length > 0 ? visibleVariantIds : null,
    sortOrder: Math.max(0, Math.floor(sortOrder)),
    isActive: Boolean(g.isActive),
  };
}

function normalizeVisibleVariantIdsInput(
  ids: string[] | null | undefined,
  validVariantKeys: Set<string>,
): string[] | null {
  if (!Array.isArray(ids) || ids.length === 0) return null;
  const cleaned: string[] = [];
  for (const raw of ids) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed && validVariantKeys.has(trimmed) && !cleaned.includes(trimmed)) {
      cleaned.push(trimmed);
    }
  }
  return cleaned.length > 0 ? cleaned : null;
}

export async function saveAdminProductFull(
  input: SaveAdminProductInput,
  existingProduct?: V2CatalogProduct | null,
): Promise<V2CatalogProduct> {
  const basePayload = buildProductBasePayload(input);
  const validVariantKeys = new Set(
    input.variants.map((v) => v.id?.trim()).filter((id): id is string => Boolean(id)),
  );

  // =========================================================================
  // MODE CREATE PRODUK BARU (1 transaksi atomik POST /admin/catalog/products)
  // =========================================================================
  if (!existingProduct) {
    const createPayload = {
      ...basePayload,
      variants: input.variants.map((v) => buildVariantPayload(v, { includeClientKey: true })),
      addonGroups: input.addonGroups.map((g, gIdx) => {
        const visibleIds = normalizeVisibleVariantIdsInput(g.visibleVariantIds, validVariantKeys);
        const groupBase = buildAddonGroupBasePayload(g, gIdx + 1, visibleIds);
        return {
          ...groupBase,
          options: g.options.map((o, oIdx) =>
            buildAddonOptionPayload(o, oIdx + 1, groupBase.displayType),
          ),
        };
      }),
    };

    const created = await request<ApiProductRow>('/admin/catalog/products', {
      method: 'POST',
      body: JSON.stringify(createPayload),
    });
    return mapApiProduct(created);
  }

  // =========================================================================
  // MODE UPDATE PRODUK EKSISTING (1 transaksi atomik PUT /admin/catalog/products/:id)
  // =========================================================================
  const productId = existingProduct.id;
  const existingVariantIds = new Set(existingProduct.variants.map((v) => v.id));
  const existingGroupsById = new Map(existingProduct.addonGroups.map((g) => [g.id, g]));

  const atomicPayload = {
    ...basePayload,
    variants: input.variants.map((v) => {
      const existingId = isUuid(v.id) && existingVariantIds.has(v.id) ? v.id : undefined;
      return buildVariantPayload(v, { existingId, includeClientKey: true });
    }),
    addonGroups: input.addonGroups.map((g, gIdx) => {
      const existingGrp = isUuid(g.id) ? existingGroupsById.get(g.id) : undefined;
      const existingOptionIds = new Set((existingGrp?.options ?? []).map((o) => o.id));
      const visibleIds = normalizeVisibleVariantIdsInput(g.visibleVariantIds, validVariantKeys);
      const groupBase = buildAddonGroupBasePayload(g, gIdx + 1, visibleIds);

      return {
        ...(existingGrp ? { id: existingGrp.id } : {}),
        ...groupBase,
        options: g.options.map((o, oIdx) => {
          const existingOptId = isUuid(o.id) && existingOptionIds.has(o.id) ? o.id : undefined;
          return buildAddonOptionPayload(o, oIdx + 1, groupBase.displayType, existingOptId);
        }),
      };
    }),
  };

  const updated = await request<ApiProductRow>(
    `/admin/catalog/products/${encodeURIComponent(productId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(atomicPayload),
    },
  );
  return mapApiProduct(updated);
}
