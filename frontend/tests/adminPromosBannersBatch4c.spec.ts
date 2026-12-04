import { createApp, defineComponent, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();
const mockFetchAdminPaymentMethods = vi.fn();
const mockFetchAdminShippingMethods = vi.fn();
const mockCreateAdminBannerApi = vi.fn();
const mockFetchAdminBannersFromApi = vi.fn();

vi.mock('@/components/BottomSheet.vue', () => ({
  default: {
    props: ['open', 'title'],
    template: '<div v-if="open" data-testid="mock-bottom-sheet"><slot /><slot name="footer" /></div>',
  },
}));

vi.mock('@/components/DatePickerField.vue', () => ({
  default: {
    props: ['id', 'modelValue', 'minValue'],
    emits: ['update:modelValue'],
    template:
      '<button :id="id" type="button" :data-min-value="minValue" @click="$emit(\'update:modelValue\', \'2020-01-01\')">{{ modelValue || "Pilih Tanggal" }}</button>',
  },
}));

vi.mock('@/stores/toast', () => ({
  useToastStore: () => ({
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('@/utils/shippingPaymentApi', () => ({
  fetchAdminPaymentMethods: (...args: unknown[]) => mockFetchAdminPaymentMethods(...args),
  fetchAdminShippingMethods: (...args: unknown[]) => mockFetchAdminShippingMethods(...args),
}));

vi.mock('@/utils/catalogApi', () => ({
  fetchAdminProducts: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/utils/promoStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/promoStorage')>();
  return {
    ...actual,
    createAdminBannerApi: (...args: unknown[]) => mockCreateAdminBannerApi(...args),
    fetchAdminBannersFromApi: (...args: unknown[]) => mockFetchAdminBannersFromApi(...args),
    updateAdminBannerApi: vi.fn(),
    deleteAdminBannerApi: vi.fn(),
  };
});

import AdminPromoFormSheet from '@/components/admin/promos/AdminPromoFormSheet.vue';
import AdminBannerFormSheet from '@/components/admin/promos/AdminBannerFormSheet.vue';
import { useAdminBanners, type BannerFormDraft } from '@/composables/useAdminBanners';

async function flushUi() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

function setInputValue(el: HTMLInputElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Batch 4C: AdminPromoFormSheet, useAdminBanners, & AdminBannerFormSheet', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    mockFetchAdminPaymentMethods.mockResolvedValue([
      { code: 'qris_sangray', name: 'QRIS Sangray', archetype: 'qr_image', isActive: true },
      { code: 'cod_legacy', name: 'COD Tunai', archetype: 'pay_on_fulfillment', isActive: true },
      { code: 'bca_off', name: 'Transfer BCA (Nonaktif)', archetype: 'account_transfer', isActive: false },
    ]);
    mockFetchAdminShippingMethods.mockResolvedValue([]);
    mockFetchAdminBannersFromApi.mockResolvedValue([]);
  });

  afterEach(() => {
    container.remove();
  });

  it('AdminPromoFormSheet memfilter metode bayar aktif non-tunai (tanpa COD) dan menolak validUntil masa lalu', async () => {
    const onSubmit = vi.fn();
    const app = createApp(AdminPromoFormSheet, {
      open: true,
      editingPromo: null,
      allPromos: [],
      sampleDeliveryFee: 10000,
      isSaving: false,
      onSubmit,
    });
    app.mount(container);
    await flushUi();

    // 1. Klik tipe Metode Bayar -> COD Tunai & Nonaktif tidak boleh muncul
    const payMethodBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Metode Bayar',
    );
    expect(payMethodBtn).toBeTruthy();
    payMethodBtn?.click();
    await flushUi();

    const text = container.textContent ?? '';
    expect(text).toContain('QRIS Sangray');
    expect(text).not.toContain('COD');
    expect(text).not.toContain('Transfer BCA (Nonaktif)');

    // 2. Uji validUntil masa lalu ditolak & minValue terpasang
    const voucherBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Voucher',
    );
    voucherBtn?.click();
    await flushUi();

    const codeInput = container.querySelector('#promo-code') as HTMLInputElement | null;
    const titleInput = container.querySelector('#promo-title') as HTMLInputElement | null;
    const dateBtn = container.querySelector('#promo-valid-until') as HTMLButtonElement | null;
    expect(codeInput).not.toBeNull();
    expect(titleInput).not.toBeNull();
    expect(dateBtn).not.toBeNull();
    expect(dateBtn?.getAttribute('data-min-value')).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    setInputValue(codeInput!, 'HEMAT10');
    setInputValue(titleInput!, 'Hemat 10rb');
    dateBtn?.click();
    await flushUi();

    const submitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Buat Promo') || (b.textContent ?? '').includes('Simpan Promo'),
    );
    expect(submitBtn).toBeTruthy();
    submitBtn?.click();
    await flushUi();

    expect(mockToastError).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();

    app.unmount();
  });

  it('useAdminBanners menolak endsAt === startsAt (selaras DTO backend <=)', async () => {
    let api!: ReturnType<typeof useAdminBanners>;
    const Harness = defineComponent({
      setup() {
        api = useAdminBanners();
        return () => null;
      },
    });
    const app = createApp(Harness);
    app.mount(container);
    await flushUi();

    api.draft.value.title = 'Promo Siang';
    api.draft.value.slug = 'promo-siang';
    api.draft.value.startsAtLocal = '2026-12-10T10:00';
    api.draft.value.endsAtLocal = '2026-12-10T10:00';

    await api.submitBannerForm();

    expect(mockToastError).toHaveBeenCalledWith(
      expect.stringMatching(/lebih lambat/i),
    );
    expect(mockCreateAdminBannerApi).not.toHaveBeenCalled();

    app.unmount();
  });

  it('AdminBannerFormSheet tidak menampilkan tombol preset /preorder', async () => {
    const draft: BannerFormDraft = {
      badge: '',
      title: 'Banner Test',
      subtitle: '',
      content: '',
      imageUrl: '',
      ctaText: 'Lihat Promo',
      slug: 'banner-test',
      slugTouched: false,
      targetPath: '/promo',
      theme: 'forest',
      sortOrderInput: '0',
      promoCode: '',
      startsAtLocal: '',
      endsAtLocal: '',
      productIds: [],
      promotionIds: [],
      isActive: true,
      sendNotification: false,
    };
    const app = createApp(AdminBannerFormSheet, {
      open: true,
      editingBannerId: null,
      isSaving: false,
      isCompressingImage: false,
      promos: [],
      filteredCatalogProducts: [],
      isLoadingCatalogProducts: false,
      productSearchQuery: '',
      draft,
      'onUpdate:draft': () => {},
      'onUpdate:productSearchQuery': () => {},
    });
    app.mount(container);
    await flushUi();

    expect(container.textContent ?? '').not.toContain('/preorder');

    app.unmount();
  });
});
