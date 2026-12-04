// @vitest-environment happy-dom
import { createApp, nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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

describe('Batch 2B Checkout — Defaults Cashless/No-Scheduled, StoreStatusSheet, & Courier Reason Inline', () => {
  beforeEach(() => {
    storageMap.clear();
    document.body.innerHTML = '';
  });

  it('DEFAULT_PAYMENT_SETTINGS dan DEFAULT_STORE_OPERATIONS bersih dari COD, rekening dummy, dan jadwal aktif', async () => {
    const mod = await import('@/utils/operationalStorage');

    expect(mod.DEFAULT_PAYMENT_SETTINGS.codEnabled).toBe(false);
    expect(mod.DEFAULT_PAYMENT_SETTINGS.bankAccountNumber).toBe('');
    expect(mod.DEFAULT_PAYMENT_SETTINGS.bankAccountHolder).toBe('');

    expect(mod.DEFAULT_STORE_OPERATIONS.allowScheduledOrders).toBe(false);
    expect(mod.loadStoreOperations().allowScheduledOrders).toBe(false);
  });

  it('CheckoutStoreStatusSheet mode closed_initial & just_closed tanpa slot jadwal tidak menampilkan teks "slot jadwal"', async () => {
    const { default: CheckoutStoreStatusSheet } = await import(
      '@/components/checkout/CheckoutStoreStatusSheet.vue'
    );

    for (const mode of ['closed_initial', 'just_closed'] as const) {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const app = createApp(CheckoutStoreStatusSheet, {
        open: true,
        mode,
        openTimeLabel: 'Besok 09:00 WIB',
        hasScheduledSlot: false,
        allowScheduled: false,
        orderType: 'delivery',
      });
      app.mount(container);
      await nextTick();

      const text = document.body.textContent ?? '';
      expect(text).not.toContain('slot jadwal');
      expect(text).toContain('09:00 WIB');
      expect(text).toContain('Kembali ke Menu');

      app.unmount();
      container.remove();
    }
  });

  it('CheckoutStoreStatusSheet mode just_opened tanpa jadwal tidak menawarkan tombol "Tetap sesuai jadwal"', async () => {
    const { default: CheckoutStoreStatusSheet } = await import(
      '@/components/checkout/CheckoutStoreStatusSheet.vue'
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(CheckoutStoreStatusSheet, {
      open: true,
      mode: 'just_opened',
      hasScheduledSlot: false,
      allowScheduled: false,
      orderType: 'pickup',
    });
    app.mount(container);
    await nextTick();

    const text = document.body.textContent ?? '';
    expect(text).not.toContain('sesuai jadwal');
    expect(text).toContain('Ambil Sekarang');

    app.unmount();
    container.remove();
  });

  it('CheckoutFulfillmentSection menampilkan alasan kurir offline (3-Layer Courier Gate) secara inline', async () => {
    const { default: CheckoutFulfillmentSection } = await import(
      '@/components/checkout/CheckoutFulfillmentSection.vue'
    );
    const { DEFAULT_DELIVERY_OPERATIONS } = await import('@/utils/operationalStorage');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(CheckoutFulfillmentSection, {
      orderType: 'delivery',
      selectedDeliveryType: 'gosend_estimate',
      availableShippingMethods: [
        {
          id: 'ship-cafe',
          code: 'cafe_courier',
          name: 'Kurir Kafe Sangray',
          fulfillmentKind: 'internal_courier',
          pricingMode: 'tiered_zones',
          maxDistanceM: 2000,
          badge: 'hemat',
          available: false,
          outOfRange: false,
          isPeakHour: false,
          deliveryFee: 0n,
          standardDeliveryFee: 0n,
          reason: 'Kurir sedang istirahat hingga 14:00',
        },
      ],
      hasLoadedShippingMethods: true,
      isDeliveryActive: true,
      isPickupActive: true,
      isCafeCourierActive: false,
      isGoSendActive: true,
      isInCafeCourierRange: true,
      isInGoSendRange: true,
      courierMaxDistanceKm: 2,
      distanceKmLabel: '1.2 km',
      hasDeliveryPin: true,
      deliveryOps: DEFAULT_DELIVERY_OPERATIONS,
      activeGoSendPricing: { fee: 12000, isPeak: false },
      cafeCourierPromoBadge: null,
      goSendPromoBadge: null,
      hasBasicInfo: true,
      guestName: 'Budi',
      guestPhone: '081234567890',
      guestAddress: 'Jl. Soreang 1',
      guestAddressNote: '',
      timingMode: 'asap',
      scheduledSummaryLabel: 'Kirim Langsung',
      allowScheduled: false,
    });
    app.mount(container);
    await nextTick();

    const text = container.textContent ?? '';
    expect(text).toContain('Kurir sedang istirahat hingga 14:00');

    app.unmount();
    container.remove();
  });
});
