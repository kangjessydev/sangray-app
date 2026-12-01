import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import {
  MAX_CART_LINE_ITEMS,
  MAX_ITEM_QUANTITY,
  useCartStore,
} from '@/stores/cart';
import type { CartItem } from '@/types';

function makeCartItem(overrides: Partial<CartItem> = {}): CartItem {
  return {
    cartItemId: overrides.cartItemId ?? `ci-${Math.random().toString(36).slice(2, 8)}`,
    productId: overrides.productId ?? 'prod-es-kopi-susu',
    productName: overrides.productName ?? 'Es Kopi Susu Sangray',
    slug: overrides.slug ?? 'es-kopi-susu-sangray',
    imagePath: overrides.imagePath ?? null,
    isPreorder: overrides.isPreorder ?? false,
    basePrice: overrides.basePrice ?? 22000n,
    variantId: overrides.variantId ?? 'var-regular',
    variantName: overrides.variantName ?? 'Regular',
    variantAdjustment: overrides.variantAdjustment ?? 0n,
    selectedAddons: overrides.selectedAddons ?? [],
    quantity: overrides.quantity ?? 1,
    note: overrides.note ?? '',
    unitPrice: overrides.unitPrice ?? 22000n,
  };
}

describe('useCartStore — Characterization Tests (Keranjang & Segregasi PO)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setActivePinia(createPinia());
  });

  it('menghitung subtotal BigInt dan totalItemsCount secara akurat tanpa float', () => {
    const cart = useCartStore();
    cart.addItem(makeCartItem({ productId: 'p1', unitPrice: 22000n, quantity: 2 }));
    cart.addItem(makeCartItem({ productId: 'p2', unitPrice: 18500n, quantity: 3 }));

    expect(cart.totalItemsCount).toBe(5);
    expect(cart.subtotal).toBe(99500n);
    expect(cart.cartType).toBe('regular');
  });

  it('menggabungkan item identik (termasuk addon tidak berurutan) dan memisahkan item berbeda catatan', () => {
    const cart = useCartStore();
    cart.addItem(
      makeCartItem({
        productId: 'p1',
        variantId: 'v1',
        selectedAddons: [
          { optionId: 'a2', name: 'Oat Milk', price: 6000n },
          { optionId: 'a1', name: 'Extra Shot', price: 5000n },
        ],
        quantity: 1,
        note: 'less ice',
      }),
    );
    cart.addItem(
      makeCartItem({
        productId: 'p1',
        variantId: 'v1',
        selectedAddons: [
          { optionId: 'a1', name: 'Extra Shot', price: 5000n },
          { optionId: 'a2', name: 'Oat Milk', price: 6000n },
        ],
        quantity: 2,
        note: 'less ice',
      }),
    );
    cart.addItem(
      makeCartItem({
        productId: 'p1',
        variantId: 'v1',
        selectedAddons: [
          { optionId: 'a1', name: 'Extra Shot', price: 5000n },
          { optionId: 'a2', name: 'Oat Milk', price: 6000n },
        ],
        quantity: 1,
        note: 'normal ice',
      }),
    );

    expect(cart.items).toHaveLength(2);
    expect(cart.items[0].quantity).toBe(3);
    expect(cart.items[1].quantity).toBe(1);
    expect(cart.totalItemsCount).toBe(4);
  });

  it('membatasi kuantitas maksimum per item (MAX_ITEM_QUANTITY) dan batas baris keranjang', () => {
    const cart = useCartStore();
    cart.addItem(makeCartItem({ productId: 'p1', quantity: 40 }));
    const clampedRes = cart.addItem(makeCartItem({ productId: 'p1', quantity: 25 }));

    expect(clampedRes).toEqual({ ok: true, clamped: true, reason: 'max_quantity' });
    expect(cart.items[0].quantity).toBe(MAX_ITEM_QUANTITY);

    cart.clearCart();
    for (let i = 0; i < MAX_CART_LINE_ITEMS; i += 1) {
      expect(cart.addItem(makeCartItem({ productId: `prod-${i}` })).ok).toBe(true);
    }
    const overflow = cart.addItem(makeCartItem({ productId: 'prod-overflow' }));
    expect(overflow).toEqual({ ok: false, reason: 'max_items' });
  });

  it('menegakkan segregasi keranjang reguler vs Pre-Order (ADR-009)', () => {
    const cart = useCartStore();
    const regularItem = makeCartItem({ productId: 'reg-1', isPreorder: false });
    const poItem = makeCartItem({ productId: 'po-1', isPreorder: true });

    expect(cart.canAddItem(regularItem)).toEqual({ allowed: true });
    cart.addItem(regularItem);

    expect(cart.canAddItem(poItem)).toEqual({
      allowed: false,
      reason: 'mixing_po_with_regular',
    });

    cart.replaceCartWith(poItem);
    expect(cart.cartType).toBe('preorder');
    expect(cart.canAddItem(regularItem)).toEqual({
      allowed: false,
      reason: 'mixing_regular_with_po',
    });
  });

  it('menghapus item otomatis saat updateQuantity menurunkan jumlah ke <= 0', () => {
    const cart = useCartStore();
    cart.addItem(makeCartItem({ cartItemId: 'item-1', quantity: 2 }));
    cart.updateQuantity('item-1', -2);
    expect(cart.items).toHaveLength(0);
    expect(cart.cartType).toBe('empty');
  });
});
