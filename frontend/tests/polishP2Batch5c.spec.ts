import { createApp, defineComponent, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockUpdateAdminPromoApi = vi.fn();
const mockCreateAdminPromoApi = vi.fn();
const mockDeleteAdminPromoApi = vi.fn();
const mockFetchAdminPromosFromApi = vi.fn();

vi.mock('@/components/BottomSheet.vue', () => ({
  default: {
    props: ['open', 'title', 'description'],
    template:
      '<div v-if="open" :data-description="description"><slot /><slot name="footer" /></div>',
  },
}));

vi.mock('@/stores/toast', () => ({
  useToastStore: () => ({
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('@/utils/promoStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/promoStorage')>();
  return {
    ...actual,
    fetchAdminPromosFromApi: (...args: unknown[]) => mockFetchAdminPromosFromApi(...args),
    updateAdminPromoApi: (...args: unknown[]) => mockUpdateAdminPromoApi(...args),
    createAdminPromoApi: (...args: unknown[]) => mockCreateAdminPromoApi(...args),
    deleteAdminPromoApi: (...args: unknown[]) => mockDeleteAdminPromoApi(...args),
  };
});

import ProductIdentitySection from '@/components/admin/product-form/ProductIdentitySection.vue';
import AdminPromoDeleteSheet from '@/components/admin/promos/AdminPromoDeleteSheet.vue';
import { useAdminPromos } from '@/composables/useAdminPromos';

async function flushUi() {
  for (let i = 0; i < 3; i += 1) {
    await Promise.resolve();
    await nextTick();
  }
}

describe('Batch 5C: ProductIdentitySection, useAdminPromos, & AdminPromoDeleteSheet', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    mockFetchAdminPromosFromApi.mockResolvedValue([]);
  });

  afterEach(() => {
    container.remove();
  });

  it('ProductIdentitySection memiliki maxlength selaras DTO backend pada nama, slug, nutrisi, dan deskripsi', async () => {
    const app = createApp(ProductIdentitySection, {
      name: 'Kopi Susu',
      slug: 'kopi-susu',
      isSlugManual: false,
      selectedCategoryName: 'Kopi',
      badge: '',
      tag: '',
      nutritionNote: '',
      description: '',
      imagePath: '',
    });
    app.mount(container);
    await flushUi();

    expect(container.querySelector('#product-name')?.getAttribute('maxlength')).toBe('150');
    expect(container.querySelector('#product-slug')?.getAttribute('maxlength')).toBe('180');
    expect(container.querySelector('#meta-nutrition')?.getAttribute('maxlength')).toBe('1000');
    expect(container.querySelector('#product-description')?.getAttribute('maxlength')).toBe('2000');

    app.unmount();
  });

  it('useAdminPromos saling mengunci handleToggleActive, savePromo, dan deletePromo', async () => {
    let resolveToggle!: (val: unknown) => void;
    mockUpdateAdminPromoApi.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveToggle = resolve;
        }),
    );

    let api!: ReturnType<typeof useAdminPromos>;
    const Harness = defineComponent({
      setup() {
        api = useAdminPromos();
        return () => null;
      },
    });
    const app = createApp(Harness);
    app.mount(container);
    await flushUi();

    const samplePromo = {
      id: 'promo-1',
      code: 'HEMAT10',
      title: 'Hemat 10rb',
      description: '',
      promoType: 'voucher' as const,
      discountType: 'fixed' as const,
      discountValue: 10000,
      maxDiscountAmount: null,
      minSubtotal: 0,
      isStackable: true,
      targetPaymentMethod: null,
      targetDeliveryType: null,
      countdownSeconds: 300,
      validUntil: null,
      terms: '',
      howToUse: '',
      isActive: true,
    };

    const togglePromise = api.handleToggleActive(samplePromo);
    const deleteResult = await api.deletePromo(samplePromo);
    const saveResult = await api.savePromo({
      code: 'BARU',
      title: 'Promo Baru',
      description: '',
      promoType: 'voucher',
      discountType: 'fixed',
      discountValue: 5000,
      maxDiscountAmount: null,
      minSubtotal: 0,
      isStackable: true,
      targetPaymentMethod: null,
      targetDeliveryType: null,
      validUntil: null,
      terms: '',
      howToUse: '',
      isActive: true,
    });

    expect(deleteResult).toBe(false);
    expect(saveResult).toBe(false);
    expect(mockDeleteAdminPromoApi).not.toHaveBeenCalled();
    expect(mockCreateAdminPromoApi).not.toHaveBeenCalled();

    resolveToggle({ ...samplePromo, isActive: false });
    await togglePromise;

    app.unmount();
  });

  it('AdminPromoDeleteSheet bebas teks daftar promo V2 dan menjelaskan arsip bila dipakai transaksi', async () => {
    const app = createApp(AdminPromoDeleteSheet, {
      open: true,
      promo: {
        id: 'promo-1',
        code: 'HEMAT10',
        title: 'Hemat 10rb',
      } as never,
      isDeleting: false,
    });
    app.mount(container);
    await flushUi();

    const text = container.textContent ?? '';
    const descAttr = container.querySelector('[data-description]')?.getAttribute('data-description') ?? '';
    expect(text).not.toContain('V2');
    expect(descAttr).not.toContain('V2');
    expect(text.toLowerCase()).toContain('arsip');

    app.unmount();
  });
});
