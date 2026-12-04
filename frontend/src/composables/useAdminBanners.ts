import { computed, onMounted, ref, watch } from 'vue';
import { useToastStore } from '@/stores/toast';
import { compressImageToWebpDataUrl, isAllowedRasterImageFile } from '@/utils/imageWebp';
import { fetchAdminProducts, type V2CatalogProduct } from '@/utils/catalogApi';
import {
  createAdminBannerApi,
  deleteAdminBannerApi,
  fetchAdminBannersFromApi,
  slugifyBannerText,
  updateAdminBannerApi,
  type V2HomeBanner,
  type V2HomeBannerInput,
  type V2HomeBannerTheme,
} from '@/utils/promoStorage';

export interface BannerThemeOption {
  value: V2HomeBannerTheme;
  label: string;
  swatchClass: string;
  bgClass: string;
  badgeClass: string;
  ctaClass: string;
}

export interface BannerFormDraft {
  badge: string;
  title: string;
  subtitle: string;
  content: string;
  imageUrl: string;
  ctaText: string;
  slug: string;
  slugTouched: boolean;
  targetPath: string;
  theme: V2HomeBannerTheme;
  sortOrderInput: string;
  promoCode: string;
  startsAtLocal: string;
  endsAtLocal: string;
  productIds: string[];
  promotionIds: string[];
  isActive: boolean;
  sendNotification: boolean;
}

export type BannerTargetPreset = '/promo' | '/menu' | 'promo-slug';

export const BANNER_THEME_OPTIONS: BannerThemeOption[] = [
  {
    value: 'forest',
    label: 'Forest',
    swatchClass: 'bg-[#0F3822]',
    bgClass: 'bg-gradient-to-br from-[#0F3822] via-[#134329] to-[#092416] border-emerald-800/40',
    badgeClass: 'bg-amber-400/15 text-amber-300 border-amber-300/25',
    ctaClass: 'bg-white text-[#0F3822]',
  },
  {
    value: 'espresso',
    label: 'Espresso',
    swatchClass: 'bg-[#2A2018]',
    bgClass: 'bg-gradient-to-br from-[#2A2018] via-[#382A1F] to-[#1D150F] border-amber-900/40',
    badgeClass: 'bg-amber-300/15 text-amber-200 border-amber-200/25',
    ctaClass: 'bg-amber-300 text-[#2A2018]',
  },
  {
    value: 'sage',
    label: 'Sage',
    swatchClass: 'bg-[#1A4B31]',
    bgClass: 'bg-gradient-to-br from-[#1A4B31] via-[#1E5739] to-[#103320] border-emerald-700/40',
    badgeClass: 'bg-emerald-200/15 text-emerald-100 border-emerald-200/25',
    ctaClass: 'bg-white text-[#1A4B31]',
  },
];

export function getBannerThemeMeta(theme: V2HomeBannerTheme): BannerThemeOption {
  return BANNER_THEME_OPTIONS.find((opt) => opt.value === theme) ?? BANNER_THEME_OPTIONS[0];
}

const SAFE_BANNER_IMAGE_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/i;

export function isValidBannerImageInput(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !/[\u0000-\u001f\u007f\\]/.test(trimmed);
  }
  return SAFE_BANNER_IMAGE_DATA_URL_RE.test(trimmed);
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export function isoToDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const wib = new Date(date.getTime() + WIB_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())}T${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}`;
}

export function datetimeLocalToIso(localVal: string): string | null {
  const trimmed = localVal.trim();
  if (!trimmed) return null;
  let normalized = trimmed;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    normalized = `${trimmed}:00+07:00`;
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    normalized = `${trimmed}+07:00`;
  }
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function formatBannerScheduleBadge(
  startsAt?: string | null,
  endsAt?: string | null,
): string | null {
  if (!startsAt && !endsAt) return null;
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
  if (startsAt && endsAt) return `${fmt(startsAt)} – ${fmt(endsAt)}`;
  if (startsAt) return `Mulai ${fmt(startsAt)}`;
  return `Sampai ${fmt(endsAt!)}`;
}

function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

function sortBanners(list: V2HomeBanner[]): V2HomeBanner[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder);
}

function createEmptyDraft(nextOrder = 1): BannerFormDraft {
  return {
    badge: 'Promo Spesial',
    title: '',
    subtitle: '',
    content: '',
    imageUrl: '',
    ctaText: 'Lihat Promo',
    slug: '',
    slugTouched: false,
    targetPath: '/promo',
    theme: 'forest',
    sortOrderInput: String(nextOrder),
    promoCode: '',
    startsAtLocal: '',
    endsAtLocal: '',
    productIds: [],
    promotionIds: [],
    isActive: true,
    sendNotification: false,
  };
}

export interface UseAdminBannersOptions {
  onStatsChange: (payload: { total: number; active: number }) => void;
}

export function useAdminBanners(options: UseAdminBannersOptions) {
  const toastStore = useToastStore();

  const banners = ref<V2HomeBanner[]>([]);
  const isLoadingBanners = ref(true);
  const loadError = ref<string | null>(null);
  const isSavingBanner = ref(false);
  const togglingBannerId = ref<string | null>(null);
  const isDeletingBanner = ref(false);

  // Form Sheet state
  const isFormSheetOpen = ref(false);
  const editingBannerId = ref<string | null>(null);
  const draft = ref<BannerFormDraft>(createEmptyDraft(1));
  const isCompressingImage = ref(false);

  // Catalog products for multi-select relation
  const catalogProducts = ref<V2CatalogProduct[]>([]);
  const isLoadingCatalogProducts = ref(false);
  const productSearchQuery = ref('');

  // Delete Sheet state
  const isDeleteSheetOpen = ref(false);
  const bannerToDelete = ref<V2HomeBanner | null>(null);

  const filteredCatalogProducts = computed(() => {
    const q = productSearchQuery.value.trim().toLowerCase();
    if (!q) return catalogProducts.value;
    return catalogProducts.value.filter((p) => p.name.toLowerCase().includes(q));
  });

  function emitStats(): void {
    options.onStatsChange({
      total: banners.value.length,
      active: banners.value.filter((b) => b.isActive).length,
    });
  }

  async function loadCatalogProductsIfNeeded(): Promise<void> {
    if (catalogProducts.value.length > 0 || isLoadingCatalogProducts.value) return;
    isLoadingCatalogProducts.value = true;
    try {
      catalogProducts.value = await fetchAdminProducts();
    } catch (err) {
      // Non-blocking: admin tetap bisa mengelola field banner lainnya
      console.warn('[useAdminBanners] Gagal memuat daftar produk katalog:', err);
    } finally {
      isLoadingCatalogProducts.value = false;
    }
  }

  async function refreshBanners(silent = false): Promise<void> {
    if (!silent || banners.value.length === 0) {
      isLoadingBanners.value = true;
    }
    loadError.value = null;
    try {
      banners.value = await fetchAdminBannersFromApi();
      emitStats();
    } catch (err) {
      loadError.value = extractApiErrorMessage(
        err,
        'Gagal memuat daftar banner dari server. Periksa koneksi atau sesi login admin.',
      );
    } finally {
      isLoadingBanners.value = false;
    }
  }

  onMounted(() => {
    void refreshBanners();
    void loadCatalogProductsIfNeeded();
  });

  watch(
    () => draft.value.title,
    (nextTitle) => {
      if (!editingBannerId.value && !draft.value.slugTouched) {
        draft.value.slug = slugifyBannerText(nextTitle);
      }
    },
  );

  function openCreateSheet(): void {
    const nextOrder =
      banners.value.length > 0
        ? Math.max(...banners.value.map((b) => b.sortOrder)) + 1
        : 1;

    editingBannerId.value = null;
    draft.value = createEmptyDraft(nextOrder);
    productSearchQuery.value = '';
    isFormSheetOpen.value = true;
    void loadCatalogProductsIfNeeded();
  }

  function openEditSheet(banner: V2HomeBanner): void {
    editingBannerId.value = banner.id;
    draft.value = {
      badge: banner.badge,
      title: banner.title,
      subtitle: banner.subtitle,
      content: banner.content ?? '',
      imageUrl: banner.imageUrl ?? '',
      ctaText: banner.ctaText,
      slug: banner.slug,
      slugTouched: true,
      targetPath: banner.targetPath,
      theme: banner.theme,
      sortOrderInput: String(banner.sortOrder),
      promoCode: banner.promoCode ?? '',
      startsAtLocal: isoToDatetimeLocal(banner.startsAt),
      endsAtLocal: isoToDatetimeLocal(banner.endsAt),
      productIds: [...(banner.productIds ?? [])],
      promotionIds: [...(banner.promotionIds ?? [])],
      isActive: banner.isActive,
      sendNotification: false,
    };
    productSearchQuery.value = '';
    isFormSheetOpen.value = true;
    void loadCatalogProductsIfNeeded();
  }

  function selectTargetPreset(preset: BannerTargetPreset): void {
    if (preset === 'promo-slug') {
      const slug = slugifyBannerText(draft.value.slug || draft.value.title) || 'promo-spesial';
      draft.value.slug = slug;
      draft.value.targetPath = `/promo/${slug}`;
      return;
    }
    draft.value.targetPath = preset;
  }

  function toggleDraftProductId(productId: string): void {
    if (draft.value.productIds.includes(productId)) {
      draft.value.productIds = draft.value.productIds.filter((id) => id !== productId);
    } else {
      draft.value.productIds = [...draft.value.productIds, productId];
    }
  }

  function toggleDraftPromotionId(promotionId: string): void {
    if (draft.value.promotionIds.includes(promotionId)) {
      draft.value.promotionIds = draft.value.promotionIds.filter((id) => id !== promotionId);
    } else {
      draft.value.promotionIds = [...draft.value.promotionIds, promotionId];
    }
  }

  async function handleBannerImageFile(file: File): Promise<void> {
    if (!isAllowedRasterImageFile(file)) {
      toastStore.error('Format gambar harus PNG, JPG, atau WEBP (SVG tidak diizinkan).');
      return;
    }

    isCompressingImage.value = true;
    try {
      const result = await compressImageToWebpDataUrl(file, {
        maxWidth: 1200,
        maxHeight: 900,
        quality: 0.82,
        maxSizeKb: 1200,
      });
      draft.value.imageUrl = result.dataUrl;
      toastStore.success(`Gambar banner siap (${result.sizeKb} KB)`);
    } catch (err) {
      toastStore.error(extractApiErrorMessage(err, 'Gagal memproses gambar banner.'));
    } finally {
      isCompressingImage.value = false;
    }
  }

  async function handleToggleActive(banner: V2HomeBanner): Promise<void> {
    if (togglingBannerId.value) return;
    togglingBannerId.value = banner.id;
    try {
      const updated = await updateAdminBannerApi(banner.id, { isActive: !banner.isActive });
      banners.value = sortBanners(
        banners.value.map((item) => (item.id === banner.id ? updated : item)),
      );
      emitStats();
      toastStore.success(
        updated.isActive
          ? `Banner "${updated.title}" diaktifkan`
          : `Banner "${updated.title}" dinonaktifkan`,
      );
    } catch (err) {
      toastStore.error(extractApiErrorMessage(err, 'Gagal mengubah status banner di server.'));
    } finally {
      togglingBannerId.value = null;
    }
  }

  async function submitBannerForm(): Promise<void> {
    if (isSavingBanner.value || isCompressingImage.value) return;

    const current = draft.value;
    const cleanBadge = current.badge.trim();
    const cleanTitle = current.title.trim();
    const cleanSubtitle = current.subtitle.trim();
    const cleanContent = current.content.trim();
    const cleanImageUrl = current.imageUrl.trim();
    const cleanCta = current.ctaText.trim();
    const cleanSlug = slugifyBannerText(current.slug || cleanTitle);
    const cleanPath = current.targetPath.trim();
    const sortOrderNum = Math.max(1, Number(current.sortOrderInput.replace(/\D/g, '')) || 1);
    const cleanPromoCode = current.promoCode.trim().toUpperCase();
    const startsAtIso = datetimeLocalToIso(current.startsAtLocal);
    const endsAtIso = datetimeLocalToIso(current.endsAtLocal);

    if (cleanTitle.length < 2) {
      toastStore.error('Judul banner minimal 2 karakter');
      return;
    }
    if (!cleanBadge) {
      toastStore.error('Teks badge banner wajib diisi');
      return;
    }
    if (!cleanCta) {
      toastStore.error('Teks tombol CTA wajib diisi');
      return;
    }
    if (cleanSlug.length < 2) {
      toastStore.error('Slug banner minimal 2 karakter (huruf kecil, angka, tanda hubung)');
      return;
    }
    if (!cleanPath || !cleanPath.startsWith('/') || cleanPath.startsWith('//')) {
      toastStore.error('Rute tujuan harus diawali tanda / tunggal (contoh: /promo)');
      return;
    }
    if (cleanImageUrl && !isValidBannerImageInput(cleanImageUrl)) {
      toastStore.error('URL gambar tidak valid. Gunakan URL https://, path lokal /..., atau upload gambar PNG/JPG/WEBP.');
      return;
    }
    if (current.startsAtLocal.trim() && !startsAtIso) {
      toastStore.error('Format tanggal mulai (startsAt) tidak valid');
      return;
    }
    if (current.endsAtLocal.trim() && !endsAtIso) {
      toastStore.error('Format tanggal berakhir (endsAt) tidak valid');
      return;
    }
    if (startsAtIso && endsAtIso && new Date(endsAtIso).getTime() <= new Date(startsAtIso).getTime()) {
      toastStore.error('Tanggal berakhir harus lebih lambat dari tanggal mulai');
      return;
    }

    const duplicateSlug = banners.value.find(
      (b) => b.slug.toLowerCase() === cleanSlug.toLowerCase() && b.id !== editingBannerId.value,
    );
    if (duplicateSlug) {
      toastStore.error(`Slug "${cleanSlug}" sudah dipakai banner lain`);
      return;
    }

    const input: V2HomeBannerInput = {
      id: editingBannerId.value ?? undefined,
      slug: cleanSlug,
      badge: cleanBadge,
      title: cleanTitle,
      subtitle: cleanSubtitle,
      content: cleanContent || null,
      imageUrl: cleanImageUrl || null,
      ctaText: cleanCta,
      targetPath: cleanPath,
      theme: current.theme,
      isActive: current.isActive,
      sortOrder: sortOrderNum,
      promoCode: cleanPromoCode || null,
      startsAt: startsAtIso,
      endsAt: endsAtIso,
      productIds: [...current.productIds],
      promotionIds: [...current.promotionIds],
      sendNotification: current.sendNotification,
    };

    isSavingBanner.value = true;
    try {
      if (editingBannerId.value) {
        const updated = await updateAdminBannerApi(editingBannerId.value, input);
        banners.value = sortBanners(
          banners.value.map((item) => (item.id === updated.id ? updated : item)),
        );
        toastStore.success(`Banner "${updated.title}" diperbarui`);
      } else {
        const created = await createAdminBannerApi(input);
        banners.value = sortBanners([...banners.value, created]);
        toastStore.success(`Banner "${created.title}" ditambahkan`);
      }
      emitStats();
      isFormSheetOpen.value = false;
    } catch (err) {
      toastStore.error(extractApiErrorMessage(err, 'Gagal menyimpan banner beranda ke server.'));
    } finally {
      isSavingBanner.value = false;
    }
  }

  function openDeleteSheet(banner: V2HomeBanner): void {
    bannerToDelete.value = banner;
    isDeleteSheetOpen.value = true;
  }

  async function confirmDeleteBanner(): Promise<void> {
    if (!bannerToDelete.value || isDeletingBanner.value) return;
    const target = bannerToDelete.value;
    isDeletingBanner.value = true;
    try {
      await deleteAdminBannerApi(target.id);
      banners.value = banners.value.filter((item) => item.id !== target.id);
      emitStats();
      isDeleteSheetOpen.value = false;
      bannerToDelete.value = null;
      toastStore.success(`Banner "${target.title}" dihapus`);
    } catch (err) {
      toastStore.error(extractApiErrorMessage(err, 'Gagal menghapus banner di server.'));
    } finally {
      isDeletingBanner.value = false;
    }
  }

  return {
    banners,
    isLoadingBanners,
    loadError,
    isSavingBanner,
    togglingBannerId,
    isDeletingBanner,
    isFormSheetOpen,
    editingBannerId,
    draft,
    isCompressingImage,
    catalogProducts,
    isLoadingCatalogProducts,
    productSearchQuery,
    filteredCatalogProducts,
    isDeleteSheetOpen,
    bannerToDelete,
    refreshBanners,
    openCreateSheet,
    openEditSheet,
    selectTargetPreset,
    toggleDraftProductId,
    toggleDraftPromotionId,
    handleBannerImageFile,
    handleToggleActive,
    submitBannerForm,
    openDeleteSheet,
    confirmDeleteBanner,
  };
}
