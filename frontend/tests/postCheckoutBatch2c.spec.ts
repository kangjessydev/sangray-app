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

let mockRoute = {
  params: { id: 'SG-QRIS-1' } as Record<string, string>,
  query: { t: 'tok-1', mode: 'attach-proof' } as Record<string, string>,
  path: '/pembayaran/SG-QRIS-1',
};

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    useRoute: () => mockRoute,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      back: vi.fn(),
    }),
  };
});

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

describe('Batch 2C Post-Checkout — TrackingStatusCard, PaymentView QRIS Reupload, & InvoiceView ADR-017', () => {
  beforeEach(() => {
    storageMap.clear();
    document.body.innerHTML = '';
    requestMock.mockReset();
    setActivePinia(createPinia());
  });

  it('[T-G1-07] TrackingStatusCard menampilkan "Bukti pembayaran diterima" dan "Ganti Bukti" saat hasPaymentProof=true & paymentProofUrl=null', async () => {
    const { default: TrackingStatusCard } = await import(
      '@/components/tracking/TrackingStatusCard.vue'
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(TrackingStatusCard, {
      orderData: {
        orderNumber: 'SG-001',
        status: 'awaiting_payment',
        paymentStatus: 'pending',
        hasPaymentProof: true,
        paymentProofUrl: null,
        paymentSubmittedAt: '2026-12-04T05:00:00.000Z',
        totalAmount: '25000',
        orderType: 'pickup',
      },
      statusMeta: {
        label: 'Menunggu Verifikasi',
        badgeClass: 'bg-amber-50 text-amber-800',
        isCompleted: false,
        isCancelled: false,
      },
      copiedOrderNumber: false,
      isAwaitingPaymentUnpaid: false,
      isAwaitingPaymentVerification: true,
      isPaymentExpired: false,
      whatsappCashierUrl: '',
      orderStepper: { currentStep: 0, progressPercent: 0, steps: [] },
      showStepper: false,
      serviceBadgeLabel: 'Ambil Sendiri',
      serviceIconKind: 'pickup',
      canReuploadProof: true,
    });
    app.mount(container);
    await nextTick();

    const text = container.textContent ?? '';
    expect(text).toContain('Bukti pembayaran diterima');
    expect(text).toContain('Ganti Bukti');
    expect(text).not.toContain('Lampirkan Bukti');

    app.unmount();
    container.remove();
  });

  it('[T-G1-09] InvoiceView non-tunai (gopay_qris) dengan paymentStatus="unpaid" TIDAK boleh menampilkan copy Bayar Tunai', async () => {
    mockRoute = {
      params: { id: 'SG-INV-1' },
      query: { t: 'tok-inv-1' },
      path: '/invoice/SG-INV-1',
    };
    requestMock.mockResolvedValue({
      id: 'ord-inv-1',
      orderNumber: 'SG-INV-1',
      customerName: 'Budi',
      customerPhone: '+6281234567890',
      orderType: 'delivery',
      status: 'placed',
      paymentStatus: 'unpaid',
      paymentMethodCode: 'gopay_qris',
      paymentMethodCodeSnapshot: 'gopay_qris',
      paymentMethodSnapshot: { name: 'GoPay / QRIS Merchant', archetype: 'qr_image' },
      subtotal: '25000',
      deliveryFee: '0',
      discountAmount: '0',
      totalAmount: '25000',
      createdAt: '2026-12-04T05:00:00.000Z',
      items: [],
    });

    const { default: InvoiceView } = await import('@/views/InvoiceView.vue');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(InvoiceView);
    app.use(createPinia());
    app.mount(container);
    await flushPromises();

    const text = container.textContent ?? '';
    expect(text).not.toContain('Bayar tunai ke kurir');
    expect(text).not.toContain('Bayar tunai di kasir');

    app.unmount();
    container.remove();
  });

  it('[T-G1-08] PaymentView ?mode=attach-proof langsung buka form upload & memblokir submit ulang kosong (proofPreviewUrl=null)', async () => {
    mockRoute = {
      params: { id: 'SG-QRIS-1' },
      query: { t: 'tok-qris-1', mode: 'attach-proof' },
      path: '/pembayaran/SG-QRIS-1',
    };
    requestMock.mockImplementation((path: string) => {
      if (path.includes('/payment-instructions')) {
        return Promise.resolve({
          paymentMethodCode: 'gopay_qris',
          paymentMethodName: 'GoPay / QRIS Merchant',
          archetype: 'qr_image',
          requiresProof: false,
          qrImageUrl: 'https://example.com/qr.png',
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
        });
      }
      return Promise.resolve({
        id: 'ord-qris-1',
        orderNumber: 'SG-QRIS-1',
        customerName: 'Budi',
        customerPhone: '+6281234567890',
        orderType: 'pickup',
        status: 'awaiting_payment',
        paymentStatus: 'pending',
        paymentMethodCode: 'gopay_qris',
        paymentMethodCodeSnapshot: 'gopay_qris',
        paymentMethodSnapshot: {
          name: 'GoPay / QRIS Merchant',
          archetype: 'qr_image',
          requiresProof: false,
        },
        hasPaymentProof: false,
        paymentProofUrl: null,
        paymentSubmittedAt: '2026-12-04T05:00:00.000Z',
        paymentExpiresAt: new Date(Date.now() + 600_000).toISOString(),
        subtotal: '25000',
        deliveryFee: '0',
        discountAmount: '0',
        totalAmount: '25000',
        createdAt: '2026-12-04T05:00:00.000Z',
        items: [],
      });
    });

    const { default: PaymentView } = await import('@/views/PaymentView.vue');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(PaymentView);
    app.use(createPinia());
    app.mount(container);
    await flushPromises();

    const submitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Kirim Ulang Bukti Pembayaran'),
    ) as HTMLButtonElement | undefined;

    expect(submitBtn).toBeDefined();
    expect(submitBtn!.disabled).toBe(true);

    app.unmount();
    container.remove();
  });
});
