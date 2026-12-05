import {
  V2_PENDING_PAYMENT_PREFIX,
  V2_USER_ORDERS_STORAGE_KEY,
  findPaymentProofForOrder,
  normalizeOrderLookupKey,
  safeFormatElapsedTime,
  safeFormatTimeWib,
  safeParseDate,
} from '@/utils/orderHelper';
import { notifyV2OrdersUpdated } from '@/utils/orderReviewStorage';

export function getAdminOrderStatusText(status: string | undefined): string {
  if (!status) return '-';
  switch (status.toLowerCase()) {
    case 'awaiting_payment':
      return 'Menunggu Bayar';
    case 'placed':
      return 'Pesanan Masuk';
    case 'confirmed':
      return 'Dikonfirmasi';
    case 'preparing':
      return 'Sedang Disiapkan';
    case 'ready':
      return 'Siap Saji';
    case 'delivering':
      return 'Diantar';
    case 'completed':
      return 'Selesai';
    case 'cancelled':
      return 'Dibatalkan';
    default:
      return status;
  }
}

export function getAdminOrderHistoryStatusText(
  newStatus: string | undefined,
  note?: string | null,
): string {
  const cleanStatus = (newStatus || '').toLowerCase();
  const cleanNote = (note || '').toLowerCase();
  if (
    cleanStatus === 'awaiting_payment' &&
    (cleanNote.includes('mengonfirmasi pembayaran') || cleanNote.includes('menunggu verifikasi'))
  ) {
    return 'Menunggu Verifikasi';
  }
  return getAdminOrderStatusText(newStatus);
}

export function getAdminOrderStatusBadgeClass(status: string | undefined): string {
  switch ((status || '').toLowerCase()) {
    case 'awaiting_payment':
      return 'bg-rose-50 text-rose-700 border border-rose-200';
    case 'placed':
      return 'bg-amber-50 text-amber-800 border border-amber-200';
    case 'confirmed':
      return 'bg-blue-50 text-blue-800 border border-blue-200';
    case 'preparing':
      return 'bg-orange-50 text-orange-800 border border-orange-200';
    case 'ready':
    case 'completed':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200';
    case 'delivering':
      return 'bg-cyan-50 text-cyan-800 border border-cyan-200';
    case 'cancelled':
      return 'bg-rose-50 text-rose-700 border border-rose-200';
    default:
      return 'bg-gray-100 text-gray-700 border border-gray-200';
  }
}

export function isPayOnFulfillmentOrder(order: any): boolean {
  const archetype = String(order?.paymentMethodSnapshot?.archetype ?? '').trim().toLowerCase();
  if (archetype) {
    return archetype === 'pay_on_fulfillment';
  }
  const code = String(order?.paymentMethodCodeSnapshot ?? '').trim().toLowerCase();
  return code === 'cash' || code === 'cash_pickup';
}

export function getAdminPaymentMethodText(methodCode: string | undefined): string {
  if (!methodCode) return 'Online';
  const clean = methodCode.toLowerCase();
  if (clean === 'cash') return 'Tunai (COD)';
  if (clean === 'cash_pickup') return 'Bayar di Kasir (Pickup)';
  if (clean === 'bank_transfer') return 'Transfer Bank';
  if (clean === 'gopay_qris') return 'QRIS';
  return clean.replace(/_/g, ' ').toUpperCase();
}

export function formatElapsedTime(dateInput: string | Date | undefined): string {
  return safeFormatElapsedTime(dateInput);
}

export function getElapsedTimeBadgeClass(dateInput: string | Date | undefined): string {
  const parsed = safeParseDate(dateInput);
  if (!parsed) return 'bg-gray-100 text-gray-700';
  const diffMin = Math.floor((Date.now() - parsed.getTime()) / (1000 * 60));
  if (!Number.isFinite(diffMin) || diffMin < 15) return 'bg-gray-100 text-gray-700';
  if (diffMin < 30) return 'bg-amber-50 text-amber-800 border border-amber-200';
  return 'bg-rose-50 text-rose-800 border border-rose-200 font-semibold';
}

export function getOrderDeliveryType(order: any): 'cafe_courier' | 'gosend_estimate' | null {
  if (!order || order.orderType !== 'delivery') return null;
  const fulfillmentKind = String(
    order?.delivery?.pricingRuleSnapshot?.fulfillmentKind ?? '',
  )
    .trim()
    .toLowerCase();
  if (fulfillmentKind === 'internal_courier') return 'cafe_courier';
  if (fulfillmentKind === 'external_courier') return 'gosend_estimate';
  if (fulfillmentKind === 'pickup') return null;

  const raw = String(order?.delivery?.deliveryType ?? order?.deliveryType ?? '').trim();
  if (raw === 'gosend_estimate' || raw === 'gosend' || raw === 'gosend_instant') {
    return 'gosend_estimate';
  }
  return 'cafe_courier';
}

export function formatDeliveryTiming(orderData: any): string {
  if (orderData?.orderType !== 'delivery') return 'Ambil Sendiri';
  const timingType = orderData?.delivery?.deliveryTimingType ?? orderData?.deliveryTimingType;
  const slotStart = orderData?.delivery?.deliverySlotStart ?? orderData?.deliverySlotStart ?? orderData?.scheduledAt;
  const slotEnd = orderData?.delivery?.deliverySlotEnd ?? orderData?.deliverySlotEnd;
  if (timingType === 'scheduled' && slotStart) {
    const startStr = safeFormatTimeWib(slotStart);
    if (startStr !== '-') {
      const endStr = slotEnd ? safeFormatTimeWib(slotEnd) : '-';
      return endStr !== '-' ? `Slot ${startStr} - ${endStr}` : `Slot ${startStr}`;
    }
  }
  return 'Instan';
}

export function getInitials(name?: string): string {
  const parts = (name || 'Pelanggan').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function parseDeliveryAddress(raw?: string): { address: string; landmark: string | null } {
  const text = (raw || '').trim();
  const match = text.match(/\(Patokan:\s*([^)]+)\)\s*$/i);
  if (!match) return { address: text, landmark: null };
  const address = text.slice(0, match.index).trim();
  const landmark = match[1]?.trim() || null;
  return { address: address || text, landmark };
}

export function parseOrderNoteAndCod(rawNote?: string, totalAmount?: string | number) {
  let cleanNote = (rawNote || '').trim();
  let codPaidAmount: number | null = null;
  let isExactCash = false;

  const exactMatch = cleanNote.match(/\[COD:\s*Uang Pas\]/i);
  if (exactMatch) {
    isExactCash = true;
    cleanNote = cleanNote.replace(exactMatch[0], '').trim();
  }

  const paidMatch = cleanNote.match(/\[COD(?:\s*Bayar)?:\s*(?:Rp\s*)?([\d.,]+)\]/i);
  if (paidMatch) {
    const numeric = Number(paidMatch[1].replace(/[.,]/g, ''));
    if (Number.isFinite(numeric) && numeric > 0) codPaidAmount = numeric;
    cleanNote = cleanNote.replace(paidMatch[0], '').trim();
  }

  const parsedTotal = Number(totalAmount);
  const total = Number.isFinite(parsedTotal) ? parsedTotal : 0;
  const codChangeAmount = codPaidAmount && codPaidAmount > total ? codPaidAmount - total : 0;

  return { cleanNote, codPaidAmount, codChangeAmount, isExactCash };
}

export function getItemOptionsText(item: any): string {
  return getItemOptionPoints(item)
    .map((p) => `${p.label}: ${p.value}`)
    .join(' • ');
}

function inferVariantLabel(value: string): string {
  if (/^(es|dingin|panas|hangat|hot|iced?)$/i.test(value.trim())) {
    return 'Suhu';
  }
  return 'Varian';
}

function inferAddonLabel(value: string): string {
  const v = value.toLowerCase();
  if (/sugar|gula|sweet/.test(v)) return 'Gula';
  if (/\b(es|ice)\b/.test(v)) return 'Es';
  if (/milk|susu|oat|soy|almond/.test(v)) return 'Susu';
  if (/suhu|panas|dingin|hot|cold/.test(v)) return 'Suhu';
  if (/size|ukuran|regular|large|medium/.test(v)) return 'Ukuran';
  if (/shot|espresso/.test(v)) return 'Espresso';
  if (/topping|boba|jelly|cheese|foam|cream|whip/.test(v)) return 'Topping';
  return 'Tambahan';
}

export function getItemOptionPoints(item: any): Array<{ label: string; value: string }> {
  const points: Array<{ label: string; value: string }> = [];
  const variant = String(item?.variantNameSnapshot || '').trim();
  if (variant) {
    points.push({ label: inferVariantLabel(variant), value: variant });
  }
  if (Array.isArray(item?.addons)) {
    for (const addon of item.addons) {
      const rawValue = String(addon?.addonNameSnapshot ?? addon?.optionNameSnapshot ?? '').trim();
      if (!rawValue) continue;
      const groupName = String(addon?.addonGroupNameSnapshot ?? addon?.groupNameSnapshot ?? '').trim();
      const label = groupName || inferAddonLabel(rawValue);
      points.push({ label, value: rawValue });
    }
  }
  return points;
}

export function getProductDetailOptionRows(item: any): Array<{ label: string; value: string }> {
  const suhu = String(item?.variantNameSnapshot || '').trim() || '-';
  const sugarValues: string[] = [];
  const iceValues: string[] = [];
  const milkValues: string[] = [];
  const toppingValues: string[] = [];

  if (Array.isArray(item?.addons)) {
    for (const addon of item.addons) {
      const rawValue = String(addon?.addonNameSnapshot ?? addon?.optionNameSnapshot ?? '').trim();
      if (!rawValue) continue;
      const groupRaw = String(addon?.addonGroupNameSnapshot ?? addon?.groupNameSnapshot ?? '')
        .trim()
        .toLowerCase();
      const inferred = inferAddonLabel(rawValue).toLowerCase();

      if (/gula|sugar|sweet/.test(groupRaw) || (!groupRaw && inferred === 'gula')) {
        sugarValues.push(rawValue);
      } else if (/\b(es|ice)\b|tingkat es/.test(groupRaw) || (!groupRaw && inferred === 'es')) {
        iceValues.push(rawValue);
      } else if (/susu|milk/.test(groupRaw) || (!groupRaw && inferred === 'susu')) {
        milkValues.push(rawValue);
      } else {
        toppingValues.push(rawValue);
      }
    }
  }

  const note = String(item?.note || '').trim() || '-';

  return [
    { label: 'Suhu', value: suhu },
    { label: 'Takaran Gula', value: sugarValues.length ? sugarValues.join(', ') : '-' },
    { label: 'Tingkat Es', value: iceValues.length ? iceValues.join(', ') : '-' },
    { label: 'Pilihan Susu', value: milkValues.length ? milkValues.join(', ') : '-' },
    { label: 'Topping', value: toppingValues.length ? toppingValues.join(', ') : '-' },
    { label: 'Catatan', value: note },
  ];
}

export function getItemCustomizationText(item: any): string {
  const options = getItemOptionsText(item);
  if (item?.note) {
    return options ? `${options} • ${item.note}` : item.note;
  }
  return options;
}

export function getServiceBadgeLabel(order: any): string {
  const deliveryType = getOrderDeliveryType(order);
  if (!deliveryType) return 'Ambil Sendiri';
  if (deliveryType === 'gosend_estimate') {
    return 'Estimasi GoSend';
  }
  return 'Kurir Kafe';
}

export function getScheduleBadgeLabel(order: any): string | null {
  if (!order) return null;
  if (order.hasPreorder || (Array.isArray(order.items) && order.items.some((i: any) => i?.isPreorder))) {
    return 'PO';
  }
  const timingType = order?.delivery?.deliveryTimingType ?? order?.deliveryTimingType;
  const slotStart = order?.delivery?.deliverySlotStart ?? order?.deliverySlotStart ?? order?.scheduledAt;
  if (timingType === 'scheduled' && slotStart) {
    return 'Terjadwal';
  }
  return null;
}

export function getPaymentStatusLabel(
  paymentStatus?: string | null,
  paymentMethodCode?: string | null,
): string {
  const normalized = String(paymentStatus || '').trim().toLowerCase();
  if (normalized === 'paid') return 'LUNAS';
  if (normalized === 'refunded') return 'DIKEMBALIKAN';
  if (normalized === 'partially_refunded') return 'DIKEMBALIKAN SEBAGIAN';
  if (normalized === 'awaiting_verification') return 'MENUNGGU VERIFIKASI';
  if (normalized === 'failed') return 'GAGAL BAYAR';
  if (normalized === 'pending' || normalized === 'unpaid' || !normalized) {
    if (String(paymentMethodCode || '').trim().toLowerCase() === 'cash') {
      return 'COD';
    }
    return 'BELUM BAYAR';
  }
  return normalized.replace(/_/g, ' ').toUpperCase();
}

export function getPaymentStatusBadgeClass(
  paymentStatus?: string | null,
  paymentMethodCode?: string | null,
): string {
  const normalized = String(paymentStatus || '').trim().toLowerCase();
  if (normalized === 'paid') {
    return 'bg-emerald-50 text-[#0F3822] border border-emerald-200/80';
  }
  if (normalized === 'refunded' || normalized === 'partially_refunded') {
    return 'bg-sky-50 text-sky-800 border border-sky-200/80';
  }
  if (normalized === 'awaiting_verification') {
    return 'bg-amber-50 text-amber-900 border border-amber-200/80';
  }
  if (normalized === 'failed') {
    return 'bg-rose-50 text-rose-700 border border-rose-200/80';
  }
  if (String(paymentMethodCode || '').trim().toLowerCase() === 'cash') {
    return 'bg-amber-50 text-amber-900 border border-amber-200/80';
  }
  return 'bg-rose-50 text-rose-700 border border-rose-200/80';
}

export function buildOrderReceiptText(order: any, formatMoney: (val: number | string) => string): string {
  const lines = [
    'SANGRAY CAFE - STRUK PESANAN',
    '================================',
    `No. Pesanan : #${order.orderNumber}`,
    `Pelanggan : ${order.customerName || '-'} (${order.customerPhone || '-'})`,
    `Layanan   : ${order.orderType === 'delivery' ? 'Pesan Antar' : 'Ambil Sendiri'}`,
    `Status    : ${getAdminOrderStatusText(order.status)}`,
    '--------------------------------',
    ...(order.items || []).map(
      (i: any) =>
        `${i.quantity}x ${i.productNameSnapshot}${
          getItemCustomizationText(i) ? ` (${getItemCustomizationText(i)})` : ''
        } - ${formatMoney(i.subtotal || 0)}`,
    ),
    '--------------------------------',
    `TOTAL     : ${formatMoney(order.totalAmount || 0)}`,
    `Bayar     : ${getAdminPaymentMethodText(order.paymentMethodCodeSnapshot)} (${getPaymentStatusLabel(
      order.paymentStatus,
      order.paymentMethodCodeSnapshot,
    )})`,
  ];
  return lines.join('\n');
}

export function formatCancellationReason(orderOrReason: any): string {
  const raw =
    orderOrReason && typeof orderOrReason === 'object'
      ? orderOrReason.cancellationReason ?? orderOrReason.cancelReason ?? orderOrReason.reason
      : orderOrReason;
  const clean = String(raw || '').trim();
  if (!clean) return 'Dibatalkan oleh sistem / toko';
  if (clean === 'payment_expired') return 'Batas waktu pembayaran habis (Expired otomatis)';
  return clean;
}

export function getCompletionNote(order: any): string | null {
  if (!order || typeof order !== 'object') return null;
  const contractNote = String(order.completionNotes ?? '').trim();
  if (contractNote) return contractNote;
  if (Array.isArray(order.statusHistories)) {
    const completedEntry = [...order.statusHistories]
      .reverse()
      .find((h: any) => h?.newStatus === 'completed' && String(h?.note || '').trim());
    if (completedEntry?.note) return String(completedEntry.note).trim();
  }
  const fallback = String(order.completionNote ?? '').trim();
  return fallback || null;
}

export function getOrderPaymentProofUrl(order: any): string | null {
  if (!order || typeof order !== 'object') return null;
  const directUrl = String(order.paymentProofUrl ?? '').trim();
  if (directUrl) return directUrl;
  const storedProof = findPaymentProofForOrder(order);
  const storedUrl = String(storedProof?.paymentProofUrl ?? '').trim();
  return storedUrl || null;
}

export interface OrderCustomerStoragePatch {
  id?: string;
  orderNumber?: string;
  status?: string;
  paymentStatus?: string;
  prepEstimateMinutes?: number;
  updatedAt?: string;
}

export function syncOrderPatchToCustomerStorage(orderOrPatch: OrderCustomerStoragePatch | any): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  if (!orderOrPatch || typeof orderOrPatch !== 'object') return;

  const targetKeys = new Set(
    [orderOrPatch.orderNumber, orderOrPatch.id]
      .map((val) => normalizeOrderLookupKey(typeof val === 'string' ? val : ''))
      .filter(Boolean),
  );
  if (targetKeys.size === 0) return;

  const patch: Record<string, unknown> = {
    updatedAt:
      typeof orderOrPatch.updatedAt === 'string' && orderOrPatch.updatedAt.trim()
        ? orderOrPatch.updatedAt
        : new Date().toISOString(),
  };
  if (typeof orderOrPatch.status === 'string' && orderOrPatch.status.trim()) {
    patch.status = orderOrPatch.status.trim();
  }
  if (typeof orderOrPatch.paymentStatus === 'string' && orderOrPatch.paymentStatus.trim()) {
    patch.paymentStatus = orderOrPatch.paymentStatus.trim();
  }
  if (
    typeof orderOrPatch.prepEstimateMinutes === 'number' &&
    Number.isFinite(orderOrPatch.prepEstimateMinutes)
  ) {
    patch.prepEstimateMinutes = orderOrPatch.prepEstimateMinutes;
  }

  let didUpdate = false;

  try {
    const rawUserOrders = window.localStorage.getItem(V2_USER_ORDERS_STORAGE_KEY);
    if (rawUserOrders) {
      const parsedUserOrders = JSON.parse(rawUserOrders);
      if (Array.isArray(parsedUserOrders)) {
        let listChanged = false;
        const nextList = parsedUserOrders.map((entry: any) => {
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
          const entryMatches = [entry.orderNumber, entry.id].some((k) =>
            targetKeys.has(normalizeOrderLookupKey(typeof k === 'string' ? k : '')),
          );
          if (!entryMatches) return entry;
          listChanged = true;
          return { ...entry, ...patch };
        });
        if (listChanged) {
          window.localStorage.setItem(V2_USER_ORDERS_STORAGE_KEY, JSON.stringify(nextList));
          didUpdate = true;
        }
      }
    }
  } catch {
    // Abaikan JSON corrupt di storage
  }

  try {
    const matchingKeys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(V2_PENDING_PAYMENT_PREFIX)) {
        matchingKeys.push(key);
      }
    }

    for (const key of matchingKeys) {
      const rawPending = window.localStorage.getItem(key);
      if (!rawPending) continue;
      try {
        const parsedPending = JSON.parse(rawPending);
        if (!parsedPending || typeof parsedPending !== 'object' || Array.isArray(parsedPending)) {
          continue;
        }
        const suffix = key.slice(V2_PENDING_PAYMENT_PREFIX.length);
        const matches = [suffix, parsedPending.orderNumber, parsedPending.id].some((k) =>
          targetKeys.has(normalizeOrderLookupKey(typeof k === 'string' ? k : '')),
        );
        if (matches) {
          window.localStorage.setItem(key, JSON.stringify({ ...parsedPending, ...patch }));
          didUpdate = true;
        }
      } catch {
        // Abaikan JSON corrupt per key
      }
    }
  } catch {
    // Abaikan error akses localStorage
  }

  if (didUpdate) {
    notifyV2OrdersUpdated();
  }
}
