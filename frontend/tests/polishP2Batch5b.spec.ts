import { createApp, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockFetchPublicPromosFromApi = vi.fn();
const mockFetchPublicBannersFromApi = vi.fn();
const mockFetchPublicCatalog = vi.fn();
const mockEvaluateStoreLiveStatus = vi.fn();
const mockFetchOperationalSettingsFromApi = vi.fn();

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useRoute: () => ({ path: '/promo', name: 'promo', query: {}, params: {} }),
  RouterLink: {
    props: ['to'],
    template: '<a><slot /></a>',
  },
}));

vi.mock('@/components/BottomSheet.vue', () => ({
  default: {
    props: ['open', 'title'],
    template: '<div v-if="open"><slot /><slot name="footer" /></div>',
  },
}));

vi.mock('@/components/AppHeader.vue', () => ({ default: { template: '<header />' } }));
vi.mock('@/components/FloatingCartBar.vue', () => ({ default: { template: '<div />' } }));
vi.mock('@/components/ShareMenuDrawer.vue', () => ({ default: { template: '<div />' } }));
vi.mock('@/components/ProfileQuickDrawer.vue', () => ({ default: { template: '<div />' } }));
vi.mock('@/components/product/ProductHeroInfoSection.vue', () => ({ default: { template: '<div />' } }));
vi.mock('@/components/product/ProductCustomizationSection.vue', () => ({ default: { template: '<div />' } }));

vi.mock('@/stores/toast', () => ({
  useToastStore: () => ({
    success: vi.fn(),
    error: vi.fn(),
    copied: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('@/api/client', () => ({
  formatRupiah: (val: unknown) => `Rp ${Number(val || 0).toLocaleString('id-ID')}`,
  request: vi.fn().mockResolvedValue({}),
}));

vi.mock('@/utils/operationalStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/operationalStorage')>();
  return {
    ...actual,
    loadStoreOperations: () => ({
      isStoreOpen: false,
      closedNote: 'Sedang istirahat',
      weeklySchedule: [],
    }),
    fetchOperationalSettingsFromApi: (...args: unknown[]) =>
      mockFetchOperationalSettingsFromApi(...args),
    subscribeOperationalSettingsUpdated: () => () => {},
    evaluateStoreLiveStatus: (...args: unknown[]) => mockEvaluateStoreLiveStatus(...args),
  };
});

vi.mock('@/composables/useProductDetail', async () => {
  const { ref, computed } = await import('vue');
  return {
    useProductDetail: () => ({
      router: { push: vi.fn() },
      editingCartItem: ref(null),
      currentProduct: ref({
        id: 'prod-1',
        name: 'Kopi Susu',
        slug: 'kopi-susu',
        price: 20000,
        isAvailable: true,
        isActive: true,
        variants: [
          { id: 'v-1', name: 'Regular', price: 20000, isAvailable: false },
        ],
        addonGroups: [],
      }),
      currentCategory: ref({ id: 'cat-1', name: 'Kopi' }),
      productLoading: ref(false),
      productError: ref(null),
      isFavorite: ref(false),
      selectedVariantId: ref(''),
      selectedAddonIds: ref({}),
      kitchenNotes: ref(''),
      quantity: ref(1),
      isCartSegregationSheetOpen: ref(false),
      segregationReason: ref(''),
      isShareDrawerOpen: ref(false),
      isProfileDrawerOpen: ref(false),
      activeAddonGroups: computed(() => []),
      missingRequiredGroups: computed(() => []),
      hasOutOfStockRequiredGroup: computed(() => false),
      isSelectionValid: computed(() => false),
      totalPriceFormatted: computed(() => '20.000'),
      discountPercent: computed(() => 0),
      shareProductData: computed(() => null),
      loadProductBySlug: vi.fn(),
      handleBack: vi.fn(),
      handleToggleFavorite: vi.fn(),
      selectVariant: vi.fn(),
      selectSingleOption: vi.fn(),
      toggleCheckboxOption: vi.fn(),
      handleShare: vi.fn(),
      handleAddToCart: vi.fn(),
      confirmReplaceCart: vi.fn(),
      cancelReplaceCart: vi.fn(),
    }),
  };
});

vi.mock('@/utils/promoStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/promoStorage')>();
  return {
    ...actual,
    fetchPublicPromosFromApi: (...args: unknown[]) => mockFetchPublicPromosFromApi(...args),
    fetchPublicBannersFromApi: (...args: unknown[]) => mockFetchPublicBannersFromApi(...args),
    isPromoCurrentlyUsable: () => true,
  };
});

vi.mock('@/utils/catalogApi', () => ({
  fetchPublicCatalog: (...args: unknown[]) => mockFetchPublicCatalog(...args),
}));

import ProductDetailView from '@/views/ProductDetailView.vue';
import VoucherDetailSheet from '@/components/VoucherDetailSheet.vue';
import PromoView from '@/views/PromoView.vue';

async function flushUi() {
  for (let i = 0; i < 4; i += 1) {
    await Promise.resolve();
    await nextTick();
  }
}

describe('Batch 5B: ProductDetailView, VoucherDetailSheet, & PromoView', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    container = document.createElement('div');
    document.body.appendChild(container);
    mockFetchOperationalSettingsFromApi.mockResolvedValue({ synced: true });
    mockEvaluateStoreLiveStatus.mockReturnValue({
      isOpenNow: false,
      reason: 'temporary_closed',
      closedNote: 'Kafe sedang tutup sementara',
      detailText: 'Buka lagi besok 09:00 WIB',
      nextOpenInfo: 'Buka besok 09.00',
    });
    mockFetchPublicPromosFromApi.mockResolvedValue([
      {
        id: 'p-qris',
        code: 'QRIS10',
        title: 'Promo QRIS',
        description: 'Hemat pakai QRIS',
        promoType: 'payment_method',
        discountType: 'fixed',
        discountValue: 5000,
        maxDiscountAmount: null,
        minSubtotal: 20000,
        isStackable: true,
        targetPaymentMethod: 'gopay_qris',
        targetDeliveryType: null,
        validUntil: null,
        terms: '',
        howToUse: '',
        isActive: true,
      },
      {
        id: 'p-cod',
        code: 'CODLEGACY',
        title: 'Promo COD Lama',
        description: 'Seharusnya tidak tampil',
        promoType: 'payment_method',
        discountType: 'fixed',
        discountValue: 5000,
        maxDiscountAmount: null,
        minSubtotal: 20000,
        isStackable: true,
        targetPaymentMethod: 'cash',
        targetDeliveryType: null,
        validUntil: null,
        terms: '',
        howToUse: '',
        isActive: true,
      },
    ]);
    mockFetchPublicBannersFromApi.mockResolvedValue([
      {
        id: 'ban-1',
        slug: 'promo-kopi',
        badge: 'Promo Spesial',
        title: 'Ngopi Hemat Pagi',
        subtitle: '',
        content: 'Nikmati kopi susu pilihan setiap pagi.',
        imageUrl: 'https://cdn.sangray.id/banner-pagi.webp',
        ctaText: 'Cek Promo',
        targetPath: '/promo',
        theme: 'forest',
        sortOrder: 1,
        isActive: true,
      },
    ]);
    mockFetchPublicCatalog.mockResolvedValue({ categories: [], products: [] });
  });

  afterEach(() => {
    container.remove();
  });

  it('ProductDetailView menampilkan indikator Kafe Sedang Tutup, CTA Varian Sedang Habis, & disabled pada tombol Minus saat qty 1', async () => {
    const app = createApp(ProductDetailView);
    app.mount(container);
    await flushUi();

    const text = container.textContent ?? '';
    expect(text).toContain('Kafe Sedang Tutup');
    expect(text).toContain('Varian Sedang Habis');
    expect(text).not.toContain('+ Tambah Pesanan');

    const minusBtn = container.querySelector('button[aria-label="Kurangi jumlah pesanan"]') as HTMLButtonElement | null;
    expect(minusBtn?.disabled).toBe(true);

    app.unmount();
  });

  it('VoucherDetailSheet tidak menampilkan label Tunai / COD', async () => {
    const app = createApp(VoucherDetailSheet, {
      open: true,
      promo: {
        id: 'p-cod',
        code: 'CODLEGACY',
        title: 'Promo Metode Bayar',
        description: 'Promo lama',
        promoType: 'payment_method',
        discountType: 'fixed',
        discountValue: 5000,
        maxDiscountAmount: null,
        minSubtotal: 0,
        isStackable: true,
        targetPaymentMethod: 'cash',
        targetDeliveryType: null,
        validUntil: null,
        terms: '',
        howToUse: '',
        isActive: true,
      },
      'onUpdate:open': () => {},
    });
    app.mount(container);
    await flushUi();

    expect(container.textContent ?? '').not.toContain('Tunai / COD');

    app.unmount();
  });

  it('PromoView menyaring keluar promo COD dan merender banner.imageUrl serta banner.content', async () => {
    const app = createApp(PromoView);
    app.mount(container);
    await flushUi();

    const text = container.textContent ?? '';
    expect(text).toContain('Promo QRIS');
    expect(text).not.toContain('Promo COD Lama');
    expect(text).toContain('Nikmati kopi susu pilihan setiap pagi.');

    const bannerImg = container.querySelector('img[src="https://cdn.sangray.id/banner-pagi.webp"]');
    expect(bannerImg).not.toBeNull();

    app.unmount();
  });
});
