export const V2_USER_ORDERS_STORAGE_KEY = 'sangray_v2_user_orders';
export const V2_PAYMENT_PROOFS_STORAGE_KEY = 'sangray_v2_payment_proofs';
export const V2_PENDING_PAYMENT_PREFIX = 'sangray_v2_pending_payment_';

export type V2CanonicalOrderStatus =
  | 'awaiting_payment'
  | 'placed'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'delivering'
  | 'completed'
  | 'cancelled';

export interface V2PaymentProofRecord {
  orderId?: string;
  orderNumber?: string;
  paymentProofUrl?: string | null;
  submittedAt?: string;
  status?: string;
}

export interface V2OrderDeliveryLike {
  deliveryType?: string;
  deliveryTimingType?: string;
  deliverySlotStart?: string;
  deliverySlotEnd?: string;
}

export interface V2OrderAddonLike {
  addonGroupNameSnapshot?: string;
  addonNameSnapshot?: string;
  addonPriceSnapshot?: number | string;
  groupName?: string;
  name?: string;
}

export interface V2OrderItemLike {
  id?: string;
  productId?: string;
  productNameSnapshot?: string;
  variantNameSnapshot?: string;
  quantity?: number;
  unitPriceSnapshot?: number | string;
  subtotal?: number | string;
  note?: string;
  imageUrl?: string;
  addons?: V2OrderAddonLike[];
}

export interface V2OrderLike {
  id?: string;
  orderNumber?: string;
  accessToken?: string;
  status?: string;
  paymentStatus?: string;
  paymentSubmittedAt?: string;
  paymentProofUrl?: string | null;
  orderType?: 'delivery' | 'pickup' | string;
  prepEstimateMinutes?: number;
  deliveryType?: string;
  deliveryTimingType?: string;
  deliverySlotStart?: string;
  deliverySlotEnd?: string;
  scheduledAt?: string;
  delivery?: V2OrderDeliveryLike | null;
  totalAmount?: number | string;
  createdAt?: string;
  updatedAt?: string;
  items?: V2OrderItemLike[];
}

export interface V2OrderStatusMeta {
  code: string;
  label: string;
  shortLabel: string;
  step: number;
  badgeClass: string;
  isVerificationPending: boolean;
  isCancelled: boolean;
  isCompleted: boolean;
}

export interface V2OrderStepperStep {
  step: number;
  key: string;
  label: string;
  isDone: boolean;
  isCurrent: boolean;
}

export interface V2OrderStepperResult {
  currentStep: number;
  steps: V2OrderStepperStep[];
  progressPercent: number;
  isCancelled: boolean;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Menormalkan ID atau nomor pesanan untuk pencarian case-insensitive tanpa awalan `#`.
 */
export function normalizeOrderLookupKey(value?: string | null): string {
  if (!value || typeof value !== 'string') return '';
  return value.trim().replace(/^#+/, '').toLowerCase();
}

/**
 * Memastikan record bukti bayar di localStorage tidak berupa objek kosong `{}`.
 */
export function isValidPaymentProofRecord(proof: unknown): proof is V2PaymentProofRecord {
  if (!proof || typeof proof !== 'object' || Array.isArray(proof)) {
    return false;
  }
  const record = proof as V2PaymentProofRecord;
  return Boolean(
    (typeof record.submittedAt === 'string' && record.submittedAt.trim()) ||
      (typeof record.paymentProofUrl === 'string' && record.paymentProofUrl.trim()) ||
      (typeof record.status === 'string' && record.status.trim()) ||
      (typeof record.orderId === 'string' && record.orderId.trim()) ||
      (typeof record.orderNumber === 'string' && record.orderNumber.trim()),
  );
}

/**
 * Membaca peta bukti pembayaran lokal dari `sangray_v2_payment_proofs`.
 */
export function getStoredPaymentProofsMap(): Record<string, V2PaymentProofRecord> {
  if (!isBrowser()) return {};
  const parsed = safeParseJson<unknown>(
    window.localStorage.getItem(V2_PAYMENT_PROOFS_STORAGE_KEY),
    {},
  );
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {};
  }
  return parsed as Record<string, V2PaymentProofRecord>;
}

/**
 * Mencari bukti pembayaran valid berdasarkan `orderNumber` atau `id` secara case-insensitive.
 */
export function findPaymentProofForOrder(
  order: Pick<V2OrderLike, 'id' | 'orderNumber'> | null | undefined,
  proofsMap: Record<string, V2PaymentProofRecord> = getStoredPaymentProofsMap(),
): V2PaymentProofRecord | null {
  if (!order) return null;

  const directCandidates = [order.orderNumber, order.id].filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0,
  );

  for (const key of directCandidates) {
    const exact = proofsMap[key];
    if (isValidPaymentProofRecord(exact)) {
      return exact;
    }
  }

  const normalizedTargets = new Set(
    directCandidates.map((v) => normalizeOrderLookupKey(v)).filter(Boolean),
  );
  if (normalizedTargets.size === 0) return null;

  for (const [mapKey, value] of Object.entries(proofsMap)) {
    if (!isValidPaymentProofRecord(value)) continue;
    const candidates = [mapKey, value.orderNumber, value.orderId].map((v) =>
      normalizeOrderLookupKey(v),
    );
    if (candidates.some((c) => c && normalizedTargets.has(c))) {
      return value;
    }
  }

  return null;
}

/**
 * Menentukan apakah pesanan sudah mengirim konfirmasi/bukti pembayaran.
 */
export function hasSubmittedPaymentProof(
  order: V2OrderLike | null | undefined,
  proofsMap: Record<string, V2PaymentProofRecord> = getStoredPaymentProofsMap(),
): boolean {
  if (!order) return false;
  if (
    (typeof order.paymentSubmittedAt === 'string' && order.paymentSubmittedAt.trim().length > 0) ||
    (typeof order.paymentProofUrl === 'string' && order.paymentProofUrl.trim().length > 0)
  ) {
    return true;
  }
  return findPaymentProofForOrder(order, proofsMap) !== null;
}

/**
 * Mengembalikan metadata status pesanan kanonis sesuai kamus `docs/glossary.md`.
 */
export function getV2OrderStatusMeta(
  order: V2OrderLike | null | undefined,
  proofsMap?: Record<string, V2PaymentProofRecord>,
): V2OrderStatusMeta {
  const rawStatus = (order?.status || '').trim().toLowerCase();
  const orderType = (order?.orderType || 'delivery').toLowerCase();
  const isPickup = orderType === 'pickup';

  if (rawStatus === 'awaiting_payment') {
    if (hasSubmittedPaymentProof(order, proofsMap)) {
      return {
        code: 'awaiting_verification',
        label: 'Menunggu Verifikasi',
        shortLabel: 'Verifikasi',
        step: 1,
        badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
        isVerificationPending: true,
        isCancelled: false,
        isCompleted: false,
      };
    }
    return {
      code: 'awaiting_payment',
      label: 'Menunggu Pembayaran',
      shortLabel: 'Menunggu Bayar',
      step: 0,
      badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
      isVerificationPending: false,
      isCancelled: false,
      isCompleted: false,
    };
  }

  // Fallback jika ada data lama menyimpan status sintetis 'awaiting_verification'
  if (rawStatus === 'awaiting_verification') {
    return {
      code: 'awaiting_verification',
      label: 'Menunggu Verifikasi',
      shortLabel: 'Verifikasi',
      step: 1,
      badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
      isVerificationPending: true,
      isCancelled: false,
      isCompleted: false,
    };
  }

  switch (rawStatus) {
    case 'placed':
      return {
        code: 'placed',
        label: 'Pesanan Masuk',
        shortLabel: 'Masuk',
        step: 1,
        badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
        isVerificationPending: false,
        isCancelled: false,
        isCompleted: false,
      };
    case 'confirmed':
      return {
        code: 'confirmed',
        label: 'Dikonfirmasi',
        shortLabel: 'Dikonfirmasi',
        step: 1,
        badgeClass: 'bg-blue-50 text-blue-800 border border-blue-200',
        isVerificationPending: false,
        isCancelled: false,
        isCompleted: false,
      };
    case 'preparing':
      return {
        code: 'preparing',
        label: 'Sedang Disiapkan',
        shortLabel: 'Disiapkan',
        step: 2,
        badgeClass: 'bg-orange-50 text-orange-800 border border-orange-200',
        isVerificationPending: false,
        isCancelled: false,
        isCompleted: false,
      };
    case 'ready':
      return {
        code: 'ready',
        label: isPickup ? 'Siap Diambil' : 'Siap Diantar',
        shortLabel: isPickup ? 'Siap Diambil' : 'Siap Diantar',
        step: 3,
        badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
        isVerificationPending: false,
        isCancelled: false,
        isCompleted: false,
      };
    case 'delivering':
      return {
        code: 'delivering',
        label: 'Sedang Diantar',
        shortLabel: 'Diantar',
        step: 3,
        badgeClass: 'bg-cyan-50 text-cyan-800 border border-cyan-200',
        isVerificationPending: false,
        isCancelled: false,
        isCompleted: false,
      };
    case 'completed':
      return {
        code: 'completed',
        label: 'Selesai',
        shortLabel: 'Selesai',
        step: 4,
        badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
        isVerificationPending: false,
        isCancelled: false,
        isCompleted: true,
      };
    case 'cancelled':
      return {
        code: 'cancelled',
        label: 'Dibatalkan',
        shortLabel: 'Dibatalkan',
        step: 0,
        badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
        isVerificationPending: false,
        isCancelled: true,
        isCompleted: false,
      };
    default:
      return {
        code: rawStatus || 'unknown',
        label: order?.status || '-',
        shortLabel: order?.status || '-',
        step: 0,
        badgeClass: 'bg-gray-100 text-gray-700 border border-gray-200',
        isVerificationPending: false,
        isCancelled: false,
        isCompleted: false,
      };
  }
}

/**
 * Menghasilkan stepper 4 langkah seragam (`Diterima` -> `Disiapkan` -> `Diantar`/`Siap` -> `Selesai`)
 * beserta persentase lebar progress bar yang aman (0–100%).
 */
export function getV2OrderStepper(
  order: V2OrderLike | null | undefined,
  proofsMap?: Record<string, V2PaymentProofRecord>,
): V2OrderStepperResult {
  const meta = getV2OrderStatusMeta(order, proofsMap);
  const isPickup = (order?.orderType || 'delivery').toLowerCase() === 'pickup';
  const currentStep = meta.step;

  const baseSteps = [
    { step: 1, key: 'received', label: 'Diterima' },
    { step: 2, key: 'preparing', label: 'Disiapkan' },
    { step: 3, key: 'fulfillment', label: isPickup ? 'Siap' : 'Diantar' },
    { step: 4, key: 'completed', label: 'Selesai' },
  ];

  const steps: V2OrderStepperStep[] = baseSteps.map((item) => ({
    ...item,
    isDone: !meta.isCancelled && currentStep > item.step,
    isCurrent: !meta.isCancelled && currentStep === item.step,
  }));

  const rawPercent =
    meta.isCancelled || currentStep <= 0 ? 0 : ((currentStep - 1) / (baseSteps.length - 1)) * 100;
  const progressPercent = Math.max(0, Math.min(100, Math.round(rawPercent * 100) / 100));

  return {
    currentStep,
    steps,
    progressPercent,
    isCancelled: meta.isCancelled,
  };
}

/**
 * Mengurai input tanggal secara aman; mengembalikan `null` jika tidak valid.
 */
export function safeParseDate(dateInput: string | Date | number | null | undefined): Date | null {
  if (dateInput === null || dateInput === undefined || dateInput === '') return null;
  const date = dateInput instanceof Date ? new Date(dateInput.getTime()) : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

/**
 * Memformat tanggal ke zona waktu WIB (`Asia/Jakarta`) dengan fallback aman `'-'`.
 */
export function safeFormatDateWib(
  dateInput: string | Date | number | null | undefined,
  options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  },
): string {
  const date = safeParseDate(dateInput);
  if (!date) return '-';
  try {
    const formatted = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      ...options,
    }).format(date);
    return options.hour !== undefined ? `${formatted} WIB` : formatted;
  } catch {
    return '-';
  }
}

/**
 * Memformat jam `HH:mm` WIB dengan fallback aman `'-'`.
 */
export function safeFormatTimeWib(
  dateInput: string | Date | number | null | undefined,
): string {
  const date = safeParseDate(dateInput);
  if (!date) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return '-';
  }
}

/**
 * Memformat selisih waktu relatif secara aman tanpa pernah menghasilkan `"NaN hari lalu"`.
 */
export function safeFormatElapsedTime(
  dateInput: string | Date | number | null | undefined,
): string {
  const date = safeParseDate(dateInput);
  if (!date) return '-';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (!Number.isFinite(diffSec) || diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} hari lalu`;
}

/**
 * Mengambil kode verifikasi pickup 6-karakter dari akhiran acak nomor pesanan
 * (mis. `SG-20261129-7A1339` -> `7A1339`) untuk pencocokan cepat di kasir.
 */
export function getPickupVerificationCode(orderNumber?: string | null): string {
  const clean = normalizeOrderLookupKey(orderNumber).toUpperCase();
  if (!clean) return '';
  const parts = clean.split('-').filter(Boolean);
  const tail = parts.length > 0 ? parts[parts.length - 1] : clean;
  if (tail.length >= 4) return tail.slice(-6);
  return clean.slice(-6);
}

/**
 * Menghitung teks ETA pesanan secara konsisten untuk `delivery` maupun `pickup`.
 * Memperbaiki bug `pickup` dengan timing `asap` agar tidak menampilkan "Langsung diantar".
 */
export function getV2OrderEtaText(order: V2OrderLike | null | undefined): string {
  if (!order) return '-';
  const status = (order.status || '').trim().toLowerCase();
  if (status === 'cancelled') return 'Pesanan Dibatalkan';
  if (status === 'completed') return 'Pesanan Selesai';

  const isPickup = (order.orderType || 'delivery').toLowerCase() === 'pickup';
  if (status === 'ready') {
    return isPickup ? 'Sudah siap diambil di kasir' : 'Sudah dikemas, menunggu kurir';
  }
  if (status === 'delivering') {
    return 'Kurir sedang dalam perjalanan';
  }
  const timingType = (
    order.delivery?.deliveryTimingType ??
    order.deliveryTimingType ??
    'asap'
  ).toLowerCase();

  const slotStart =
    order.delivery?.deliverySlotStart ?? order.deliverySlotStart ?? order.scheduledAt;
  const slotEnd = order.delivery?.deliverySlotEnd ?? order.deliverySlotEnd;

  if (timingType === 'scheduled' && slotStart) {
    const startText = safeFormatTimeWib(slotStart);
    if (startText !== '-') {
      const endText = slotEnd ? safeFormatTimeWib(slotEnd) : '-';
      return endText !== '-'
        ? `Jadwal ${startText} - ${endText} WIB`
        : `Jadwal ${startText} WIB`;
    }
  }

  const prepMinutes = Number(order.prepEstimateMinutes);
  if (Number.isFinite(prepMinutes) && prepMinutes > 0) {
    const rounded = Math.round(prepMinutes);
    return isPickup
      ? `Siap dalam ~${rounded} menit di outlet`
      : `Estimasi ~${rounded} menit`;
  }

  if (isPickup) {
    return 'Estimasi siap 15-20 menit di outlet';
  }

  return 'Langsung diantar (estimasi 20-35 menit)';
}

/**
 * Memformat daftar add-ons item pesanan menjadi string ringkas yang konsisten.
 */
export function formatV2OrderAddons(
  addons: V2OrderAddonLike[] | null | undefined,
): string {
  if (!Array.isArray(addons) || addons.length === 0) return '';
  return addons
    .map((addon) => {
      const group = (addon.addonGroupNameSnapshot ?? addon.groupName ?? '').trim();
      const name = (addon.addonNameSnapshot ?? addon.name ?? '').trim();
      if (!name) return '';
      return group ? `${group}: ${name}` : name;
    })
    .filter(Boolean)
    .join(', ');
}

/**
 * Memformat varian dan add-on item menjadi 1 baris koma datar (Opsi 3A, tanpa prefix grup).
 */
export function formatOrderItemModifiers(item: V2OrderItemLike | null | undefined): string {
  const parts: string[] = [];
  if (typeof item?.variantNameSnapshot === 'string' && item.variantNameSnapshot.trim()) {
    const variantParts = item.variantNameSnapshot
      .split(/[•·,]/)
      .map((v) => v.trim())
      .filter(Boolean);
    parts.push(...variantParts);
  }
  if (Array.isArray(item?.addons)) {
    for (const addon of item.addons) {
      const label = String(addon?.addonNameSnapshot || addon?.name || '').trim();
      if (label) parts.push(label);
    }
  }
  return parts.join(', ');
}

/**
 * Mengekstrak rincian promo per-item (`order_discounts`) dengan fallback nominal historis.
 */
export function extractItemizedOrderDiscounts(order: any): {
  items: Array<{ id: string; label: string; amount: number }>;
  totalSavings: number;
} {
  const safeNum = (v: unknown) => {
    const n = Number(v ?? 0);
    return Number.isFinite(n) ? n : 0;
  };
  const rawList = Array.isArray(order?.discounts) ? order.discounts : [];
  const items = rawList
    .map((d: any, idx: number) => ({
      id: String(d?.id || `disc-${idx}`),
      label: String(d?.description || 'Diskon Promo').trim(),
      amount: Math.max(0, safeNum(d?.discountAmount)),
    }))
    .filter((d: { amount: number }) => d.amount > 0);

  const totalSavings =
    items.length > 0
      ? items.reduce((sum: number, d: { amount: number }) => sum + d.amount, 0)
      : Math.max(0, safeNum(order?.productDiscountTotal)) +
        Math.max(0, safeNum(order?.deliveryDiscount));

  return { items, totalSavings };
}

/**
 * Mengambil timestamp pesanan dalam milidetik (`updatedAt` atau `createdAt`) untuk sorting.
 */
export function getV2OrderTimestampMs(order: V2OrderLike | null | undefined): number {
  if (!order) return 0;
  const updated = safeParseDate(order.updatedAt);
  if (updated) return updated.getTime();
  const created = safeParseDate(order.createdAt);
  if (created) return created.getTime();
  return 0;
}

/**
 * Mengurutkan daftar pesanan dari yang paling baru (`descending`).
 */
export function sortV2OrdersByNewest<T extends V2OrderLike>(orders: T[]): T[] {
  return [...orders].sort((a, b) => getV2OrderTimestampMs(b) - getV2OrderTimestampMs(a));
}

/**
 * Menggabungkan (hydrate) objek pesanan lokal dengan snapshot `sangray_v2_pending_payment_*`
 * dan bukti bayar valid di `sangray_v2_payment_proofs` tanpa menyuntikkan data dummy.
 */
export function hydrateStoredV2Order<T extends V2OrderLike>(
  order: T,
  proofsMap: Record<string, V2PaymentProofRecord> = getStoredPaymentProofsMap(),
): T {
  let merged: T = { ...order };

  if (isBrowser() && merged.orderNumber) {
    const pendingRaw = window.localStorage.getItem(
      `${V2_PENDING_PAYMENT_PREFIX}${merged.orderNumber}`,
    );
    if (pendingRaw) {
      const pendingParsed = safeParseJson<Partial<T> | null>(pendingRaw, null);
      if (pendingParsed && typeof pendingParsed === 'object' && !Array.isArray(pendingParsed)) {
        merged = { ...merged, ...pendingParsed };
      }
    }
  }

  const proof = findPaymentProofForOrder(merged, proofsMap);
  if (proof) {
    merged = {
      ...merged,
      paymentSubmittedAt: merged.paymentSubmittedAt || proof.submittedAt,
      paymentProofUrl: merged.paymentProofUrl ?? proof.paymentProofUrl ?? null,
      status: proof.status || merged.status,
    };
  }

  return merged;
}

/**
 * Mencari pesanan lokal berdasarkan `orderNumber` atau `id` (case-insensitive, trim `#`)
 * di `sangray_v2_pending_payment_*`, `sangray_v2_user_orders`, dan `sangray_v2_payment_proofs`.
 * Tidak pernah mengembalikan data demo/dummy.
 */
export function findStoredV2Order(queryIdOrNumber: string): V2OrderLike | null {
  if (!isBrowser()) return null;
  const targetKey = normalizeOrderLookupKey(queryIdOrNumber);
  if (!targetKey) return null;

  const proofsMap = getStoredPaymentProofsMap();

  // 1. Cek key langsung sangray_v2_pending_payment_* (termasuk scan case-insensitive)
  const cleanRaw = queryIdOrNumber.trim().replace(/^#+/, '');
  const directPending = safeParseJson<V2OrderLike | null>(
    window.localStorage.getItem(`${V2_PENDING_PAYMENT_PREFIX}${cleanRaw}`),
    null,
  );
  if (directPending && typeof directPending === 'object' && !Array.isArray(directPending)) {
    return hydrateStoredV2Order(directPending, proofsMap);
  }

  for (let i = 0; i < window.localStorage.length; i += 1) {
    const storageKey = window.localStorage.key(i);
    if (!storageKey || !storageKey.startsWith(V2_PENDING_PAYMENT_PREFIX)) continue;
    const suffix = storageKey.slice(V2_PENDING_PAYMENT_PREFIX.length);
    const parsed = safeParseJson<V2OrderLike | null>(
      window.localStorage.getItem(storageKey),
      null,
    );
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;

    const candidates = [
      suffix,
      parsed.orderNumber,
      parsed.id,
    ].map((v) => normalizeOrderLookupKey(v));

    if (candidates.includes(targetKey)) {
      return hydrateStoredV2Order(parsed, proofsMap);
    }
  }

  // 2. Cek daftar sangray_v2_user_orders
  const storedOrders = safeParseJson<unknown>(
    window.localStorage.getItem(V2_USER_ORDERS_STORAGE_KEY),
    [],
  );
  if (Array.isArray(storedOrders)) {
    for (const entry of storedOrders) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const candidate = entry as V2OrderLike;
      const keys = [candidate.orderNumber, candidate.id].map((v) =>
        normalizeOrderLookupKey(v),
      );
      if (keys.includes(targetKey)) {
        return hydrateStoredV2Order(candidate, proofsMap);
      }
    }
  }

  // 3. Fallback bila hanya ada record valid di sangray_v2_payment_proofs
  const proofMatch = findPaymentProofForOrder(
    { id: cleanRaw, orderNumber: cleanRaw },
    proofsMap,
  );
  if (proofMatch) {
    return {
      id: proofMatch.orderId || cleanRaw,
      orderNumber: proofMatch.orderNumber || cleanRaw,
      status: proofMatch.status || 'awaiting_payment',
      paymentSubmittedAt: proofMatch.submittedAt,
      paymentProofUrl: proofMatch.paymentProofUrl ?? null,
    };
  }

  return null;
}
