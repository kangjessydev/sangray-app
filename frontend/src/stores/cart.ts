import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import type { CartItem } from '../types';

export const MAX_ITEM_QUANTITY = 50;
export const MAX_CART_LINE_ITEMS = 50;
export const CART_STORAGE_KEY = 'sangray_cart_items_v1';

export interface CartMutationResult {
  ok: boolean;
  clamped?: boolean;
  reason?: 'max_quantity' | 'max_items';
}

export type CartSegregationReason =
  | 'mixing_po_with_regular'
  | 'mixing_regular_with_po'
  | 'mixing_different_po_batches';

function sanitizeQuantity(qty: unknown, fallback = 1): number {
  const num = Number(qty);
  if (!Number.isFinite(num)) return Math.min(MAX_ITEM_QUANTITY, Math.max(1, fallback));
  return Math.min(MAX_ITEM_QUANTITY, Math.max(1, Math.floor(num)));
}

function toNonNegativeInt(qty: unknown): number {
  const num = Number(qty);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

function toSafeBigInt(val: unknown): bigint {
  if (typeof val === 'bigint') return val;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? BigInt(Math.trunc(val)) : 0n;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return 0n;
    if (/^-?\d+$/.test(trimmed)) {
      try {
        return BigInt(trimmed);
      } catch {
        return 0n;
      }
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? BigInt(Math.trunc(parsed)) : 0n;
  }
  return 0n;
}

function getSortedAddonIds(addons: CartItem['selectedAddons'] | undefined): string[] {
  if (!Array.isArray(addons)) return [];
  return addons
    .map((addon) => String(addon?.optionId ?? ''))
    .sort((a, b) => a.localeCompare(b));
}

function sanitizeCartItem(item: CartItem): CartItem {
  const addons = Array.isArray(item.selectedAddons)
    ? item.selectedAddons.map((addon) => ({
        ...addon,
        price: toSafeBigInt(addon.price),
      }))
    : [];

  return {
    ...item,
    basePrice: toSafeBigInt(item.basePrice),
    variantAdjustment: toSafeBigInt(item.variantAdjustment),
    unitPrice: toSafeBigInt(item.unitPrice),
    quantity: sanitizeQuantity(item.quantity, 1),
    selectedAddons: addons,
  };
}

function loadPersistedCartItems(): CartItem[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CartItem => Boolean(item && typeof item === 'object' && item.productId))
      .slice(0, MAX_CART_LINE_ITEMS)
      .map((item) => sanitizeCartItem(item));
  } catch {
    return [];
  }
}

function savePersistedCartItems(list: CartItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (list.length === 0) {
      window.localStorage.removeItem(CART_STORAGE_KEY);
      return;
    }
    const serializable = list.map((item) => ({
      ...item,
      basePrice: toSafeBigInt(item.basePrice).toString(),
      variantAdjustment: toSafeBigInt(item.variantAdjustment).toString(),
      unitPrice: toSafeBigInt(item.unitPrice).toString(),
      selectedAddons: Array.isArray(item.selectedAddons)
        ? item.selectedAddons.map((addon) => ({
            ...addon,
            price: toSafeBigInt(addon.price).toString(),
          }))
        : [],
    }));
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Abaikan kegagalan quota/private mode agar keranjang tetap berjalan di memori
  }
}

export const useCartStore = defineStore('cart', () => {
  const items = ref<CartItem[]>(loadPersistedCartItems());

  watch(
    items,
    (next) => {
      savePersistedCartItems(next);
    },
    { deep: true },
  );

  const totalItemsCount = computed(() => {
    return items.value.reduce((total, item) => total + toNonNegativeInt(item.quantity), 0);
  });

  const subtotal = computed<bigint>(() => {
    return items.value.reduce((total, item) => {
      const safePrice = toSafeBigInt(item.unitPrice);
      const safeQty = toNonNegativeInt(item.quantity);
      return total + safePrice * BigInt(safeQty);
    }, 0n);
  });

  const cartType = computed<'empty' | 'regular' | 'preorder'>(() => {
    if (items.value.length === 0) return 'empty';
    return items.value.some((i) => i.isPreorder) ? 'preorder' : 'regular';
  });

  function canAddItem(newItem: CartItem): {
    allowed: boolean;
    reason?: CartSegregationReason;
  } {
    if (items.value.length === 0) return { allowed: true };
    const hasPreorder = items.value.some((i) => i.isPreorder);
    if (hasPreorder && !newItem.isPreorder) {
      return { allowed: false, reason: 'mixing_regular_with_po' };
    }
    if (!hasPreorder && newItem.isPreorder) {
      return { allowed: false, reason: 'mixing_po_with_regular' };
    }
    if (hasPreorder && newItem.isPreorder) {
      const existingBatchId = items.value[0]?.poBatchId ?? null;
      const incomingBatchId = newItem.poBatchId ?? null;
      if (existingBatchId !== incomingBatchId) {
        return { allowed: false, reason: 'mixing_different_po_batches' };
      }
    }
    return { allowed: true };
  }

  function replaceCartWith(newItem: CartItem) {
    items.value = [sanitizeCartItem(newItem)];
  }

  function addItem(newItem: CartItem): CartMutationResult {
    const cleanItem = sanitizeCartItem(newItem);
    const incomingAddonIds = getSortedAddonIds(cleanItem.selectedAddons);

    // Cek apakah item yang sama persis (product, variant, addons terurut, note) sudah ada
    const existing = items.value.find((i) => {
      const sameProduct = i.productId === cleanItem.productId;
      const sameVariant = i.variantId === cleanItem.variantId;
      const sameNote = (i.note || '') === (cleanItem.note || '');
      const existingAddonIds = getSortedAddonIds(i.selectedAddons);
      const sameAddons =
        existingAddonIds.length === incomingAddonIds.length &&
        existingAddonIds.every((id, idx) => id === incomingAddonIds[idx]);
      return sameProduct && sameVariant && sameNote && sameAddons;
    });

    if (existing) {
      const sumQty = toNonNegativeInt(existing.quantity) + cleanItem.quantity;
      const clamped = sumQty > MAX_ITEM_QUANTITY;
      existing.quantity = Math.min(MAX_ITEM_QUANTITY, sumQty);
      items.value = [...items.value];
      return clamped
        ? { ok: true, clamped: true, reason: 'max_quantity' }
        : { ok: true };
    }

    if (items.value.length >= MAX_CART_LINE_ITEMS) {
      return { ok: false, reason: 'max_items' };
    }

    items.value = [...items.value, cleanItem];
    return { ok: true };
  }

  function updateQuantity(cartItemId: string, delta: number): CartMutationResult {
    if (!Number.isFinite(delta)) return { ok: false };
    const idx = items.value.findIndex((i) => i.cartItemId === cartItemId);
    if (idx === -1) return { ok: false };

    const currentQty = toNonNegativeInt(items.value[idx].quantity);
    const rawNextQty = Math.floor(currentQty + delta);
    if (rawNextQty <= 0) {
      items.value.splice(idx, 1);
      items.value = [...items.value];
      return { ok: true };
    }

    const clamped = rawNextQty > MAX_ITEM_QUANTITY;
    items.value[idx].quantity = Math.min(MAX_ITEM_QUANTITY, rawNextQty);
    // Re-assign array to guarantee top-level reactivity trigger across all watchers & computed
    items.value = [...items.value];
    return clamped
      ? { ok: true, clamped: true, reason: 'max_quantity' }
      : { ok: true };
  }

  function removeItem(cartItemId: string) {
    const idx = items.value.findIndex((i) => i.cartItemId === cartItemId);
    if (idx !== -1) {
      items.value.splice(idx, 1);
      items.value = [...items.value];
    }
  }

  function updateItem(cartItemId: string, updated: Partial<CartItem>) {
    const idx = items.value.findIndex((i) => i.cartItemId === cartItemId);
    if (idx === -1) return;

    if (updated.quantity !== undefined) {
      const nextQty = Number(updated.quantity);
      if (!Number.isFinite(nextQty) || Math.floor(nextQty) <= 0) {
        items.value.splice(idx, 1);
        items.value = [...items.value];
        return;
      }
    }

    items.value[idx] = sanitizeCartItem({
      ...items.value[idx],
      ...updated,
    });
    items.value = [...items.value];
  }

  function clearCart() {
    items.value = [];
  }

  return {
    items,
    totalItemsCount,
    subtotal,
    cartType,
    canAddItem,
    replaceCartWith,
    addItem,
    updateQuantity,
    updateItem,
    removeItem,
    clearCart,
  };
});
