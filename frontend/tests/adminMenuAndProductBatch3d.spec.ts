import { createApp, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequest = vi.fn();
const mockFetchAdminCategories = vi.fn();
const mockFetchAdminProducts = vi.fn();
const mockFetchAdminProductCount = vi.fn();
const mockToggleAdminProductAvailability = vi.fn();
const mockReorderAdminProducts = vi.fn();

let mockRouteParams: Record<string, string> = {};

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useRoute: () => ({
    path: '/admin/menu',
    name: 'admin-menu',
    query: {},
    params: mockRouteParams,
  }),
  RouterLink: {
    props: ['to'],
    template: '<a><slot /></a>',
  },
}));

vi.mock('vue-draggable-plus', () => ({
  VueDraggable: {
    props: ['modelValue'],
    template: '<div><slot /></div>',
  },
}));

vi.mock('@/api/client', () => ({
  ApiError: class ApiError extends Error {
    statusCode: number;
    constructor(message: string, statusCode = 500) {
      super(message);
      this.statusCode = statusCode;
    }
  },
  formatRupiah: (val: unknown) => `Rp ${Number(val || 0).toLocaleString('id-ID')}`,
  request: (...args: unknown[]) => mockRequest(...args),
}));

vi.mock('@/stores/toast', () => ({
  useToastStore: () => ({
    success: vi.fn(),
    error: vi.fn(),
    copied: vi.fn(),
  }),
}));

vi.mock('@/utils/catalogApi', () => ({
  createAdminCategory: vi.fn(),
  deleteAdminCategory: vi.fn(),
  deleteAdminProduct: vi.fn(),
  fetchAdminCategories: (...args: unknown[]) => mockFetchAdminCategories(...args),
  fetchAdminProducts: (...args: unknown[]) => mockFetchAdminProducts(...args),
  fetchAdminProductCount: (...args: unknown[]) => mockFetchAdminProductCount(...args),
  fetchAdminProductById: vi.fn(),
  isUuid: (val: string) => /^[0-9a-f-]{36}$/i.test(val),
  reorderAdminProducts: (...args: unknown[]) => mockReorderAdminProducts(...args),
  saveAdminProductFull: vi.fn(),
  toggleAdminProductAvailability: (...args: unknown[]) =>
    mockToggleAdminProductAvailability(...args),
  updateAdminCategory: vi.fn(),
}));

import AdminMenuView from '@/views/AdminMenuView.vue';
import AdminProductFormView from '@/views/AdminProductFormView.vue';
import ProductPricingScheduleSection from '@/components/admin/product-form/ProductPricingScheduleSection.vue';

async function flushUi() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

describe('Batch 3D: AdminMenuView, AdminProductFormView, & ProductPricingScheduleSection', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRouteParams = {};
    container = document.createElement('div');
    document.body.appendChild(container);

    mockFetchAdminCategories.mockResolvedValue([
      { id: 'cat-1', name: 'Kopi', slug: 'kopi', sortOrder: 1, isActive: true },
    ]);
    mockFetchAdminProducts.mockResolvedValue([
      {
        id: 'prod-1',
        name: 'Kopi Susu Sangray',
        slug: 'kopi-susu-sangray',
        categoryId: 'cat-1',
        price: 22000,
        originalPrice: null,
        isAvailable: true,
        isActive: true,
        isPreorder: true,
        sortOrder: 1,
        variants: [],
        addonGroups: [],
      },
      {
        id: 'prod-2',
        name: 'Matcha Latte',
        slug: 'matcha-latte',
        categoryId: 'cat-1',
        price: 26000,
        originalPrice: null,
        isAvailable: false,
        isActive: true,
        isPreorder: false,
        sortOrder: 2,
        variants: [],
        addonGroups: [],
      },
    ]);
    mockFetchAdminProductCount.mockResolvedValue(2);
    mockToggleAdminProductAvailability.mockResolvedValue({ ok: true });
    mockReorderAdminProducts.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 30)),
    );
    mockRequest.mockResolvedValue([]);
  });

  afterEach(() => {
    container.remove();
  });

  it('AdminMenuView toggle stok update in-place tanpa refetch full, tampilkan kartu Daftar menu habis, tanpa badge PO, & lock keyboard reorder sinkron', async () => {
    const app = createApp(AdminMenuView);
    app.mount(container);
    await flushUi();

    expect(mockFetchAdminProducts).toHaveBeenCalledTimes(1);

    // 1. Tidak ada badge PO meski prod-1 punya isPreorder: true
    const poSpans = Array.from(container.querySelectorAll('span')).filter(
      (el) => el.textContent?.trim() === 'PO',
    );
    expect(poSpans.length).toBe(0);

    // 2. Kartu "Daftar menu habis" muncul & klik memfilter ke tab Habis
    expect(container.textContent ?? '').toContain('Daftar menu habis');
    const soldoutCardBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Daftar menu habis'),
    );
    expect(soldoutCardBtn).toBeTruthy();
    soldoutCardBtn?.click();
    await flushUi();

    const soldoutTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      (t.textContent ?? '').includes('Habis'),
    );
    expect(soldoutTab?.getAttribute('aria-selected')).toBe('true');

    // Kembali ke tab Semua
    const allTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      (t.textContent ?? '').includes('Semua'),
    );
    allTab?.click();
    await flushUi();

    // 3. Toggle ketersediaan prod-1 update in-place tanpa memanggil fetchAdminProducts ulang
    const toggleSwitch = container.querySelector('button[role="switch"]') as HTMLButtonElement | null;
    expect(toggleSwitch).not.toBeNull();
    toggleSwitch?.click();
    await flushUi();

    expect(mockToggleAdminProductAvailability).toHaveBeenCalledWith('prod-1', false);
    expect(mockFetchAdminProducts).toHaveBeenCalledTimes(1);

    // 4. Keyboard reorder 2x klik cepat sebelum nextTick selesai hanya memicu 1 reorderAdminProducts
    const moveDownBtn = container.querySelector('button[aria-label*="Turunkan"]') as HTMLButtonElement | null;
    if (moveDownBtn) {
      moveDownBtn.click();
      moveDownBtn.click();
      await flushUi();
      expect(mockReorderAdminProducts).toHaveBeenCalledTimes(1);
    }

    app.unmount();
  });

  it('AdminProductFormView tidak memanggil /admin/preorder/batches pada mode create', async () => {
    const app = createApp(AdminProductFormView);
    app.mount(container);
    await flushUi();

    const poCalls = mockRequest.mock.calls.filter(([url]) =>
      String(url).includes('/admin/preorder/batches'),
    );
    expect(poCalls.length).toBe(0);

    app.unmount();
  });

  it('ProductPricingScheduleSection tidak merender Mode Pre-Order (PO)', async () => {
    const app = createApp(ProductPricingScheduleSection, {
      priceInput: '20.000',
      hasDiscountPrice: false,
      originalPriceInput: '',
      prepTime: '5 - 10 Menit',
      isAvailable: true,
      isActive: true,
    });
    app.mount(container);
    await flushUi();

    expect(container.textContent ?? '').not.toContain('Mode Pre-Order (PO)');
    expect(container.querySelector('[aria-label="Mode Pre-Order"]')).toBeNull();

    app.unmount();
  });
});
