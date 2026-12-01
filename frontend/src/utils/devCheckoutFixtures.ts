import type { CartItem } from '@/types';
import { evaluateCheckoutPromos, type V2PromoRule } from '@/utils/promoStorage';
import type { PaymentMethodItem } from '@/utils/shippingPaymentApi';
import type { DeliveryOperationsSettings } from '@/utils/operationalStorage';
import type { CheckoutUpsellProduct } from '@/components/checkout/CheckoutCartUpsellSection.vue';
import type {
  AvailableQuoteShippingMethod,
  ServerDeliveryQueueInfo,
} from '@/composables/useCheckoutDeliveryAndSlots';
import type { ServerDeliverySlotDay } from '@/components/checkout/CheckoutScheduleSheet.vue';
import type { StoreStatusSheetMode } from '@/components/checkout/CheckoutStoreStatusSheet.vue';

export type DevCheckoutPresetId =
  | 'delivery-ready'
  | 'delivery-incomplete'
  | 'pickup-cash'
  | 'scheduled-nudge'
  | 'store-closed';

export interface DevCheckoutPreset {
  id: DevCheckoutPresetId;
  title: string;
  subtitle: string;
  badge: string;
  badgeTone: 'amber' | 'green' | 'blue' | 'red' | 'gray';
  orderType: 'delivery' | 'pickup';
  selectedDeliveryType: string;
  timingMode: 'asap' | 'scheduled';
  selectedDateKey: string;
  selectedSlotId: string;
  isStoreOpenNow: boolean;
  allowAsap: boolean;
  allowScheduled: boolean;
  asapUnavailableReason: string | null;
  openTimeSummaryLabel: string;
  minutesUntilOpenToday: number | null;
  openStoreStatusSheet: boolean;
  storeStatusSheetMode: StoreStatusSheetMode;
  hasBasicInfo: boolean;
  guestName: string;
  guestPhone: string;
  guestAddress: string;
  guestAddressNote: string;
  hasDeliveryPin: boolean;
  distanceKmLabel: string | null;
  orderNote: string;
  items: CartItem[];
  availableShippingMethods: AvailableQuoteShippingMethod[];
  estimatedDurationMinutes: number;
  queueInfo: ServerDeliveryQueueInfo | null;
  paymentMethods: PaymentMethodItem[];
  paymentMethodCode: string;
  appliedVoucherCode: string | null;
  codCashPreset: 'exact' | '50000' | '100000' | 'custom';
  codCustomAmount: string;
  activeVouchers: V2PromoRule[];
  autoPromos?: V2PromoRule[];
  paymentMethodPromoDiscount: bigint;
  deliveryPromoDiscount: bigint;
  paymentPromoBadges: Record<string, string>;
  deliveryPromoBadges: Record<string, string>;
}

export interface DevCheckoutMutableState {
  preset: DevCheckoutPreset;
  orderType: 'delivery' | 'pickup';
  selectedDeliveryType: string;
  timingMode: 'asap' | 'scheduled';
  selectedDateKey: string;
  selectedSlotId: string;
  hasBasicInfo: boolean;
  guestName: string;
  guestPhone: string;
  guestAddress: string;
  guestAddressNote: string;
  hasDeliveryPin: boolean;
  distanceKmLabel: string | null;
  orderNote: string;
  items: CartItem[];
  paymentMethodCode: string;
  appliedVoucherCode: string | null;
  promoError: string | null;
  codCashPreset: 'exact' | '50000' | '100000' | 'custom';
  codCustomAmount: string;
}

export const DEV_CHECKOUT_DELIVERY_OPS: DeliveryOperationsSettings = {
  isCafeCourierOnline: true,
  courierMaxDistanceKm: 4,
  courierActiveSlots: ['10:00 - 11:00', '13:00 - 14:00', '16:00 - 17:00'],
  cafeCourierStartTime: '09:00',
  cafeCourierEndTime: '21:00',
  cafeCourierFee: 8000,
  isGoSendEnabled: true,
  gosendStartTime: '09:00',
  gosendEndTime: '21:00',
  gosendMaxDistanceKm: 10,
  gosendFee: 14000,
  gosendPeakEnabled: false,
  gosendPeakStartTime: '11:30',
  gosendPeakEndTime: '13:30',
  gosendPeakFee: 18000,
  isPickupEnabled: true,
  pickupPrepMinutes: 15,
};

export const DEV_CHECKOUT_UPSELLS: CheckoutUpsellProduct[] = [
  {
    id: 'dev-upsell-croissant',
    slug: 'butter-croissant-renyah',
    name: 'Butter Croissant Renyah',
    price: 20000,
    tag: 'Pastry Hangat',
    image: '',
    hasOptions: false,
    category: 'pastry',
    isPreorder: false,
  },
  {
    id: 'dev-upsell-banana',
    slug: 'banana-bread-walnut',
    name: 'Banana Bread Walnut',
    price: 18000,
    tag: 'Teman Ngopi',
    image: '',
    hasOptions: false,
    category: 'pastry',
    isPreorder: false,
  },
  {
    id: 'dev-upsell-americano',
    slug: 'iced-americano-soreang',
    name: 'Iced Americano',
    price: 22000,
    tag: 'Best Seller',
    image: '',
    hasOptions: false,
    category: 'drink',
    isPreorder: false,
  },
];

export const DEV_CHECKOUT_SLOTS: ServerDeliverySlotDay[] = [
  {
    dateKey: '2026-11-30',
    label: 'Hari Ini',
    formattedDate: '30 Nov',
    isToday: true,
    isClosed: false,
    closedReason: null,
    slots: [
      {
        id: 'slot-today-10',
        date: '2026-11-30',
        startTime: '10:00',
        endTime: '11:00',
        timeWindowLabel: '10:00 - 11:00 WIB',
        isAvailable: false,
        unavailableReason: 'Slot jam ini sudah lewat.',
      },
      {
        id: 'slot-today-14',
        date: '2026-11-30',
        startTime: '14:00',
        endTime: '15:00',
        timeWindowLabel: '14:00 - 15:00 WIB',
        isAvailable: true,
        unavailableReason: null,
      },
      {
        id: 'slot-today-16',
        date: '2026-11-30',
        startTime: '16:00',
        endTime: '17:00',
        timeWindowLabel: '16:00 - 17:00 WIB',
        isAvailable: true,
        unavailableReason: null,
      },
    ],
  },
  {
    dateKey: '2026-12-01',
    label: 'Besok',
    formattedDate: '1 Des',
    isToday: false,
    isClosed: false,
    closedReason: null,
    slots: [
      {
        id: 'slot-tmr-10',
        date: '2026-12-01',
        startTime: '10:00',
        endTime: '11:00',
        timeWindowLabel: '10:00 - 11:00 WIB',
        isAvailable: true,
        unavailableReason: null,
      },
      {
        id: 'slot-tmr-13',
        date: '2026-12-01',
        startTime: '13:00',
        endTime: '14:00',
        timeWindowLabel: '13:00 - 14:00 WIB',
        isAvailable: true,
        unavailableReason: null,
      },
    ],
  },
  {
    dateKey: '2026-12-02',
    label: 'Lusa',
    formattedDate: '2 Des',
    isToday: false,
    isClosed: true,
    closedReason: 'Kafe libur operasional rutin setiap Rabu.',
    slots: [],
  },
];

const DEV_VOUCHERS: V2PromoRule[] = [
  {
    id: 'dev-v-sangray15',
    code: 'SANGRAY15',
    title: 'Spesial Ngopi Soreang untuk semua menu',
    description: 'Potongan langsung Rp 15.000 untuk minimal belanja Rp 50.000.',
    promoType: 'voucher',
    discountType: 'fixed',
    discountValue: 15000,
    maxDiscountAmount: 15000,
    minSubtotal: 50000,
    isStackable: true,
    targetPaymentMethod: null,
    targetDeliveryType: null,
    countdownSeconds: 0,
    isActive: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'dev-v-ngopisore',
    code: 'NGOPISORE',
    title: 'Berlaku untuk semua menu minuman & pastry',
    description: 'Potongan 15% untuk semua menu tanpa minimal belanja tinggi.',
    promoType: 'voucher',
    discountType: 'percentage',
    discountValue: 15,
    maxDiscountAmount: 12000,
    minSubtotal: 30000,
    isStackable: true,
    targetPaymentMethod: null,
    targetDeliveryType: null,
    countdownSeconds: 0,
    isActive: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'dev-v-ngopihemat',
    code: 'NGOPIHEMAT',
    title: 'Promo spesial pesanan pilihan (tidak digabung)',
    description: 'Potongan Rp 18.000 untuk minimal belanja Rp 60.000, tidak digabung promo lain.',
    promoType: 'voucher',
    discountType: 'fixed',
    discountValue: 18000,
    maxDiscountAmount: 18000,
    minSubtotal: 60000,
    isStackable: false,
    targetPaymentMethod: null,
    targetDeliveryType: null,
    countdownSeconds: 0,
    isActive: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'dev-v-ramean25',
    code: 'RAMEAN25',
    title: 'Traktiran ngopi bareng teman & keluarga',
    description: 'Potongan Rp 25.000 untuk minimal belanja Rp 150.000.',
    promoType: 'voucher',
    discountType: 'fixed',
    discountValue: 25000,
    maxDiscountAmount: 25000,
    minSubtotal: 150000,
    isStackable: true,
    targetPaymentMethod: null,
    targetDeliveryType: null,
    countdownSeconds: 0,
    isActive: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
];

const DEV_AUTO_PROMOS: V2PromoRule[] = [
  {
    id: 'dev-auto-ongkir5',
    code: 'ONGKIR5',
    title: 'Khusus pengantaran Kurir Kafe Sangray',
    description: 'Potongan ongkir otomatis untuk pengantaran Kurir Kafe.',
    promoType: 'delivery',
    discountType: 'fixed',
    discountValue: 5000,
    maxDiscountAmount: 5000,
    minSubtotal: 50000,
    isStackable: true,
    targetPaymentMethod: null,
    targetDeliveryType: 'cafe_courier',
    countdownSeconds: 0,
    isActive: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'dev-auto-qris5',
    code: 'QRIS5',
    title: 'Khusus transaksi memakai QRIS Sangray',
    description: 'Potongan otomatis saat memilih metode pembayaran QRIS Sangray.',
    promoType: 'payment_method',
    discountType: 'fixed',
    discountValue: 5000,
    maxDiscountAmount: 5000,
    minSubtotal: 30000,
    isStackable: true,
    targetPaymentMethod: 'gopay_qris',
    targetDeliveryType: null,
    countdownSeconds: 0,
    isActive: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
];

const DEV_SHIPPING_METHODS: AvailableQuoteShippingMethod[] = [
  {
    id: 'dev-ship-cafe',
    code: 'cafe_courier',
    name: 'Kurir Kafe Sangray',
    description: 'Diantar langsung oleh kurir kafe',
    fulfillmentKind: 'internal_courier',
    pricingMode: 'tiered_zones',
    maxDistanceM: 4000,
    badge: 'hemat',
    available: true,
    outOfRange: false,
    isPeakHour: false,
    deliveryFee: 8000n,
    standardDeliveryFee: 8000n,
    matchedTierLabel: 'Jarak ~1.8 km (Zona 1)',
  },
  {
    id: 'dev-ship-gosend',
    code: 'gosend_estimate',
    name: 'Estimasi GoSend Instant',
    description: 'Pengantaran cepat mitra kurir',
    fulfillmentKind: 'external_courier',
    pricingMode: 'flat',
    maxDistanceM: 10000,
    badge: 'instan',
    available: true,
    outOfRange: false,
    isPeakHour: false,
    deliveryFee: 14000n,
    standardDeliveryFee: 14000n,
    matchedTierLabel: 'Estimasi ~15-20 mnt',
  },
];

const DEV_PAYMENT_METHODS_DELIVERY: PaymentMethodItem[] = [
  {
    id: 'dev-pay-qris',
    code: 'gopay_qris',
    name: 'QRIS Sangray',
    type: 'online',
    provider: 'QRIS',
    archetype: 'qr_image',
    description: 'Scan QR dari GoPay, OVO, DANA, atau Mobile Banking',
    config: {},
    allowedOrderTypes: ['delivery', 'pickup'],
    allowedShippingCodes: null,
    minOrderAmount: null,
    maxOrderAmount: null,
    requiresProof: true,
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'dev-pay-bca',
    code: 'bank_transfer',
    name: 'Transfer Bank BCA',
    type: 'online',
    provider: 'BCA',
    archetype: 'account_transfer',
    description: 'Transfer ke rekening resmi Sangray Soreang',
    config: {},
    allowedOrderTypes: ['delivery', 'pickup'],
    allowedShippingCodes: null,
    minOrderAmount: null,
    maxOrderAmount: null,
    requiresProof: true,
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'dev-pay-cod',
    code: 'cash',
    name: 'Tunai ke Kurir (COD)',
    type: 'cash',
    provider: null,
    archetype: 'pay_on_fulfillment',
    description: 'Bayar tunai langsung saat kurir tiba',
    config: {},
    allowedOrderTypes: ['delivery'],
    allowedShippingCodes: ['cafe_courier'],
    minOrderAmount: null,
    maxOrderAmount: '250000',
    requiresProof: false,
    sortOrder: 3,
    isActive: true,
  },
];

const DEV_PAYMENT_METHODS_PICKUP: PaymentMethodItem[] = [
  DEV_PAYMENT_METHODS_DELIVERY[0],
  DEV_PAYMENT_METHODS_DELIVERY[1],
  {
    id: 'dev-pay-cash-pickup',
    code: 'cash_pickup',
    name: 'Bayar Tunai di Kasir',
    type: 'cash',
    provider: null,
    archetype: 'pay_on_fulfillment',
    description: 'Bayar langsung di kasir saat mengambil pesanan',
    config: {},
    allowedOrderTypes: ['pickup'],
    allowedShippingCodes: ['pickup'],
    minOrderAmount: null,
    maxOrderAmount: '300000',
    requiresProof: false,
    sortOrder: 3,
    isActive: true,
  },
];

const BASE_ITEMS_3: CartItem[] = [
  {
    cartItemId: 'dev-ci-1',
    productId: 'dev-prod-aren',
    productSlug: 'kopi-susu-aren-sangray',
    productName: 'Kopi Susu Aren Sangray',
    basePrice: 24000n,
    variantId: 'dev-var-iced-l',
    variantName: 'Iced, Large',
    variantAdjustment: 4000n,
    selectedAddons: [
      { optionId: 'dev-add-1', name: 'Less Sweet (50%)', price: 0n },
      { optionId: 'dev-add-2', name: 'Oatmilk', price: 5000n },
    ],
    unitPrice: 33000n,
    quantity: 2,
    note: 'Es sedang, gula normal',
  },
  {
    cartItemId: 'dev-ci-2',
    productId: 'dev-prod-matcha',
    productSlug: 'artisan-matcha-uji-latte',
    productName: 'Artisan Matcha Uji Latte',
    basePrice: 35000n,
    variantId: 'dev-var-iced',
    variantName: 'Iced',
    variantAdjustment: 0n,
    selectedAddons: [],
    unitPrice: 35000n,
    quantity: 1,
  },
  {
    cartItemId: 'dev-ci-3',
    productId: 'dev-prod-croissant',
    productSlug: 'butter-croissant-renyah',
    productName: 'Butter Croissant Renyah',
    basePrice: 20000n,
    variantId: 'dev-var-reg',
    variantName: 'Regular',
    variantAdjustment: 0n,
    selectedAddons: [],
    unitPrice: 20000n,
    quantity: 1,
    note: 'Hangatkan sebelum dikirim',
  },
];

export const DEV_CHECKOUT_PRESETS: DevCheckoutPreset[] = [
  {
    id: 'delivery-ready',
    title: 'Checkout Pesan Antar Lengkap',
    subtitle: '3 menu + modifier, pin terpasang, voucher aktif & diskon QRIS (Opsi 1A + 2A).',
    badge: 'Pesan Antar',
    badgeTone: 'green',
    orderType: 'delivery',
    selectedDeliveryType: 'cafe_courier',
    timingMode: 'asap',
    selectedDateKey: '2026-11-30',
    selectedSlotId: 'slot-today-14',
    isStoreOpenNow: true,
    allowAsap: true,
    allowScheduled: true,
    asapUnavailableReason: null,
    openTimeSummaryLabel: 'setiap hari 09:00 - 21:00 WIB',
    minutesUntilOpenToday: null,
    openStoreStatusSheet: false,
    storeStatusSheetMode: 'closed_initial',
    hasBasicInfo: true,
    guestName: 'Kang Jessy',
    guestPhone: '+6281234567890',
    guestAddress: 'Jl. Gading Tutuka 1 No. 12, Cingcin, Soreang',
    guestAddressNote: 'Rumah pagar hijau depan masjid',
    hasDeliveryPin: true,
    distanceKmLabel: '1.8',
    orderNote: 'Tolong pisahkan es batu & sertakan 3 sedotan',
    items: BASE_ITEMS_3,
    availableShippingMethods: DEV_SHIPPING_METHODS,
    estimatedDurationMinutes: 25,
    queueInfo: null,
    paymentMethods: DEV_PAYMENT_METHODS_DELIVERY,
    paymentMethodCode: 'gopay_qris',
    appliedVoucherCode: 'SANGRAY15',
    codCashPreset: 'exact',
    codCustomAmount: '',
    activeVouchers: DEV_VOUCHERS,
    autoPromos: DEV_AUTO_PROMOS,
    paymentMethodPromoDiscount: 5000n,
    deliveryPromoDiscount: 5000n,
    paymentPromoBadges: { gopay_qris: 'Hemat Rp 5.000' },
    deliveryPromoBadges: { cafe_courier: 'Hemat Rp 5.000' },
  },
  {
    id: 'delivery-incomplete',
    title: 'Checkout Data & Pin Belum Diisi',
    subtitle: 'State peringatan amber penerima & pin lokasi peta wajib ditandai.',
    badge: 'Perlu Lengkapi',
    badgeTone: 'amber',
    orderType: 'delivery',
    selectedDeliveryType: '',
    timingMode: 'asap',
    selectedDateKey: '2026-11-30',
    selectedSlotId: 'slot-today-14',
    isStoreOpenNow: true,
    allowAsap: true,
    allowScheduled: true,
    asapUnavailableReason: null,
    openTimeSummaryLabel: 'setiap hari 09:00 - 21:00 WIB',
    minutesUntilOpenToday: null,
    openStoreStatusSheet: false,
    storeStatusSheetMode: 'closed_initial',
    hasBasicInfo: false,
    guestName: '',
    guestPhone: '',
    guestAddress: '',
    guestAddressNote: '',
    hasDeliveryPin: false,
    distanceKmLabel: null,
    orderNote: '',
    items: BASE_ITEMS_3.slice(0, 2),
    availableShippingMethods: DEV_SHIPPING_METHODS.map((m) => ({
      ...m,
      available: false,
      reason: 'Tandai pin lokasi di atas untuk menghitung jarak & ongkir.',
    })),
    estimatedDurationMinutes: 0,
    queueInfo: null,
    paymentMethods: DEV_PAYMENT_METHODS_DELIVERY,
    paymentMethodCode: 'gopay_qris',
    appliedVoucherCode: null,
    codCashPreset: 'exact',
    codCustomAmount: '',
    activeVouchers: DEV_VOUCHERS,
    paymentMethodPromoDiscount: 0n,
    deliveryPromoDiscount: 0n,
    paymentPromoBadges: {},
    deliveryPromoBadges: {},
  },
  {
    id: 'pickup-cash',
    title: 'Checkout Ambil Sendiri + Tunai Kasir',
    subtitle: 'Mode pickup outlet Soreang dengan pecahan uang tunai & kembalian.',
    badge: 'Ambil Sendiri',
    badgeTone: 'blue',
    orderType: 'pickup',
    selectedDeliveryType: '',
    timingMode: 'asap',
    selectedDateKey: '2026-11-30',
    selectedSlotId: 'slot-today-14',
    isStoreOpenNow: true,
    allowAsap: true,
    allowScheduled: true,
    asapUnavailableReason: null,
    openTimeSummaryLabel: 'setiap hari 09:00 - 21:00 WIB',
    minutesUntilOpenToday: null,
    openStoreStatusSheet: false,
    storeStatusSheetMode: 'closed_initial',
    hasBasicInfo: true,
    guestName: 'Rian Ramadhan',
    guestPhone: '+6285712345678',
    guestAddress: '',
    guestAddressNote: '',
    hasDeliveryPin: false,
    distanceKmLabel: null,
    orderNote: 'Gelas dipisah kantong kertas ya',
    items: BASE_ITEMS_3.slice(0, 2),
    availableShippingMethods: [],
    estimatedDurationMinutes: 15,
    queueInfo: null,
    paymentMethods: DEV_PAYMENT_METHODS_PICKUP,
    paymentMethodCode: 'cash_pickup',
    appliedVoucherCode: null,
    codCashPreset: '100000',
    codCustomAmount: '',
    activeVouchers: DEV_VOUCHERS,
    paymentMethodPromoDiscount: 0n,
    deliveryPromoDiscount: 0n,
    paymentPromoBadges: {},
    deliveryPromoBadges: {},
  },
  {
    id: 'scheduled-nudge',
    title: 'Checkout Terjadwal + Promo Nudge + Popover Disabled',
    subtitle: 'Jadwal besok, promo nudge, & uji popover kurir/hari libur/metode bayar nonaktif.',
    badge: 'Terjadwal',
    badgeTone: 'blue',
    orderType: 'delivery',
    selectedDeliveryType: 'cafe_courier',
    timingMode: 'scheduled',
    selectedDateKey: '2026-12-01',
    selectedSlotId: 'slot-tmr-10',
    isStoreOpenNow: true,
    allowAsap: true,
    allowScheduled: true,
    asapUnavailableReason: null,
    openTimeSummaryLabel: 'setiap hari 09:00 - 21:00 WIB',
    minutesUntilOpenToday: null,
    openStoreStatusSheet: false,
    storeStatusSheetMode: 'closed_initial',
    hasBasicInfo: true,
    guestName: 'Siti Aisyah',
    guestPhone: '+6281398765432',
    guestAddress: 'Komp. Bumi Parahyangan Blok C4, Soreang',
    guestAddressNote: 'Titip di pos satpam',
    hasDeliveryPin: true,
    distanceKmLabel: '2.4',
    orderNote: '',
    items: [
      {
        cartItemId: 'dev-ci-nudge',
        productId: 'dev-prod-aren',
        productSlug: 'kopi-susu-aren-sangray',
        productName: 'Kopi Susu Aren Sangray',
        basePrice: 24000n,
        variantId: 'dev-var-iced',
        variantName: 'Iced',
        variantAdjustment: 0n,
        selectedAddons: [],
        unitPrice: 24000n,
        quantity: 1,
      },
    ],
    availableShippingMethods: [
      DEV_SHIPPING_METHODS[0],
      {
        ...DEV_SHIPPING_METHODS[1],
        available: false,
        reason:
          'GoSend Instant sementara tidak tersedia di jam ini. Pilih Kurir Kafe.',
      },
    ],
    estimatedDurationMinutes: 35,
    queueInfo: {
      activeCourierDeliveries: 2,
      onRoadCount: 2,
      inCafeBatchCount: 0,
      queueBufferMinutes: 12,
      note: 'Kurir sedang mengantar 2 pesanan. Estimasi tambah ±12 menit.',
    },
    paymentMethods: DEV_PAYMENT_METHODS_DELIVERY.map((m) =>
      m.code === 'bank_transfer' ? { ...m, minOrderAmount: '50000' } : m,
    ),
    paymentMethodCode: 'gopay_qris',
    appliedVoucherCode: null,
    codCashPreset: 'exact',
    codCustomAmount: '',
    activeVouchers: DEV_VOUCHERS,
    paymentMethodPromoDiscount: 0n,
    deliveryPromoDiscount: 0n,
    paymentPromoBadges: {},
    deliveryPromoBadges: {},
  },
  {
    id: 'store-closed',
    title: 'Checkout Saat Kafe Tutup',
    subtitle: 'Bottom sheet status jam operasional & tombol utama mengarah ke pilih jadwal.',
    badge: 'Kafe Tutup',
    badgeTone: 'red',
    orderType: 'delivery',
    selectedDeliveryType: 'cafe_courier',
    timingMode: 'asap',
    selectedDateKey: '2026-12-01',
    selectedSlotId: 'slot-tmr-10',
    isStoreOpenNow: false,
    allowAsap: false,
    allowScheduled: true,
    asapUnavailableReason: 'Kafe sedang tutup. Pesanan akan disiapkan pada jam buka berikutnya.',
    openTimeSummaryLabel: 'besok pukul 09:00 WIB',
    minutesUntilOpenToday: null,
    openStoreStatusSheet: true,
    storeStatusSheetMode: 'closed_initial',
    hasBasicInfo: true,
    guestName: 'Kang Jessy',
    guestPhone: '+6281234567890',
    guestAddress: 'Jl. Gading Tutuka 1 No. 12, Cingcin, Soreang',
    guestAddressNote: 'Rumah pagar hijau depan masjid',
    hasDeliveryPin: true,
    distanceKmLabel: '1.8',
    orderNote: '',
    items: BASE_ITEMS_3.slice(0, 2),
    availableShippingMethods: DEV_SHIPPING_METHODS,
    estimatedDurationMinutes: 25,
    queueInfo: null,
    paymentMethods: DEV_PAYMENT_METHODS_DELIVERY,
    paymentMethodCode: 'gopay_qris',
    appliedVoucherCode: null,
    codCashPreset: 'exact',
    codCustomAmount: '',
    activeVouchers: DEV_VOUCHERS,
    paymentMethodPromoDiscount: 0n,
    deliveryPromoDiscount: 0n,
    paymentPromoBadges: {},
    deliveryPromoBadges: {},
  },
];

export function getDevCheckoutPreset(id: string): DevCheckoutPreset | null {
  const key = id.trim().toLowerCase();
  if (!key) return null;
  return DEV_CHECKOUT_PRESETS.find((p) => p.id === key) ?? null;
}

export function createDevCheckoutMutableState(preset: DevCheckoutPreset): DevCheckoutMutableState {
  return {
    preset,
    orderType: preset.orderType,
    selectedDeliveryType: preset.selectedDeliveryType,
    timingMode: preset.timingMode,
    selectedDateKey: preset.selectedDateKey,
    selectedSlotId: preset.selectedSlotId,
    hasBasicInfo: preset.hasBasicInfo,
    guestName: preset.guestName,
    guestPhone: preset.guestPhone,
    guestAddress: preset.guestAddress,
    guestAddressNote: preset.guestAddressNote,
    hasDeliveryPin: preset.hasDeliveryPin,
    distanceKmLabel: preset.distanceKmLabel,
    orderNote: preset.orderNote,
    items: preset.items.map((item) => ({
      ...item,
      selectedAddons: item.selectedAddons.map((a) => ({ ...a })),
    })),
    paymentMethodCode: preset.paymentMethodCode,
    appliedVoucherCode: preset.appliedVoucherCode,
    promoError: null,
    codCashPreset: preset.codCashPreset,
    codCustomAmount: preset.codCustomAmount,
  };
}

export function computeDevCheckoutPricing(state: DevCheckoutMutableState) {
  let subtotal = 0n;
  let totalItemsCount = 0;
  for (const item of state.items) {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    subtotal += item.unitPrice * BigInt(qty);
    totalItemsCount += qty;
  }

  const shippingMethod = state.preset.availableShippingMethods.find(
    (m) => m.code === state.selectedDeliveryType && m.available,
  );
  const deliveryFee =
    state.orderType === 'delivery' && shippingMethod ? shippingMethod.deliveryFee : 0n;

  const promoPool = [...state.preset.activeVouchers, ...(state.preset.autoPromos ?? [])];
  const evalRes = evaluateCheckoutPromos({
    subtotal: Number(subtotal),
    deliveryFee: Number(deliveryFee),
    orderType: state.orderType,
    deliveryType: state.selectedDeliveryType,
    paymentMethodCode: state.paymentMethodCode,
    voucherCode: state.appliedVoucherCode,
    exitIntentClaimed: false,
    promos: promoPool,
  });

  const appliedVoucher = evalRes.appliedVoucher;
  const voucherError = evalRes.voucherError;
  const voucherDiscount = BigInt(evalRes.voucherDiscount);
  const paymentMethodDiscount = BigInt(evalRes.paymentMethodDiscount);
  const deliveryDiscount = BigInt(evalRes.deliveryDiscount);
  const appliedPromoIds = evalRes.appliedPromos.map((p) => p.id);

  const totalDiscount = voucherDiscount + paymentMethodDiscount + deliveryDiscount;
  const originalTotal = subtotal + deliveryFee;
  const grandTotal = originalTotal > totalDiscount ? originalTotal - totalDiscount : 0n;

  let codCashAmount: number | null = null;
  let codValidationError: string | null = null;
  const isCashSelected =
    state.paymentMethodCode === 'cash' || state.paymentMethodCode === 'cash_pickup';
  if (isCashSelected) {
    if (state.codCashPreset === 'exact') {
      codCashAmount = Number(grandTotal);
    } else if (state.codCashPreset === '50000') {
      codCashAmount = 50000;
    } else if (state.codCashPreset === '100000') {
      codCashAmount = 100000;
    } else {
      const parsed = Number(String(state.codCustomAmount || '').replace(/\D/g, ''));
      codCashAmount = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    }
    if (codCashAmount !== null && codCashAmount < Number(grandTotal)) {
      codValidationError = `Nominal uang tunai minimal ${Number(grandTotal).toLocaleString('id-ID')}.`;
    }
  }

  return {
    subtotal,
    totalItemsCount,
    deliveryFee,
    voucherDiscount,
    paymentMethodDiscount,
    deliveryDiscount,
    totalDiscount,
    originalTotal,
    grandTotal,
    appliedVoucher,
    voucherError,
    appliedPromoIds,
    codCashAmount,
    codValidationError,
  };
}
