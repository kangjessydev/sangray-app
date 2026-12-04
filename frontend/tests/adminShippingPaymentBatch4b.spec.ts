import { createApp, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();
const mockCreateAdminShippingMethod = vi.fn();
const mockUpdateAdminShippingMethod = vi.fn();
const mockCreateAdminPaymentMethod = vi.fn();
const mockUpdateAdminPaymentMethod = vi.fn();
const mockFetchAdminPaymentMethods = vi.fn();
const mockFetchAdminShippingMethods = vi.fn();

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useRoute: () => ({ path: '/admin/settings/payments', name: 'admin-payments', query: {}, params: {} }),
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

vi.mock('@/components/BottomSheet.vue', () => ({
  default: {
    props: ['open', 'title'],
    template: '<div v-if="open" data-testid="mock-bottom-sheet"><slot /><slot name="footer" /></div>',
  },
}));

vi.mock('@/api/client', () => ({
  formatRupiah: (val: unknown) => `Rp ${Number(val || 0).toLocaleString('id-ID')}`,
  request: vi.fn().mockResolvedValue({}),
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
  createAdminShippingMethod: (...args: unknown[]) => mockCreateAdminShippingMethod(...args),
  updateAdminShippingMethod: (...args: unknown[]) => mockUpdateAdminShippingMethod(...args),
  simulateAdminShippingPricing: vi.fn().mockResolvedValue({ points: [] }),
  createAdminPaymentMethod: (...args: unknown[]) => mockCreateAdminPaymentMethod(...args),
  updateAdminPaymentMethod: (...args: unknown[]) => mockUpdateAdminPaymentMethod(...args),
  deleteAdminPaymentMethod: vi.fn(),
  fetchAdminPaymentMethods: (...args: unknown[]) => mockFetchAdminPaymentMethods(...args),
  fetchAdminShippingMethods: (...args: unknown[]) => mockFetchAdminShippingMethods(...args),
  reorderAdminPaymentMethods: vi.fn(),
}));

import ShippingMethodFormSheet from '@/components/admin/account/ShippingMethodFormSheet.vue';
import PaymentMethodFormSheet from '@/components/admin/account/PaymentMethodFormSheet.vue';
import AdminPaymentSettingsView from '@/views/AdminPaymentSettingsView.vue';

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

describe('Batch 4B: ShippingMethodFormSheet, PaymentMethodFormSheet, & AdminPaymentSettingsView', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    mockCreateAdminShippingMethod.mockResolvedValue({ id: 'sm-1', name: 'Kurir Kilat' });
    mockCreateAdminPaymentMethod.mockResolvedValue({ id: 'pm-1', name: 'QRIS Toko' });
    mockFetchAdminPaymentMethods.mockResolvedValue([]);
    mockFetchAdminShippingMethods.mockResolvedValue([]);
  });

  afterEach(() => {
    container.remove();
  });

  it('ShippingMethodFormSheet menolak jarak <= 0, menolak startTime >= endTime, & tidak mengirim peakHour saat peakEnabled false', async () => {
    const app = createApp(ShippingMethodFormSheet, {
      open: true,
      editingItem: null,
    });
    app.mount(container);
    await flushUi();

    const nameInput = container.querySelector('#ship-name') as HTMLInputElement | null;
    const distInput = container.querySelector('input[placeholder="mis. 3 atau 15"]') as HTMLInputElement | null;
    expect(nameInput).not.toBeNull();
    expect(distInput).not.toBeNull();

    setInputValue(nameInput!, 'Kurir Kilat');
    setInputValue(distInput!, '0');
    await flushUi();

    const submitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Buat Layanan'),
    );
    expect(submitBtn).toBeTruthy();

    // 1. Jarak 0 harus ditolak
    submitBtn?.click();
    await flushUi();
    expect(mockToastError).toHaveBeenCalled();
    expect(mockCreateAdminShippingMethod).not.toHaveBeenCalled();

    // 2. Jarak valid 5 km, tapi jam buka 20:00 >= jam tutup 09:00 harus ditolak
    vi.clearAllMocks();
    setInputValue(distInput!, '5');
    await flushUi();

    const startPickerBtn = container.querySelector('button[aria-label="Jam Mulai Layanan"]') as HTMLButtonElement | null;
    const endPickerBtn = container.querySelector('button[aria-label="Jam Selesai Layanan"]') as HTMLButtonElement | null;
    if (startPickerBtn && endPickerBtn) {
      startPickerBtn.click();
      await flushUi();
      const chip20 = Array.from(container.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === '20:00',
      );
      chip20?.click();
      await flushUi();

      endPickerBtn.click();
      await flushUi();
      const chip09 = Array.from(container.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === '09:00',
      );
      chip09?.click();
      await flushUi();

      submitBtn?.click();
      await flushUi();
      expect(mockToastError).toHaveBeenCalled();
      expect(mockCreateAdminShippingMethod).not.toHaveBeenCalled();

      // Kembalikan jam tutup ke 21:00 agar valid
      endPickerBtn.click();
      await flushUi();
      const chip21 = Array.from(container.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === '21:00',
      );
      chip21?.click();
      await flushUi();
    }

    // 3. Submit valid dengan peakEnabled = false tidak mengirim peakHour
    vi.clearAllMocks();
    submitBtn?.click();
    await flushUi();
    expect(mockCreateAdminShippingMethod).toHaveBeenCalledTimes(1);
    const payload = mockCreateAdminShippingMethod.mock.calls[0]?.[0] as {
      pricingConfig?: { peakHour?: unknown };
    };
    expect(payload?.pricingConfig?.peakHour).toBeUndefined();

    app.unmount();
  });

  it('PaymentMethodFormSheet tidak menawarkan Bayar di Tempat / Kasir, memvalidasi qrImageUrl wajib saat QRIS, & field rekening saat Transfer', async () => {
    const app = createApp(PaymentMethodFormSheet, {
      open: true,
      editingItem: null,
      shippingMethods: [],
    });
    app.mount(container);
    await flushUi();

    expect(container.textContent ?? '').not.toContain('Bayar di Tempat / Kasir');

    const nameInput = container.querySelector('#pay-name') as HTMLInputElement | null;
    expect(nameInput).not.toBeNull();
    setInputValue(nameInput!, 'Transfer BCA');
    await flushUi();

    const submitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Buat Metode'),
    );
    expect(submitBtn).toBeTruthy();

    // 1. Pilih Transfer Bank / E-Wallet tapi providerName/accountNumber/accountHolder kosong -> ditolak
    const transferBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Transfer Bank / E-Wallet'),
    );
    transferBtn?.click();
    await flushUi();
    submitBtn?.click();
    await flushUi();
    expect(mockToastError).toHaveBeenCalled();
    expect(mockCreateAdminPaymentMethod).not.toHaveBeenCalled();

    // 2. Pilih QRIS / Kode QR tapi qrImageUrl kosong -> ditolak
    vi.clearAllMocks();
    const qrisBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('QRIS / Kode QR'),
    );
    qrisBtn?.click();
    await flushUi();
    setInputValue(nameInput!, 'QRIS Sangray');
    await flushUi();

    submitBtn?.click();
    await flushUi();
    expect(mockToastError).toHaveBeenCalled();
    expect(mockCreateAdminPaymentMethod).not.toHaveBeenCalled();

    app.unmount();
  });

  it('AdminPaymentSettingsView bebas teks bayar tunai dan menampilkan state error + Muat Ulang saat fetch gagal', async () => {
    // 1. Sukses tapi kosong -> bebas teks Bayar Tunai
    const app1 = createApp(AdminPaymentSettingsView);
    app1.mount(container);
    await flushUi();

    const emptyText = container.textContent ?? '';
    expect(emptyText.toLowerCase()).not.toContain('bayar tunai');
    app1.unmount();

    // 2. Gagal fetch -> tampil tombol Muat Ulang dan BUKAN empty state "Belum Ada Metode Pembayaran"
    container.innerHTML = '';
    mockFetchAdminPaymentMethods.mockRejectedValueOnce(new Error('Server timeout'));
    const app2 = createApp(AdminPaymentSettingsView);
    app2.mount(container);
    await flushUi();

    const errText = container.textContent ?? '';
    expect(errText).toContain('Muat Ulang');
    expect(errText).not.toContain('Belum Ada Metode Pembayaran');

    app2.unmount();
  });
});
