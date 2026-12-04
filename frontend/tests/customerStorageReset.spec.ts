import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearAllCustomerBrowserData,
  countActiveLocalCustomerOrders,
  CUSTOMER_LOCAL_STORAGE_KEYS,
} from '../src/utils/customerStorageReset';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

describe('customerStorageReset', () => {
  beforeEach(() => {
    const localStorageMock = createMemoryStorage({
      sangray_guest_profile_v1: '{"name":"Budi"}',
      sangray_cart_items_v1: '[{"productId":"p1"}]',
      sangray_v2_user_orders: JSON.stringify([
        { orderNumber: 'SG-1', status: 'confirmed' },
        { orderNumber: 'SG-2', status: 'completed' },
        { orderNumber: 'SG-3', status: 'cancelled' },
      ]),
      sangray_v2_pending_payment_SG1: '{"orderNumber":"SG-1"}',
      sangray_user_lat: '-7.02',
      sangray_store_open_v2: 'true',
    });
    const sessionStorageMock = createMemoryStorage({
      sangray_v2_exit_intent_shown: '1',
    });

    vi.stubGlobal('window', {
      localStorage: localStorageMock,
      sessionStorage: sessionStorageMock,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('countActiveLocalCustomerOrders hanya menghitung pesanan non-terminal', () => {
    expect(countActiveLocalCustomerOrders()).toBe(1);
  });

  it('clearAllCustomerBrowserData menghapus seluruh key pelanggan & pending payment tanpa menyentuh cache toko', () => {
    clearAllCustomerBrowserData();

    for (const key of CUSTOMER_LOCAL_STORAGE_KEYS) {
      expect(window.localStorage.getItem(key)).toBeNull();
    }
    expect(window.localStorage.getItem('sangray_v2_pending_payment_SG1')).toBeNull();
    expect(window.sessionStorage.getItem('sangray_v2_exit_intent_shown')).toBeNull();
    expect(window.localStorage.getItem('sangray_store_open_v2')).toBe('true');
  });
});
