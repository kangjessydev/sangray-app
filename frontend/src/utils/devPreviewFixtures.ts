import type { V2OrderRecord } from '@/composables/useOrdersHistory';
import type { V2OrderReview } from '@/utils/orderReviewStorage';

export interface DevPaymentInstructionsFixture {
  archetype: 'qr_image' | 'account_transfer';
  methodName: string;
  methodDescription?: string | null;
  instruction: string;
  bankName?: string;
  accountNumber?: string;
  accountHolder?: string;
  merchantName?: string;
  qrisMerchantName?: string;
  qrisImageUrl?: string | null;
}

export interface DevPaymentPreset {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  methodGroup: 'qris' | 'transfer' | 'expired';
  order: {
    orderNumber: string;
    accessToken: string;
    paymentMethodCode: string;
    paymentMethodCodeSnapshot: string;
    paymentMethodSnapshot: {
      code: string;
      name: string;
      archetype: 'qr_image' | 'account_transfer';
      requiresProof: boolean;
    };
    totalAmount: number;
    subtotal: number;
    deliveryFee: number;
    customerName: string;
    customerPhone: string;
    orderType: 'delivery' | 'pickup';
    deliveryAddress?: string;
    createdAt: string;
    paymentExpiresAt?: string | null;
    status: string;
    paymentStatus: string;
    paymentProofUrl?: string | null;
    paymentSubmittedAt?: string | null;
    cancellationReason?: string;
    cancelledAt?: string;
    items: Array<Record<string, unknown>>;
  };
  instructions: DevPaymentInstructionsFixture;
  hasSubmittedPayment: boolean;
  proofPreviewUrl: string | null;
  proofFileName: string;
  remainingSeconds: number;
}

export interface DevTrackingPreset {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeTone: 'amber' | 'green' | 'blue' | 'red' | 'gray';
  order: Record<string, unknown>;
}

const DEMO_QR_SVG = encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="180" height="180">
  <rect width="180" height="180" fill="#ffffff"/>
  <rect x="12" y="12" width="44" height="44" rx="6" fill="none" stroke="#0F3822" stroke-width="8"/>
  <rect x="24" y="24" width="20" height="20" rx="2" fill="#0F3822"/>
  <rect x="124" y="12" width="44" height="44" rx="6" fill="none" stroke="#0F3822" stroke-width="8"/>
  <rect x="136" y="24" width="20" height="20" rx="2" fill="#0F3822"/>
  <rect x="12" y="124" width="44" height="44" rx="6" fill="none" stroke="#0F3822" stroke-width="8"/>
  <rect x="24" y="136" width="20" height="20" rx="2" fill="#0F3822"/>
  <rect x="72" y="16" width="12" height="12" fill="#0F3822"/>
  <rect x="96" y="16" width="12" height="12" fill="#0F3822"/>
  <rect x="84" y="34" width="12" height="12" fill="#0F3822"/>
  <rect x="72" y="52" width="12" height="12" fill="#0F3822"/>
  <rect x="96" y="52" width="12" height="12" fill="#0F3822"/>
  <rect x="16" y="72" width="12" height="12" fill="#0F3822"/>
  <rect x="40" y="72" width="12" height="12" fill="#0F3822"/>
  <rect x="16" y="96" width="24" height="12" fill="#0F3822"/>
  <rect x="52" y="84" width="12" height="24" fill="#0F3822"/>
  <rect x="74" y="74" width="32" height="32" rx="6" fill="#0F3822"/>
  <text x="90" y="94" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="bold" fill="#ffffff">QR</text>
  <rect x="120" y="72" width="12" height="24" fill="#0F3822"/>
  <rect x="144" y="72" width="24" height="12" fill="#0F3822"/>
  <rect x="132" y="96" width="36" height="12" fill="#0F3822"/>
  <rect x="72" y="120" width="12" height="24" fill="#0F3822"/>
  <rect x="96" y="120" width="24" height="12" fill="#0F3822"/>
  <rect x="84" y="144" width="12" height="24" fill="#0F3822"/>
  <rect x="120" y="124" width="24" height="24" fill="#0F3822"/>
  <rect x="152" y="124" width="16" height="16" fill="#0F3822"/>
  <rect x="144" y="148" width="24" height="20" fill="#0F3822"/>
</svg>
`.trim());

const DEMO_PROOF_SVG = encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="320" height="200">
  <rect width="320" height="200" rx="16" fill="#F3F7F4"/>
  <rect x="20" y="20" width="280" height="160" rx="12" fill="#ffffff" stroke="#D5E3D8" stroke-width="2"/>
  <circle cx="160" cy="70" r="22" fill="#E5ECE7"/>
  <path d="M150 70l7 7 14-14" fill="none" stroke="#0F3822" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="160" y="114" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#0F3822">Bukti Pembayaran Demo</text>
  <text x="160" y="136" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#6B7280">Rp 121.000 • Berhasil Dikirim</text>
  <text x="160" y="156" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#9CA3AF">Ref: DEV-PREVIEW-001</text>
</svg>
`.trim());

export const DEMO_QRIS_IMAGE_DATA_URL = `data:image/svg+xml;utf8,${DEMO_QR_SVG}`;
export const DEMO_PROOF_IMAGE_DATA_URL = `data:image/svg+xml;utf8,${DEMO_PROOF_SVG}`;

const NOW_ISO = () => new Date(Date.now() - 3 * 60 * 1000).toISOString();
const SUBMITTED_ISO = () => new Date(Date.now() - 60 * 1000).toISOString();

const DEMO_ITEMS_DELIVERY = [
  {
    id: 'demo-item-1',
    productId: 'prod-kopi-susu-aren',
    productNameSnapshot: 'Kopi Susu Aren Sangray',
    variantNameSnapshot: 'Iced • Large',
    quantity: 2,
    unitPriceSnapshot: 28000,
    subtotal: 56000,
    note: 'Es sedang, gula normal',
    addons: [
      {
        id: 'addon-1',
        addonGroupNameSnapshot: 'Gula',
        addonNameSnapshot: 'Less Sweet (50%)',
        addonPriceSnapshot: 0,
      },
      {
        id: 'addon-2',
        addonGroupNameSnapshot: 'Susu',
        addonNameSnapshot: 'Oatmilk',
        addonPriceSnapshot: 6000,
      },
    ],
  },
  {
    id: 'demo-item-2',
    productId: 'prod-matcha-uji',
    productNameSnapshot: 'Artisan Matcha Uji Latte',
    variantNameSnapshot: 'Iced',
    quantity: 1,
    unitPriceSnapshot: 35000,
    subtotal: 35000,
    addons: [],
  },
  {
    id: 'demo-item-3',
    productId: 'prod-croissant',
    productNameSnapshot: 'Butter Croissant Renyah',
    variantNameSnapshot: 'Regular',
    quantity: 1,
    unitPriceSnapshot: 20000,
    subtotal: 20000,
    note: 'Hangatkan sebelum dikirim',
    addons: [],
  },
];

const DEMO_ITEMS_PICKUP = [
  {
    id: 'demo-pickup-1',
    productId: 'prod-kopi-susu-aren',
    productNameSnapshot: 'Kopi Susu Aren Sangray',
    variantNameSnapshot: 'Iced',
    quantity: 1,
    unitPriceSnapshot: 24000,
    subtotal: 24000,
    addons: [
      {
        id: 'addon-p1',
        addonGroupNameSnapshot: 'Tingkat Es',
        addonNameSnapshot: 'Es Sedikit',
        addonPriceSnapshot: 0,
      },
    ],
  },
  {
    id: 'demo-pickup-2',
    productId: 'prod-croissant',
    productNameSnapshot: 'Butter Croissant Renyah',
    variantNameSnapshot: 'Regular',
    quantity: 1,
    unitPriceSnapshot: 20000,
    subtotal: 20000,
    addons: [],
  },
];

const QRIS_INSTRUCTIONS: DevPaymentInstructionsFixture = {
  archetype: 'qr_image',
  methodName: 'QRIS',
  methodDescription: 'Mendukung GoPay, OVO, Dana, ShopeePay, & Mobile Banking',
  merchantName: 'Sangray Kopi & Culture',
  qrisMerchantName: 'Sangray Kopi & Culture',
  qrisImageUrl: DEMO_QRIS_IMAGE_DATA_URL,
  instruction: 'Scan kode QRIS di atas dengan nominal pas, lalu unggah screenshot bukti bayar.',
};

const TRANSFER_INSTRUCTIONS: DevPaymentInstructionsFixture = {
  archetype: 'account_transfer',
  methodName: 'Transfer Bank BCA',
  methodDescription: 'Transfer sesuai nominal hingga digit terakhir',
  bankName: 'BCA',
  accountNumber: '1234567890',
  accountHolder: 'Sangray Kopi & Culture',
  instruction: 'Transfer sesuai total tagihan hingga 3 digit terakhir lalu unggah bukti transfer.',
};

export const DEV_PAYMENT_PRESETS: DevPaymentPreset[] = [
  {
    id: 'demo-qris',
    title: 'QRIS — Menunggu Pembayaran',
    subtitle: 'Countdown aktif, QR tampil, form upload bukti bayar siap dipakai.',
    badge: 'QRIS • Unpaid',
    methodGroup: 'qris',
    order: {
      orderNumber: 'SG-DEV-QRIS-01',
      accessToken: 'DEV-TOKEN-QRIS-01',
      paymentMethodCode: 'gopay_qris',
      paymentMethodCodeSnapshot: 'gopay_qris',
      paymentMethodSnapshot: {
        code: 'gopay_qris',
        name: 'QRIS',
        archetype: 'qr_image',
        requiresProof: true,
      },
      totalAmount: 121000,
      subtotal: 111000,
      deliveryFee: 10000,
      customerName: 'Kang Jessy',
      customerPhone: '081234567890',
      orderType: 'delivery',
      deliveryAddress: 'Jl. Gading Tutuka 1 No. 12, Cingcin, Soreang',
      createdAt: NOW_ISO(),
      status: 'awaiting_payment',
      paymentStatus: 'pending',
      items: DEMO_ITEMS_DELIVERY,
    },
    instructions: QRIS_INSTRUCTIONS,
    hasSubmittedPayment: false,
    proofPreviewUrl: null,
    proofFileName: '',
    remainingSeconds: 15 * 60,
  },
  {
    id: 'demo-qris-submitted',
    title: 'QRIS — Menunggu Verifikasi Kasir',
    subtitle: 'Bukti sudah dikirim, status menunggu pengecekan kasir + opsi kirim ulang.',
    badge: 'QRIS • Verifying',
    methodGroup: 'qris',
    order: {
      orderNumber: 'SG-DEV-QRIS-02',
      accessToken: 'DEV-TOKEN-QRIS-02',
      paymentMethodCode: 'gopay_qris',
      paymentMethodCodeSnapshot: 'gopay_qris',
      paymentMethodSnapshot: {
        code: 'gopay_qris',
        name: 'QRIS',
        archetype: 'qr_image',
        requiresProof: true,
      },
      totalAmount: 121000,
      subtotal: 111000,
      deliveryFee: 10000,
      customerName: 'Kang Jessy',
      customerPhone: '081234567890',
      orderType: 'delivery',
      deliveryAddress: 'Jl. Gading Tutuka 1 No. 12, Cingcin, Soreang',
      createdAt: NOW_ISO(),
      paymentSubmittedAt: SUBMITTED_ISO(),
      paymentProofUrl: DEMO_PROOF_IMAGE_DATA_URL,
      status: 'awaiting_payment',
      paymentStatus: 'pending',
      items: DEMO_ITEMS_DELIVERY,
    },
    instructions: QRIS_INSTRUCTIONS,
    hasSubmittedPayment: true,
    proofPreviewUrl: DEMO_PROOF_IMAGE_DATA_URL,
    proofFileName: 'bukti-qris-demo.png',
    remainingSeconds: 12 * 60,
  },
  {
    id: 'demo-qris-verified',
    title: 'QRIS — Sudah Terverifikasi (Lunas)',
    subtitle: 'Pembayaran dikonfirmasi kasir, tombol CTA mengarah ke pelacakan.',
    badge: 'QRIS • Paid',
    methodGroup: 'qris',
    order: {
      orderNumber: 'SG-DEV-QRIS-03',
      accessToken: 'DEV-TOKEN-QRIS-03',
      paymentMethodCode: 'gopay_qris',
      paymentMethodCodeSnapshot: 'gopay_qris',
      paymentMethodSnapshot: {
        code: 'gopay_qris',
        name: 'QRIS',
        archetype: 'qr_image',
        requiresProof: true,
      },
      totalAmount: 121000,
      subtotal: 111000,
      deliveryFee: 10000,
      customerName: 'Kang Jessy',
      customerPhone: '081234567890',
      orderType: 'delivery',
      deliveryAddress: 'Jl. Gading Tutuka 1 No. 12, Cingcin, Soreang',
      createdAt: NOW_ISO(),
      paymentSubmittedAt: SUBMITTED_ISO(),
      paymentProofUrl: DEMO_PROOF_IMAGE_DATA_URL,
      status: 'confirmed',
      paymentStatus: 'paid',
      items: DEMO_ITEMS_DELIVERY,
    },
    instructions: QRIS_INSTRUCTIONS,
    hasSubmittedPayment: true,
    proofPreviewUrl: DEMO_PROOF_IMAGE_DATA_URL,
    proofFileName: 'bukti-qris-demo.png',
    remainingSeconds: 0,
  },
  {
    id: 'demo-transfer',
    title: 'Transfer Bank — Menunggu Transfer',
    subtitle: 'Nomor rekening BCA, tombol salin rekening & nominal, form upload bukti.',
    badge: 'Transfer • Unpaid',
    methodGroup: 'transfer',
    order: {
      orderNumber: 'SG-DEV-TRF-01',
      accessToken: 'DEV-TOKEN-TRF-01',
      paymentMethodCode: 'bank_transfer',
      paymentMethodCodeSnapshot: 'bank_transfer',
      paymentMethodSnapshot: {
        code: 'bank_transfer',
        name: 'Transfer Bank BCA',
        archetype: 'account_transfer',
        requiresProof: true,
      },
      totalAmount: 145000,
      subtotal: 135000,
      deliveryFee: 10000,
      customerName: 'Siti Nurhaliza',
      customerPhone: '081298765432',
      orderType: 'delivery',
      deliveryAddress: 'Komp. Soreang Residence Blok B4, Soreang',
      createdAt: NOW_ISO(),
      status: 'awaiting_payment',
      paymentStatus: 'pending',
      items: DEMO_ITEMS_DELIVERY,
    },
    instructions: TRANSFER_INSTRUCTIONS,
    hasSubmittedPayment: false,
    proofPreviewUrl: null,
    proofFileName: '',
    remainingSeconds: 30 * 60,
  },
  {
    id: 'demo-transfer-submitted',
    title: 'Transfer Bank — Sudah Upload Bukti',
    subtitle: 'Status menunggu verifikasi kasir dengan preview bukti & tombol kirim ulang.',
    badge: 'Transfer • Verifying',
    methodGroup: 'transfer',
    order: {
      orderNumber: 'SG-DEV-TRF-02',
      accessToken: 'DEV-TOKEN-TRF-02',
      paymentMethodCode: 'bank_transfer',
      paymentMethodCodeSnapshot: 'bank_transfer',
      paymentMethodSnapshot: {
        code: 'bank_transfer',
        name: 'Transfer Bank BCA',
        archetype: 'account_transfer',
        requiresProof: true,
      },
      totalAmount: 145000,
      subtotal: 135000,
      deliveryFee: 10000,
      customerName: 'Siti Nurhaliza',
      customerPhone: '081298765432',
      orderType: 'delivery',
      deliveryAddress: 'Komp. Soreang Residence Blok B4, Soreang',
      createdAt: NOW_ISO(),
      paymentSubmittedAt: SUBMITTED_ISO(),
      paymentProofUrl: DEMO_PROOF_IMAGE_DATA_URL,
      status: 'awaiting_payment',
      paymentStatus: 'pending',
      items: DEMO_ITEMS_DELIVERY,
    },
    instructions: TRANSFER_INSTRUCTIONS,
    hasSubmittedPayment: true,
    proofPreviewUrl: DEMO_PROOF_IMAGE_DATA_URL,
    proofFileName: 'bukti-transfer-bca.png',
    remainingSeconds: 22 * 60,
  },
  {
    id: 'demo-expired',
    title: 'Pembayaran Kedaluwarsa',
    subtitle: 'Batas waktu habis, card kedaluwarsa dengan tombol pesan ulang & bantuan WA.',
    badge: 'Expired',
    methodGroup: 'expired',
    order: {
      orderNumber: 'SG-DEV-EXP-01',
      accessToken: 'DEV-TOKEN-EXP-01',
      paymentMethodCode: 'gopay_qris',
      paymentMethodCodeSnapshot: 'gopay_qris',
      paymentMethodSnapshot: {
        code: 'gopay_qris',
        name: 'QRIS',
        archetype: 'qr_image',
        requiresProof: true,
      },
      totalAmount: 121000,
      subtotal: 111000,
      deliveryFee: 10000,
      customerName: 'Kang Jessy',
      customerPhone: '081234567890',
      orderType: 'delivery',
      deliveryAddress: 'Jl. Gading Tutuka 1 No. 12, Cingcin, Soreang',
      createdAt: NOW_ISO(),
      status: 'cancelled',
      paymentStatus: 'pending',
      cancellationReason: 'payment_expired',
      cancelledAt: SUBMITTED_ISO(),
      items: DEMO_ITEMS_DELIVERY,
    },
    instructions: QRIS_INSTRUCTIONS,
    hasSubmittedPayment: false,
    proofPreviewUrl: null,
    proofFileName: '',
    remainingSeconds: 0,
  },
];

function buildTrackingBase(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: overrides.orderNumber,
    accessToken: `DEV-TOKEN-${String(overrides.orderNumber)}`,
    customerName: 'Kang Jessy',
    customerPhone: '081234567890',
    orderType: 'delivery',
    deliveryType: 'cafe_courier',
    deliveryTimingType: 'asap',
    deliveryAddress: 'Jl. Gading Tutuka 1 No. 12, Cingcin, Soreang (Patokan: Rumah pagar hijau depan masjid)',
    customerNote: 'Tolong pisahkan es batu & sertakan 3 sedotan',
    prepEstimateMinutes: 15,
    subtotal: 111000,
    deliveryFee: 10000,
    productDiscountTotal: 15000,
    deliveryDiscount: 5000,
    discounts: [
      { id: 'disc-qris', discountType: 'fixed', description: 'Promo Bayar QRIS', discountAmount: 10000 },
      { id: 'disc-voucher', discountType: 'fixed', description: 'Voucher Ngopi Hemat', discountAmount: 5000 },
      { id: 'disc-ongkir', discountType: 'free_delivery', description: 'Subsidi Ongkir', discountAmount: 5000 },
    ],
    totalAmount: 101000,
    paymentMethodCode: 'gopay_qris',
    paymentMethodCodeSnapshot: 'gopay_qris',
    paymentMethodSnapshot: {
      code: 'gopay_qris',
      name: 'QRIS',
      archetype: 'qr_image',
      requiresProof: true,
    },
    paymentStatus: 'paid',
    createdAt: NOW_ISO(),
    updatedAt: SUBMITTED_ISO(),
    items: DEMO_ITEMS_DELIVERY,
    ...overrides,
  };
}

export const DEV_TRACKING_PRESETS: DevTrackingPreset[] = [
  {
    id: 'demo-track-unpaid',
    title: '1. Menunggu Pembayaran (QRIS)',
    subtitle: 'Belum kirim bukti bayar, muncul CTA kembali ke halaman bayar.',
    badge: 'awaiting_payment',
    badgeTone: 'amber',
    order: buildTrackingBase({
      orderNumber: 'SG-20261129-TRK01',
      status: 'awaiting_payment',
      paymentStatus: 'pending',
      paymentExpiresAt: new Date(Date.now() + 12 * 60 * 1000).toISOString(),
      paymentSubmittedAt: null,
      paymentProofUrl: null,
    }),
  },
  {
    id: 'demo-track-verifying',
    title: '2. Menunggu Verifikasi Kasir (Transfer)',
    subtitle: 'Bukti transfer sudah masuk, sedang menunggu konfirmasi kasir.',
    badge: 'verifying',
    badgeTone: 'amber',
    order: buildTrackingBase({
      orderNumber: 'SG-20261129-TRK02',
      status: 'awaiting_payment',
      paymentStatus: 'pending',
      paymentMethodCode: 'bank_transfer',
      paymentMethodCodeSnapshot: 'bank_transfer',
      paymentMethodSnapshot: {
        code: 'bank_transfer',
        name: 'Transfer Bank BCA',
        archetype: 'account_transfer',
        requiresProof: true,
      },
      paymentSubmittedAt: SUBMITTED_ISO(),
      paymentProofUrl: DEMO_PROOF_IMAGE_DATA_URL,
    }),
  },
  {
    id: 'demo-track-confirmed',
    title: '3. Dikonfirmasi — Tunai / COD (Delivery)',
    subtitle: 'Alur COD (pay_on_fulfillment) langsung di tracking, status confirmed.',
    badge: 'confirmed • COD',
    badgeTone: 'green',
    order: buildTrackingBase({
      orderNumber: 'SG-20261129-TRK03',
      status: 'confirmed',
      paymentStatus: 'pending',
      paymentMethodCode: 'cash',
      paymentMethodCodeSnapshot: 'cash',
      paymentMethodSnapshot: {
        code: 'cash',
        name: 'Bayar Tunai ke Kurir (COD)',
        archetype: 'pay_on_fulfillment',
        requiresProof: false,
      },
      customerNote: '[COD: Rp 50.000] Tolong pisahkan es batu',
      subtotal: 44000,
      deliveryFee: 0,
      productDiscountTotal: 0,
      deliveryDiscount: 0,
      discounts: [],
      totalAmount: 44000,
      items: DEMO_ITEMS_PICKUP,
    }),
  },
  {
    id: 'demo-track-preparing',
    title: '4. Sedang Disiapkan di Dapur',
    subtitle: 'Barista & dapur sedang meracik pesanan (preparing).',
    badge: 'preparing',
    badgeTone: 'blue',
    order: buildTrackingBase({
      orderNumber: 'SG-20261129-TRK04',
      status: 'preparing',
      paymentStatus: 'paid',
    }),
  },
  {
    id: 'demo-track-ready-pickup',
    title: '5. Siap Diambil (Ambil Sendiri)',
    subtitle: 'Varian Pickup: pesanan siap diambil langsung di kasir kafe.',
    badge: 'ready • Pickup',
    badgeTone: 'green',
    order: buildTrackingBase({
      orderNumber: 'SG-20261129-TRK05',
      status: 'ready',
      orderType: 'pickup',
      deliveryType: 'pickup',
      deliveryAddress: undefined,
      deliveryFee: 0,
      productDiscountTotal: 0,
      deliveryDiscount: 0,
      discounts: [],
      subtotal: 44000,
      totalAmount: 44000,
      items: DEMO_ITEMS_PICKUP,
    }),
  },
  {
    id: 'demo-track-ready-delivery',
    title: '6. Siap Diantar — Menunggu Kurir',
    subtitle: 'Varian Delivery: pesanan sudah selesai dikemas, menunggu kurir berangkat.',
    badge: 'ready • Delivery',
    badgeTone: 'green',
    order: buildTrackingBase({
      orderNumber: 'SG-20261129-TRK06',
      status: 'ready',
      orderType: 'delivery',
      paymentMethodCode: 'bank_transfer',
      paymentMethodCodeSnapshot: 'bank_transfer',
      paymentMethodSnapshot: {
        code: 'bank_transfer',
        name: 'Transfer Bank BCA',
        archetype: 'account_transfer',
        requiresProof: true,
      },
    }),
  },
  {
    id: 'demo-track-delivering',
    title: '7. Sedang Diantar Kurir',
    subtitle: 'Kurir sedang dalam perjalanan menuju alamat pelanggan (delivering).',
    badge: 'delivering',
    badgeTone: 'blue',
    order: buildTrackingBase({
      orderNumber: 'SG-20261129-TRK07',
      status: 'delivering',
      courierName: 'Raka Pratama',
      courierPhone: '081322223333',
    }),
  },
  {
    id: 'demo-track-completed',
    title: '8. Selesai + Kartu Ulasan',
    subtitle: 'Pesanan selesai diterima, tampil kartu ulasan & tombol struk/invoice.',
    badge: 'completed',
    badgeTone: 'green',
    order: buildTrackingBase({
      orderNumber: 'SG-20261129-TRK08',
      status: 'completed',
      completionNotes: 'Diterima langsung oleh pemesan di teras depan.',
    }),
  },
  {
    id: 'demo-track-cancelled',
    title: '9. Dibatalkan oleh Kafe',
    subtitle: 'Menampilkan alasan pembatalan & tombol pesan lagi.',
    badge: 'cancelled',
    badgeTone: 'red',
    order: buildTrackingBase({
      orderNumber: 'SG-20261129-TRK09',
      status: 'cancelled',
      paymentStatus: 'refunded',
      paymentMethodCode: 'bank_transfer',
      paymentMethodCodeSnapshot: 'bank_transfer',
      paymentMethodSnapshot: {
        code: 'bank_transfer',
        name: 'Transfer Bank BCA',
        archetype: 'account_transfer',
        requiresProof: true,
      },
      productDiscountTotal: 5000,
      deliveryDiscount: 5000,
      discounts: [
        { id: 'disc-voucher', discountType: 'fixed', description: 'Voucher Ngopi Hemat', discountAmount: 5000 },
        { id: 'disc-ongkir', discountType: 'free_delivery', description: 'Subsidi Ongkir', discountAmount: 5000 },
      ],
      totalAmount: 111000,
      cancellationReason: 'Mohon maaf, stok susu oat sedang kosong dan tidak bisa diganti.',
      cancelledAt: SUBMITTED_ISO(),
    }),
  },
  {
    id: 'demo-track-expired',
    title: '10. Pembayaran Kedaluwarsa',
    subtitle: 'Dibatalkan otomatis karena melewati batas waktu bayar.',
    badge: 'payment_expired',
    badgeTone: 'gray',
    order: buildTrackingBase({
      orderNumber: 'SG-20261129-TRK10',
      status: 'cancelled',
      paymentStatus: 'pending',
      productDiscountTotal: 5000,
      deliveryDiscount: 0,
      discounts: [
        { id: 'disc-voucher', discountType: 'fixed', description: 'Voucher Ngopi Hemat', discountAmount: 5000 },
      ],
      totalAmount: 116000,
      cancellationReason: 'payment_expired',
      cancelledAt: SUBMITTED_ISO(),
    }),
  },
];

export type DevOrdersPreviewMode = 'populated' | 'scheduled' | 'history' | 'empty';

export interface DevInvoicePreset {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeTone: 'amber' | 'green' | 'blue' | 'red' | 'gray';
  order: Record<string, unknown>;
}

export interface DevOrdersPreset {
  id: DevOrdersPreviewMode;
  title: string;
  subtitle: string;
  badge: string;
  badgeTone: 'amber' | 'green' | 'blue' | 'red' | 'gray';
}

function getTodayWibDateStr(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return parts;
}

const SCHEDULED_SLOT_START_ISO = () => `${getTodayWibDateStr()}T14:00:00+07:00`;
const SCHEDULED_SLOT_END_ISO = () => `${getTodayWibDateStr()}T14:30:00+07:00`;
const HOURS_AGO_ISO = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

function findTrackingOrderById(id: string): Record<string, unknown> {
  return (
    DEV_TRACKING_PRESETS.find((preset) => preset.id === id)?.order ??
    buildTrackingBase({ orderNumber: id.toUpperCase() })
  );
}

const DEV_ORDERS_EXTRA_LIST: Array<Record<string, unknown>> = [
  buildTrackingBase({
    orderNumber: 'SG-20261129-SCH01',
    status: 'preparing',
    paymentStatus: 'paid',
    deliveryTimingType: 'scheduled',
    deliverySlotStart: SCHEDULED_SLOT_START_ISO(),
    deliverySlotEnd: SCHEDULED_SLOT_END_ISO(),
    delivery: {
      deliveryType: 'cafe_courier',
      deliveryTimingType: 'scheduled',
      deliverySlotStart: SCHEDULED_SLOT_START_ISO(),
      deliverySlotEnd: SCHEDULED_SLOT_END_ISO(),
    },
    createdAt: HOURS_AGO_ISO(1),
  }),
  buildTrackingBase({
    orderNumber: 'SG-20261129-HIS02',
    status: 'completed',
    orderType: 'pickup',
    deliveryType: 'pickup',
    deliveryAddress: undefined,
    deliveryFee: 0,
    productDiscountTotal: 0,
    deliveryDiscount: 0,
    discounts: [],
    subtotal: 44000,
    totalAmount: 44000,
    items: DEMO_ITEMS_PICKUP,
    createdAt: HOURS_AGO_ISO(26),
    completionNotes: 'Diambil di kasir Soreang.',
  }),
];

const DEV_ORDERS_EXTRA_MAP = new Map<string, Record<string, unknown>>(
  DEV_ORDERS_EXTRA_LIST.map((order) => [String(order.orderNumber || '').toLowerCase(), order]),
);

export const DEV_INVOICE_PRESETS: DevInvoicePreset[] = [
  {
    id: 'demo-inv-paid',
    title: '1. Lunas QRIS + Diskon',
    subtitle: 'Struk pembayaran berhasil, rincian diskon, catatan, dan barcode struk.',
    badge: 'Lunas • QRIS',
    badgeTone: 'green',
    order: {
      ...findTrackingOrderById('demo-track-completed'),
      status: 'completed',
      paymentStatus: 'paid',
    },
  },
  {
    id: 'demo-inv-pickup',
    title: '2. Ambil Sendiri (Pickup) • Bayar Tunai di Kasir',
    subtitle: 'Varian ambil di outlet dengan pembayaran tunai saat pengambilan.',
    badge: 'Pickup • Tunai',
    badgeTone: 'amber',
    order: {
      ...findTrackingOrderById('demo-track-ready-pickup'),
      orderNumber: 'SG-20261129-INV02',
      id: 'SG-20261129-INV02',
      accessToken: 'DEV-TOKEN-SG-20261129-INV02',
      orderType: 'pickup',
      deliveryType: 'pickup',
      paymentMethodCode: 'cash',
      paymentMethodCodeSnapshot: 'cash',
      paymentMethodSnapshot: {
        code: 'cash',
        name: 'Bayar Tunai di Kasir',
        archetype: 'pay_on_fulfillment',
        requiresProof: false,
      },
      paymentStatus: 'unpaid',
    },
  },
  {
    id: 'demo-inv-cod',
    title: '3. COD / Bayar Tunai ke Kurir',
    subtitle: 'Menampilkan detail nominal bayar COD (Rp 50.000) & estimasi kembalian.',
    badge: 'COD • Unpaid',
    badgeTone: 'blue',
    order: {
      ...findTrackingOrderById('demo-track-confirmed'),
      paymentMethodCode: 'cash',
      paymentMethodCodeSnapshot: 'cash',
      paymentStatus: 'unpaid',
      customerNote: '[COD: Rp 50.000] Tolong pisahkan es batu',
    },
  },
  {
    id: 'demo-inv-verifying',
    title: '4. Menunggu Verifikasi Pembayaran',
    subtitle: 'Struk sementara dengan status menunggu pengecekan bukti transfer oleh kasir.',
    badge: 'Verifying',
    badgeTone: 'amber',
    order: {
      ...findTrackingOrderById('demo-track-verifying'),
      status: 'awaiting_payment',
      paymentStatus: 'pending',
    },
  },
  {
    id: 'demo-inv-cancelled',
    title: '5. Dibatalkan + Dana Dikembalikan (Refund)',
    subtitle: 'Hero status batal & keterangan pembayaran telah direfund.',
    badge: 'Refunded',
    badgeTone: 'red',
    order: {
      ...findTrackingOrderById('demo-track-cancelled'),
      status: 'cancelled',
      paymentStatus: 'refunded',
    },
  },
  {
    id: 'demo-inv-expired',
    title: '6. Pembayaran Kedaluwarsa',
    subtitle: 'Struk dibatalkan otomatis karena batas waktu pembayaran berakhir.',
    badge: 'Expired',
    badgeTone: 'gray',
    order: {
      ...findTrackingOrderById('demo-track-expired'),
      status: 'cancelled',
      cancellationReason: 'payment_expired',
    },
  },
];

export const DEV_ORDERS_PRESETS: DevOrdersPreset[] = [
  {
    id: 'populated',
    title: '1. Terisi Lengkap (Berjalan + Riwayat)',
    subtitle: '5 pesanan aktif (unpaid, verifying, terjadwal, pickup ready, delivering) & 4 riwayat.',
    badge: '5 Aktif • 4 Riwayat',
    badgeTone: 'green',
  },
  {
    id: 'scheduled',
    title: '2. Filter Terjadwal Aktif',
    subtitle: 'Tab Sedang Berjalan dengan filter chip Terjadwal terpilih (slot 14:00–14:30 WIB).',
    badge: 'Filter Terjadwal',
    badgeTone: 'amber',
  },
  {
    id: 'history',
    title: '3. Tab Riwayat Selesai & Batal',
    subtitle: 'Langsung membuka tab Riwayat (sudah diulas ★ 5.0, siap diulas, refund, & kedaluwarsa).',
    badge: 'Tab Riwayat',
    badgeTone: 'blue',
  },
  {
    id: 'empty',
    title: '4. Kosong (Empty State)',
    subtitle: 'Mengabaikan riwayat lokal untuk inspeksi empty state tab Berjalan & Riwayat.',
    badge: 'Empty State',
    badgeTone: 'gray',
  },
];

export function isValidDevOrdersPreviewMode(value: string): value is DevOrdersPreviewMode {
  return value === 'populated' || value === 'scheduled' || value === 'history' || value === 'empty';
}

export function getDevOrdersPreviewOrders(): V2OrderRecord[] {
  const unpaidPreset = DEV_PAYMENT_PRESETS.find((preset) => preset.id === 'demo-qris');
  const unpaidOrder = unpaidPreset
    ? {
        ...unpaidPreset.order,
        id: unpaidPreset.order.orderNumber,
        createdAt: HOURS_AGO_ISO(0.05),
      }
    : null;

  const verifyingOrder = {
    ...findTrackingOrderById('demo-track-verifying'),
    createdAt: HOURS_AGO_ISO(0.2),
  };
  const scheduledOrder = {
    ...DEV_ORDERS_EXTRA_LIST[0],
  };
  const pickupReadyOrder = {
    ...findTrackingOrderById('demo-track-ready-pickup'),
    createdAt: HOURS_AGO_ISO(0.4),
  };
  const deliveringOrder = {
    ...findTrackingOrderById('demo-track-delivering'),
    createdAt: HOURS_AGO_ISO(0.6),
  };

  const completedReviewedOrder = {
    ...findTrackingOrderById('demo-track-completed'),
    createdAt: HOURS_AGO_ISO(5),
  };
  const completedUnreviewedOrder = {
    ...DEV_ORDERS_EXTRA_LIST[1],
  };
  const cancelledOrder = {
    ...findTrackingOrderById('demo-track-cancelled'),
    createdAt: HOURS_AGO_ISO(30),
  };
  const expiredOrder = {
    ...findTrackingOrderById('demo-track-expired'),
    createdAt: HOURS_AGO_ISO(48),
  };

  const list = [
    unpaidOrder,
    verifyingOrder,
    scheduledOrder,
    pickupReadyOrder,
    deliveringOrder,
    completedReviewedOrder,
    completedUnreviewedOrder,
    cancelledOrder,
    expiredOrder,
  ].filter(Boolean);

  return list as unknown as V2OrderRecord[];
}

export function getDevOrdersPreviewReviews(): Record<string, V2OrderReview> {
  return {
    'SG-20261129-TRK08': {
      orderId: 'SG-20261129-TRK08',
      rating: 5,
      tags: ['Rasa Enak', 'Pengiriman Cepat'],
      comment: 'Kopi susu arennya pas banget, datang masih dingin!',
      createdAt: HOURS_AGO_ISO(4),
    },
  };
}

export function getDevPaymentPreset(id: string): DevPaymentPreset | null {
  const key = id.trim().toLowerCase();
  if (!key) return null;
  return (
    DEV_PAYMENT_PRESETS.find(
      (preset) => preset.id === key || preset.order.orderNumber.toLowerCase() === key,
    ) ?? null
  );
}

export function getDevTrackingPreset(id: string): DevTrackingPreset | null {
  const key = id.trim().toLowerCase();
  if (!key) return null;
  const direct = DEV_TRACKING_PRESETS.find(
    (preset) => preset.id === key || String(preset.order.orderNumber || '').toLowerCase() === key,
  );
  if (direct) return direct;

  const extra = DEV_ORDERS_EXTRA_MAP.get(key);
  if (extra) {
    return {
      id: key,
      title: 'Preview Pesanan',
      subtitle: 'Tampilan simulasi detail pelacakan pesanan.',
      badge: String(extra.status || 'preparing'),
      badgeTone: extra.status === 'completed' ? 'green' : 'blue',
      order: extra,
    };
  }

  const fromInvoice = DEV_INVOICE_PRESETS.find(
    (preset) => String(preset.order.orderNumber || '').toLowerCase() === key,
  );
  if (fromInvoice) {
    return {
      id: fromInvoice.id,
      title: fromInvoice.title,
      subtitle: fromInvoice.subtitle,
      badge: fromInvoice.badge,
      badgeTone: fromInvoice.badgeTone,
      order: fromInvoice.order,
    };
  }
  return null;
}

export function getDevInvoiceOrder(id: string): Record<string, unknown> | null {
  const key = id.trim().toLowerCase();
  if (!key) return null;

  const byInvoiceId = DEV_INVOICE_PRESETS.find((preset) => preset.id === key);
  if (byInvoiceId) return byInvoiceId.order;

  const fromExtra = DEV_ORDERS_EXTRA_MAP.get(key);
  if (fromExtra) return fromExtra;

  const fromTracking = getDevTrackingPreset(key);
  if (fromTracking) return fromTracking.order;

  const fromPayment = getDevPaymentPreset(key);
  if (fromPayment) return fromPayment.order as unknown as Record<string, unknown>;

  const byInvoiceOrderNumber = DEV_INVOICE_PRESETS.find(
    (preset) => String(preset.order.orderNumber || '').toLowerCase() === key,
  );
  return byInvoiceOrderNumber?.order ?? null;
}
