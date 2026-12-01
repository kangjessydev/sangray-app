import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, nextTick, ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { useCartStore } from '@/stores/cart';
import { useGuestProfileStore } from '@/stores/guestProfile';
import type { PaymentChannelSettings } from '@/utils/operationalStorage';

const pushMock = vi.fn();
const requestMock = vi.fn();

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
  }),
}));

vi.mock('@/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/client')>();
  return {
    ...actual,
    request: (...args: unknown[]) => requestMock(...args),
  };
});

import { useCheckoutSubmit } from '@/composables/useCheckoutSubmit';

function setupCheckoutSubmit(overrides: {
  isStoreOpen?: boolean;
  orderType?: 'delivery' | 'pickup';
  deliveryType?: 'cafe_courier' | 'gosend_estimate';
  paymentMethod?: 'gopay_qris' | 'bank_transfer' | 'cash';
  deliveryFee?: bigint;
  totalDiscount?: bigint;
  hasValidDeliveryPin?: boolean;
} = {}) {
  const paymentMethodCode = ref<'gopay_qris' | 'bank_transfer' | 'cash'>(
    overrides.paymentMethod ?? 'gopay_qris',
  );
  const submitting = ref(false);
  const hasSubmittedOrder = ref(false);
  const paymentOps = ref<PaymentChannelSettings>({
    qrisEnabled: true,
    bankTransferEnabled: true,
    codEnabled: true,
    bankName: 'BCA',
    bankAccountNumber: '1234567890',
    bankAccountName: 'Sangray',
    qrisLabel: 'QRIS Sangray',
    qrisImageUrl: '',
  });
  const orderType = ref<'delivery' | 'pickup'>(overrides.orderType ?? 'delivery');
  const selectedDeliveryType = ref<'cafe_courier' | 'gosend_estimate'>(
    overrides.deliveryType ?? 'cafe_courier',
  );
  const timingMode = ref<'asap' | 'scheduled'>('asap');
  const selectedSlotId = ref('');
  const deliveryQuoteError = ref<string | null>(null);
  const appliedPromoCode = ref<string | null>(null);
  const exitIntentClaimed = ref(false);

  const onOpenReceiverSheet = vi.fn();
  const onOpenMapSheet = vi.fn();
  const onOpenScheduleSheet = vi.fn();
  const onOpenPaymentSheet = vi.fn();

  const composable = useCheckoutSubmit({
    paymentMethodCode,
    submitting,
    hasSubmittedOrder,
    paymentOps,
    isStoreOpenNow: computed(() => overrides.isStoreOpen ?? true),
    storeClosedBannerText: computed(() => 'Kafe sedang tutup sementara.'),
    orderType,
    selectedDeliveryType,
    timingMode,
    selectedSlotId,
    selectedServerSlot: computed(() => null),
    hasValidDeliveryPin: computed(() => overrides.hasValidDeliveryPin ?? true),
    deliveryQuoteError,
    isDeliveryActive: computed(() => true),
    isPickupActive: computed(() => true),
    isCafeCourierActive: computed(() => true),
    isGoSendActive: computed(() => true),
    isInCafeCourierRange: computed(() => true),
    isInGoSendRange: computed(() => true),
    courierMaxDistanceKm: computed(() => 3),
    gosendMaxDistanceKm: computed(() => 15),
    deliveryFee: computed(() => overrides.deliveryFee ?? 5000n),
    totalDiscount: computed(() => overrides.totalDiscount ?? 0n),
    appliedPromoCode,
    exitIntentClaimed,
    onOpenReceiverSheet,
    onOpenMapSheet,
    onOpenScheduleSheet,
    onOpenPaymentSheet,
  });

  return {
    composable,
    paymentMethodCode,
    submitting,
    hasSubmittedOrder,
    onOpenReceiverSheet,
    onOpenMapSheet,
  };
}

describe('useCheckoutSubmit — Characterization Tests (COD Rp 50rb, Validasi, & placeOrder)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    pushMock.mockReset();
    requestMock.mockReset();

    const cart = useCartStore();
    cart.addItem({
      cartItemId: 'ci-1',
      productId: 'prod-1',
      productName: 'Es Kopi Susu',
      slug: 'es-kopi-susu',
      imagePath: null,
      isPreorder: false,
      basePrice: 22000n,
      variantId: 'var-1',
      variantName: 'Regular',
      variantAdjustment: 0n,
      selectedAddons: [{ optionId: 'add-1', name: 'Oat Milk', price: 5000n }],
      quantity: 1,
      note: 'less sugar',
      unitPrice: 27000n,
    });

    const guest = useGuestProfileStore();
    guest.updateProfile({
      name: 'Budi Santoso',
      phone: '081234567890',
      address: 'Jl. Sukaramai No. 12',
      addressNote: 'Pager hijau',
      latitude: -7.028,
      longitude: 107.546,
    });
  });

  it('mengizinkan COD saat grandTotal <= Rp 50.000 dan memblokir COD + fallback QRIS saat > Rp 50.000 (ADR-007)', async () => {
    const cart = useCartStore();
    const { composable, paymentMethodCode } = setupCheckoutSubmit({
      paymentMethod: 'cash',
      deliveryFee: 5000n,
    });

    // 27.000 + 5.000 = 32.000 <= 50.000 -> COD diizinkan
    expect(composable.grandTotal.value).toBe(32000n);
    expect(composable.isCodAllowed.value).toBe(true);
    expect(composable.codBlockedReason.value).toBeNull();

    // Tambah qty jadi 2 -> 54.000 + 5.000 = 59.000 > 50.000 -> COD diblokir & fallback ke gopay_qris
    cart.updateQuantity('ci-1', 1);
    await nextTick();

    expect(composable.grandTotal.value).toBe(59000n);
    expect(composable.isCodAllowed.value).toBe(false);
    expect(composable.codBlockedReason.value).toContain('Rp 50.000');
    expect(paymentMethodCode.value).toBe('gopay_qris');
  });

  it('memblokir submit saat kafe sedang tutup (F-C17) tanpa memanggil API', async () => {
    const { composable } = setupCheckoutSubmit({ isStoreOpen: false });
    await composable.handleSubmitCheckout();

    expect(requestMock).not.toHaveBeenCalled();
    expect(composable.checkoutError.value).toContain('tutup');
  });

  it('memblokir submit delivery saat pin peta belum valid (F-C08) dan membuka map sheet', async () => {
    const { composable, onOpenMapSheet } = setupCheckoutSubmit({ hasValidDeliveryPin: false });
    await composable.handleSubmitCheckout();

    expect(requestMock).not.toHaveBeenCalled();
    expect(onOpenMapSheet).toHaveBeenCalledTimes(1);
    expect(composable.checkoutError.value).toContain('peta');
  });

  it('mengirim POST /checkout dengan header Idempotency-Key yang stabil, mengosongkan keranjang, dan mengarahkan ke halaman pembayaran', async () => {
    requestMock.mockResolvedValueOnce({
      order: {
        id: 'ord-uuid-1',
        orderNumber: 'SGR-20261125-001',
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        paymentMethodCodeSnapshot: 'gopay_qris',
        totalAmount: '32000',
      },
      rawAccessToken: 'tok-abc-123',
    });

    const cart = useCartStore();
    const { composable } = setupCheckoutSubmit({
      paymentMethod: 'gopay_qris',
      deliveryFee: 5000n,
    });

    await composable.handleSubmitCheckout();

    expect(requestMock).toHaveBeenCalledTimes(1);
    const [endpoint, init] = requestMock.mock.calls[0] as [string, RequestInit];
    expect(endpoint).toBe('/checkout');
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers['Idempotency-Key']).toMatch(/^SG-/);

    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody.customerName).toBe('Budi Santoso');
    expect(parsedBody.deliveryAddress).toBe('Jl. Sukaramai No. 12 (Patokan: Pager hijau)');
    expect(parsedBody.items).toEqual([
      {
        productId: 'prod-1',
        variantId: 'var-1',
        quantity: 1,
        note: 'less sugar',
        addons: [{ addonOptionId: 'add-1' }],
      },
    ]);

    expect(cart.items).toHaveLength(0);
    expect(pushMock).toHaveBeenCalledWith({
      path: '/pembayaran/SGR-20261125-001',
      query: { t: 'tok-abc-123' },
    });
  });

  it('mempertahankan Idempotency-Key yang sama saat retry jaringan tanpa perubahan isi keranjang (F-C09)', async () => {
    requestMock.mockRejectedValueOnce(new Error('Network timeout'));
    requestMock.mockResolvedValueOnce({
      order: {
        id: 'ord-uuid-2',
        orderNumber: 'SGR-20261125-002',
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        totalAmount: '32000',
      },
      rawAccessToken: 'tok-retry-123',
    });

    const { composable } = setupCheckoutSubmit();

    await composable.handleSubmitCheckout();
    expect(composable.checkoutError.value).toBeTruthy();

    await composable.handleSubmitCheckout();
    expect(requestMock).toHaveBeenCalledTimes(2);

    const firstKey = (requestMock.mock.calls[0][1].headers as Record<string, string>)['Idempotency-Key'];
    const secondKey = (requestMock.mock.calls[1][1].headers as Record<string, string>)['Idempotency-Key'];
    expect(firstKey).toBe(secondKey);
  });
});
