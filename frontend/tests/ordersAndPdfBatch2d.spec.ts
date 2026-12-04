// @vitest-environment happy-dom
import { createApp, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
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

const requestMock = vi.fn();
vi.mock('@/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/client')>();
  return {
    ...actual,
    request: (...args: unknown[]) => requestMock(...args),
    registerUnauthorizedHandler: vi.fn(),
  };
});

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    useRoute: () => ({ path: '/', query: {}, params: {} }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  };
});

const splitTextMock = vi.fn((text: string) => [text]);
const textCalls: Array<{ text: unknown; x: number; y: number; opts?: unknown }> = [];

vi.mock('jspdf', () => {
  class FakeJsPDF {
    setFont() {}
    setFontSize() {}
    setTextColor() {}
    setDrawColor() {}
    setLineWidth() {}
    setLineDashPattern() {}
    line() {}
    save() {}
    splitTextToSize(text: string, width: number) {
      splitTextMock(text);
      const maxChars = Math.max(10, Math.floor(width / 1.8));
      const out: string[] = [];
      for (let i = 0; i < text.length; i += maxChars) {
        out.push(text.slice(i, i + maxChars));
      }
      return out.length > 0 ? out : [''];
    }
    text(text: unknown, x: number, y: number, opts?: unknown) {
      textCalls.push({ text, x, y, opts });
    }
  }
  return { jsPDF: FakeJsPDF };
});

describe('Batch 2D — BottomNav Badge Sync, PDF Token Wrap, & Multi-Tab Order History', () => {
  beforeEach(() => {
    storageMap.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    requestMock.mockReset();
    splitTextMock.mockClear();
    textCalls.length = 0;
  });

  it('[T-G1-11] BottomNav menghitung pesanan awaiting_payment unpaid agar sinkron dengan Tab Berjalan di /pesanan', async () => {
    localStorageShim.setItem(
      'sangray_v2_user_orders',
      JSON.stringify([
        {
          orderNumber: 'SG-UNPAID-1',
          status: 'awaiting_payment',
          paymentStatus: 'unpaid',
          createdAt: '2026-12-04T05:00:00.000Z',
        },
        {
          orderNumber: 'SG-PREP-2',
          status: 'preparing',
          paymentStatus: 'paid',
          createdAt: '2026-12-04T05:05:00.000Z',
        },
        {
          orderNumber: 'SG-DONE-3',
          status: 'completed',
          paymentStatus: 'paid',
          createdAt: '2026-12-04T04:00:00.000Z',
        },
      ]),
    );

    const { default: BottomNav } = await import('@/components/BottomNav.vue');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(BottomNav);
    app.mount(container);
    await nextTick();

    const ordersTabBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Pesanan'),
    );
    expect(ordersTabBtn).toBeDefined();
    expect(ordersTabBtn!.textContent).toContain('2');

    app.unmount();
    container.remove();
  });

  it('[T-G1-10] receiptPdf.ts membungkus Token Lacak 64 karakter lewat addLabeledBlock (tidak single-line align right)', async () => {
    const { downloadThermalReceiptPdf } = await import('@/utils/receiptPdf');
    const longToken = 'a'.repeat(64);

    await downloadThermalReceiptPdf({
      invoiceData: {
        orderNumber: 'SG-PDF-1',
        status: 'confirmed',
        paymentStatus: 'paid',
        paymentMethodCodeSnapshot: 'gopay_qris',
        orderType: 'pickup',
        customerName: 'Pelanggan Dengan Nama Sangat Panjang Sekali',
        customerPhone: '081234567890',
        createdAt: '2026-12-04T05:00:00.000Z',
        subtotal: '25000',
        deliveryFee: '0',
        discountAmount: '0',
        totalAmount: '25000',
        items: [{ productName: 'Kopi Susu', quantity: 1, lineTotal: '25000' }],
      },
      activeToken: longToken,
      outletName: 'Sangray Kopi',
      outletAddress: 'Soreang',
      parsedAddress: { address: '', landmark: null },
      parsedNote: { cleanNote: '', isExactCash: false, codPaidAmount: null, codChangeAmount: 0 },
    });

    const rightAlignedLongToken = textCalls.find(
      (c) =>
        typeof c.text === 'string' &&
        c.text === longToken &&
        (c.opts as { align?: string } | undefined)?.align === 'right',
    );
    expect(rightAlignedLongToken).toBeUndefined();
    expect(splitTextMock).toHaveBeenCalledWith(longToken);
  });

  it('useOrdersHistory.refreshOrdersFromServer tidak menghapus order baru dari tab lain selama fetch in-flight', async () => {
    localStorageShim.setItem(
      'sangray_v2_user_orders',
      JSON.stringify([
        {
          orderNumber: 'SG-OLD-1',
          accessToken: 'tok-old',
          status: 'placed',
          createdAt: '2026-12-04T05:00:00.000Z',
        },
      ]),
    );

    let resolveFetch!: (val: unknown) => void;
    requestMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const { useOrdersHistory } = await import('@/composables/useOrdersHistory');
    const history = useOrdersHistory();
    const syncPromise = history.refreshOrdersFromServer(true);

    // Simulasikan Tab B menyimpan order baru saat fetch Tab A masih berjalan
    localStorageShim.setItem(
      'sangray_v2_user_orders',
      JSON.stringify([
        {
          orderNumber: 'SG-NEW-2',
          accessToken: 'tok-new',
          status: 'awaiting_payment',
          createdAt: '2026-12-04T05:10:00.000Z',
        },
        {
          orderNumber: 'SG-OLD-1',
          accessToken: 'tok-old',
          status: 'placed',
          createdAt: '2026-12-04T05:00:00.000Z',
        },
      ]),
    );

    resolveFetch({
      orderNumber: 'SG-OLD-1',
      status: 'preparing',
      createdAt: '2026-12-04T05:00:00.000Z',
    });
    await syncPromise;

    const saved = JSON.parse(localStorageShim.getItem('sangray_v2_user_orders') || '[]') as Array<{
      orderNumber: string;
      accessToken?: string;
      status: string;
    }>;
    const newOrder = saved.find((o) => o.orderNumber === 'SG-NEW-2');
    const oldOrder = saved.find((o) => o.orderNumber === 'SG-OLD-1');

    expect(newOrder).toBeDefined();
    expect(newOrder?.accessToken).toBe('tok-new');
    expect(oldOrder?.status).toBe('preparing');
  });
});
