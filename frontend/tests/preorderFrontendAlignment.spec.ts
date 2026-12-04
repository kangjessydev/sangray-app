import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { CartItem } from '@/types';

const storageMap = new Map<string, string>();
const localStorageShim = {
  getItem: (key: string) => (storageMap.has(key) ? storageMap.get(key)! : null),
  setItem: (key: string, val: string) => {
    storageMap.set(key, String(val));
  },
  removeItem: (key: string) => {
    storageMap.delete(key);
  },
  clear: () => {
    storageMap.clear();
  },
};

vi.stubGlobal('localStorage', localStorageShim);

const requestMock = vi.fn();
vi.mock('@/api/client', () => ({
  request: requestMock,
}));

function makePoCartItem(overrides: Partial<CartItem> = {}): CartItem {
  return {
    cartItemId: overrides.cartItemId ?? `ci-${Math.random().toString(36).slice(2, 8)}`,
    productId: overrides.productId ?? 'prod-po-1',
    productName: overrides.productName ?? 'Croissant PO',
    slug: overrides.slug ?? 'croissant-po',
    imagePath: overrides.imagePath ?? null,
    isPreorder: overrides.isPreorder ?? true,
    poBatchId: overrides.poBatchId !== undefined ? overrides.poBatchId : 'batch-A',
    basePrice: overrides.basePrice ?? 35000n,
    variantId: overrides.variantId ?? 'var-regular',
    variantName: overrides.variantName ?? 'Regular',
    variantAdjustment: overrides.variantAdjustment ?? 0n,
    selectedAddons: overrides.selectedAddons ?? [],
    quantity: overrides.quantity ?? 1,
    note: overrides.note ?? '',
    unitPrice: overrides.unitPrice ?? 35000n,
  };
}

describe('Batch 2C-3A Frontend Adversarial — Preorder Alignment', () => {
  beforeEach(() => {
    storageMap.clear();
    requestMock.mockReset();
    setActivePinia(createPinia());
  });

  it('[INS-2C-04] useCartStore().canAddItem() menolak pencampuran batch PO berbeda dan batch vs non-batch, serta mengizinkan batch yang sama', async () => {
    const { useCartStore } = await import('@/stores/cart');
    const cart = useCartStore();

    cart.addItem(makePoCartItem({ productId: 'p-a1', poBatchId: 'batch-A' }));

    // Batch A + Batch B -> ditolak
    expect(cart.canAddItem(makePoCartItem({ productId: 'p-b1', poBatchId: 'batch-B' }))).toEqual({
      allowed: false,
      reason: 'mixing_different_po_batches',
    });

    // Batch A + null -> ditolak
    expect(cart.canAddItem(makePoCartItem({ productId: 'p-null', poBatchId: null }))).toEqual({
      allowed: false,
      reason: 'mixing_different_po_batches',
    });

    // Batch A + Batch A -> diizinkan
    expect(cart.canAddItem(makePoCartItem({ productId: 'p-a2', poBatchId: 'batch-A' }))).toEqual({
      allowed: true,
    });

    // Sebaliknya: keranjang berisi poBatchId: null + Batch A -> ditolak
    setActivePinia(createPinia());
    const cart2 = useCartStore();
    cart2.addItem(makePoCartItem({ productId: 'p-null-1', poBatchId: null }));
    expect(cart2.canAddItem(makePoCartItem({ productId: 'p-a1', poBatchId: 'batch-A' }))).toEqual({
      allowed: false,
      reason: 'mixing_different_po_batches',
    });
  });

  it('[INS-2C-04] evaluateCheckoutPromosViaApi() menyertakan poBatchId (dan null jika tidak diisi) ke POST /promotions/evaluate', async () => {
    const { evaluateCheckoutPromosViaApi } = await import('@/utils/promoStorage');

    requestMock.mockResolvedValue({
      voucherDiscount: 0,
      paymentMethodDiscount: 0,
      deliveryDiscount: 0,
      exitIntentDiscount: 0,
      productDiscountTotal: 0,
      totalDiscount: 0,
      appliedPromos: [],
      appliedVoucher: null,
      voucherError: null,
    });

    await evaluateCheckoutPromosViaApi({
      subtotal: 50000n,
      deliveryFee: 5000n,
      orderType: 'delivery',
      deliveryType: 'cafe_courier',
      paymentMethodCode: 'qris',
      poBatchId: 'batch-uuid-123',
    } as any);

    expect(requestMock).toHaveBeenCalledTimes(1);
    const [, firstOpts] = requestMock.mock.calls[0];
    const firstBody = JSON.parse(firstOpts.body);
    expect(firstBody.poBatchId).toBe('batch-uuid-123');

    await evaluateCheckoutPromosViaApi({
      subtotal: 50000n,
      deliveryFee: 5000n,
      orderType: 'delivery',
      deliveryType: 'cafe_courier',
      paymentMethodCode: 'qris',
    });

    expect(requestMock).toHaveBeenCalledTimes(2);
    const [, secondOpts] = requestMock.mock.calls[1];
    const secondBody = JSON.parse(secondOpts.body);
    expect(secondBody).toHaveProperty('poBatchId', null);
  });

  it('[INS-2C-06] banner-seed-preorder-jadwal pada DEFAULT_V2_HOME_BANNERS / loadV2HomeBanners() mengarah ke /menu (bukan /preorder)', async () => {
    const { DEFAULT_V2_HOME_BANNERS, loadV2HomeBanners } = await import('@/utils/promoStorage');

    const seedBanner = DEFAULT_V2_HOME_BANNERS.find(
      (b) => b.id === 'banner-seed-preorder-jadwal',
    );
    expect(seedBanner).toBeTruthy();
    expect(seedBanner!.targetPath).toBe('/menu');

    const loadedBanner = loadV2HomeBanners().find(
      (b) => b.id === 'banner-seed-preorder-jadwal',
    );
    if (loadedBanner) {
      expect(loadedBanner.targetPath).toBe('/menu');
    }
  });

  it('[INS-2C-01] [INS-2C-02] ProductPricingScheduleSection.vue tidak lagi menampilkan blok Mode Pre-Order (PO) saat fitur PO belum dirilis', () => {
    const vuePath = resolve(
      __dirname,
      '../src/components/admin/product-form/ProductPricingScheduleSection.vue',
    );
    const src = readFileSync(vuePath, 'utf8');

    expect(src).not.toContain('Mode Pre-Order (PO)');
    expect(src).not.toContain('aria-label="Mode Pre-Order"');
  });

  it('[INS-2C-04] useMenuCatalog, PromoView, dan useProductDetail menyalin poBatchId saat menyusun objek item keranjang', () => {
    const targets = [
      {
        label: 'useMenuCatalog.ts',
        path: resolve(__dirname, '../src/composables/useMenuCatalog.ts'),
        pattern: /isPreorder:\s*product\.isPreorder[\s\S]{0,160}poBatchId:\s*product\.poBatchId\s*\?\?\s*null/,
      },
      {
        label: 'PromoView.vue',
        path: resolve(__dirname, '../src/views/PromoView.vue'),
        pattern: /isPreorder:\s*product\.isPreorder[\s\S]{0,160}poBatchId:\s*product\.poBatchId\s*\?\?\s*null/,
      },
      {
        label: 'useProductDetail.ts',
        path: resolve(__dirname, '../src/composables/useProductDetail.ts'),
        pattern: /isPreorder:\s*prod\.isPreorder[\s\S]{0,160}poBatchId:\s*prod\.poBatchId\s*\?\?\s*null/,
      },
    ];

    for (const target of targets) {
      const src = readFileSync(target.path, 'utf8');
      expect(
        src,
        `${target.label} wajib menyalin poBatchId (?? null) saat add-to-cart`,
      ).toMatch(target.pattern);
    }
  });

  it('[INS-2C-04] useCheckoutPromosAndExitIntent meneruskan poBatchId dari cartStore.items pada kedua pemanggilan evaluateCheckoutPromosViaApi', () => {
    const promosPath = resolve(
      __dirname,
      '../src/composables/useCheckoutPromosAndExitIntent.ts',
    );
    const src = readFileSync(promosPath, 'utf8');

    const calls = src.match(/evaluateCheckoutPromosViaApi\(\{[\s\S]*?\}\)/g) ?? [];
    expect(calls.length).toBeGreaterThanOrEqual(2);
    for (const callBlock of calls) {
      expect(
        callBlock,
        'Setiap pemanggilan evaluateCheckoutPromosViaApi wajib meneruskan poBatchId',
      ).toMatch(/poBatchId\s*:/);
    }
  });
});
