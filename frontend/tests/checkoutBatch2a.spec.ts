// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, nextTick, ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { useCartStore } from '@/stores/cart';
import { useGuestProfileStore } from '@/stores/guestProfile';
import { DEFAULT_STORE_OPERATIONS, type PaymentChannelSettings } from '@/utils/operationalStorage';

const pushMock = vi.fn();
const requestMock = vi.fn();
const evaluateApiMock = vi.fn();

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
  }),
  useRoute: () => ({ query: {} }),
  onBeforeRouteLeave: vi.fn(),
}));

vi.mock('@/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/client')>();
  return {
    ...actual,
    request: (...args: unknown[]) => requestMock(...args),
  };
});

vi.mock('@/utils/promoStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/promoStorage')>();
  return {
    ...actual,
    evaluateCheckoutPromosViaApi: (...args: unknown[]) => evaluateApiMock(...args),
    fetchPublicPromosFromApi: vi.fn().mockResolvedValue([]),
  };
});

import { useCheckoutSubmit } from '@/composables/useCheckoutSubmit';
import { useCheckoutPromosAndExitIntent } from '@/composables/useCheckoutPromosAndExitIntent';

function createBaseSubmitOptions(overrides: {
  paymentMethodCode?: string;
  paymentOps?: Partial<PaymentChannelSettings>;
  isFetchingQuote?: boolean;
  isEvaluatingPromos?: boolean;
} = {}) {
  const paymentMethodCode = ref(overrides.paymentMethodCode ?? 'gopay_qris');
  const submitting = ref(false);
  const hasSubmittedOrder = ref(false);
  const isFetchingQuote = ref(overrides.isFetchingQuote ?? false);
  const isEvaluatingPromos = ref(overrides.isEvaluatingPromos ?? false);
  const paymentOps = ref<PaymentChannelSettings>({
    qrisEnabled: true,
    bankTransferEnabled: true,
    codEnabled: false,
    qrisImageUrl: '',
    bankName: 'BCA',
    bankAccountNumber: '',
    bankAccountHolder: '',
    ...(overrides.paymentOps ?? {}),
  });

  const api = useCheckoutSubmit({
    paymentMethodCode,
    submitting,
    hasSubmittedOrder,
    paymentOps,
    isStoreOpenNow: computed(() => true),
    storeClosedBannerText: computed(() => 'Tutup'),
    orderType: ref('pickup'),
    selectedDeliveryType: ref('cafe_courier'),
    timingMode: ref('asap'),
    selectedSlotId: ref('asap'),
    selectedServerSlot: computed(() => null),
    hasValidDeliveryPin: computed(() => false),
    deliveryQuoteError: ref(null),
    isDeliveryActive: computed(() => true),
    isPickupActive: computed(() => true),
    isCafeCourierActive: computed(() => true),
    isGoSendActive: computed(() => true),
    isInCafeCourierRange: computed(() => true),
    isInGoSendRange: computed(() => true),
    courierMaxDistanceKm: computed(() => 2),
    gosendMaxDistanceKm: computed(() => 10),
    deliveryFee: computed(() => 0n),
    totalDiscount: computed(() => 0n),
    appliedPromoCode: ref(null),
    exitIntentClaimed: ref(false),
    isFetchingQuote,
    isEvaluatingPromos,
    onOpenReceiverSheet: vi.fn(),
    onOpenMapSheet: vi.fn(),
    onOpenScheduleSheet: vi.fn(),
    onOpenPaymentSheet: vi.fn(),
  } as any);

  return { ...api, paymentMethodCode, isFetchingQuote, isEvaluatingPromos };
}

describe('Batch 2A Checkout — Guard, Cashless, Voucher, & Countdown WIB', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    pushMock.mockReset();
    requestMock.mockReset();
    evaluateApiMock.mockReset();

    const cartStore = useCartStore();
    cartStore.addItem({
      productId: 'prod-1',
      name: 'Kopi Susu',
      slug: 'kopi-susu',
      imageUrl: '',
      unitPrice: 25000n,
      quantity: 1,
      selectedAddons: [],
    });

    const guestStore = useGuestProfileStore();
    guestStore.updateProfile({
      name: 'Budi',
      phone: '081234567890',
      address: 'Jl. Soreang No. 1',
    });
  });

  it('memblokir handleSubmitCheckout() saat isFetchingQuote atau isEvaluatingPromos aktif (0 POST /checkout)', async () => {
    const { handleSubmitCheckout, isFetchingQuote, isEvaluatingPromos } = createBaseSubmitOptions({
      isFetchingQuote: true,
    });

    await handleSubmitCheckout();
    expect(requestMock).not.toHaveBeenCalled();

    isFetchingQuote.value = false;
    isEvaluatingPromos.value = true;
    await handleSubmitCheckout();
    expect(requestMock).not.toHaveBeenCalled();
  });

  it('fallback lokal tidak pernah memilih "cash" meski qrisEnabled=false & bankTransferEnabled=false', async () => {
    const { paymentMethodCode } = createBaseSubmitOptions({
      paymentMethodCode: 'cash',
      paymentOps: { qrisEnabled: false, bankTransferEnabled: false, codEnabled: true },
    });
    await nextTick();
    expect(paymentMethodCode.value).not.toBe('cash');
  });

  it('mengarahkan order lunas / total Rp 0 langsung ke /tracking/:id (bukan /pembayaran/:id)', async () => {
    requestMock.mockResolvedValueOnce({
      order: {
        id: 'ord-free-1',
        orderNumber: 'SG-FREE-1',
        status: 'confirmed',
        paymentStatus: 'paid',
        totalAmount: '0',
      },
      rawAccessToken: 'tok-free-123',
    });

    const { handleSubmitCheckout } = createBaseSubmitOptions();
    await handleSubmitCheckout();

    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(pushMock.mock.calls[0][0]).toEqual({
      path: '/tracking/SG-FREE-1',
      query: { t: 'tok-free-123' },
    });
  });

  it('melepas appliedPromoCode secara otomatis & menyetel promoError saat evaluasi server mengembalikan voucherError', async () => {
    evaluateApiMock.mockResolvedValueOnce({
      voucherDiscount: 0,
      paymentMethodDiscount: 0,
      exitIntentDiscount: 0,
      deliveryDiscount: 0,
      totalDiscount: 0,
      appliedVoucher: null,
      appliedPaymentPromo: null,
      appliedExitIntentPromo: null,
      appliedDeliveryPromo: null,
      voucherError: 'Minimal belanja Rp 50.000 belum terpenuhi',
    });

    const promos = useCheckoutPromosAndExitIntent({
      deliveryFee: computed(() => 0n),
      orderType: ref('pickup'),
      selectedDeliveryType: ref('cafe_courier'),
      paymentMethodCode: ref('gopay_qris'),
      deliveryOps: ref({} as any),
      activeGoSendPricing: computed(() => ({ fee: 0, isPeak: false })),
      nowTick: ref(new Date()),
      submitting: ref(false),
      hasSubmittedOrder: ref(false),
    });

    promos.appliedPromoCode.value = 'HEMAT50';
    promos.scheduleServerPromoEvaluation(true);
    await Promise.resolve();
    await Promise.resolve();
    await nextTick();

    expect(promos.appliedPromoCode.value).toBeNull();
    expect(promos.promoError.value).toBe('Minimal belanja Rp 50.000 belum terpenuhi');
  });

  it('computeSecondsUntilOpenTodayWib menghitung sisa detik aktual WIB (08:58:50 menuju 09:00:00 = 70 detik)', async () => {
    const mod = (await import('@/views/CheckoutView.vue')) as {
      computeSecondsUntilOpenTodayWib?: (ops: typeof DEFAULT_STORE_OPERATIONS, nowMs: number) => number | null;
    };
    expect(typeof mod.computeSecondsUntilOpenTodayWib).toBe('function');
    const ops = {
      ...DEFAULT_STORE_OPERATIONS,
      isOpen: true,
      weeklySchedule: DEFAULT_STORE_OPERATIONS.weeklySchedule.map((d) =>
        d.day === 5 ? { ...d, isOpen: true, openTime: '09:00', closeTime: '22:00' } : d,
      ),
    };
    // 2026-12-04 (Jumat) 08:58:50 WIB = 01:58:50 UTC
    const nowMs = Date.parse('2026-12-04T01:58:50.000Z');
    expect(mod.computeSecondsUntilOpenTodayWib!(ops, nowMs)).toBe(70);
  });
});
