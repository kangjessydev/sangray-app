import { formatRupiah } from '@/api/client';
import { getAdminPaymentMethodText, getPaymentStatusLabel } from '@/utils/adminOrderHelpers';
import {
  extractItemizedOrderDiscounts,
  formatOrderItemModifiers,
  getPickupVerificationCode,
  hasSubmittedPaymentProof,
  safeFormatDateWib,
} from '@/utils/orderHelper';

export interface ThermalReceiptPdfParams {
  invoiceData: any;
  activeToken: string;
  outletName: string;
  outletAddress: string;
  parsedAddress: { address: string; landmark: string | null };
  parsedNote: {
    cleanNote: string;
    isExactCash: boolean;
    codPaidAmount: number | null;
    codChangeAmount: number;
  };
}

function toSafeNumber(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toPdfAscii(text: string): string {
  return String(text || '')
    .replace(/[•·]/g, '-')
    .replace(/×/g, 'x')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolvePdfStatusLabel(order: any): string {
  const status = String(order?.status || '').trim().toLowerCase();
  const payStatus = String(order?.paymentStatus || '').trim().toLowerCase();
  const methodCode = String(order?.paymentMethodCodeSnapshot || order?.paymentMethodCode || '').trim().toLowerCase();
  const isPickup = String(order?.orderType || 'delivery').toLowerCase() === 'pickup';

  if (status === 'payment_expired' || (status === 'cancelled' && order?.cancellationReason === 'payment_expired')) {
    return 'KEDALUWARSA';
  }
  if (payStatus === 'refunded') return 'DIKEMBALIKAN';
  if (status === 'cancelled') return 'DIBATALKAN';
  if (status === 'awaiting_payment' && hasSubmittedPaymentProof(order)) return 'DICEK KASIR';
  if (isPickup && (methodCode === 'cash' || methodCode === 'cash_pickup') && payStatus !== 'paid') {
    return 'BAYAR DI KASIR';
  }
  if (!isPickup && methodCode === 'cash' && payStatus !== 'paid') {
    return 'BAYAR KE KURIR';
  }
  return toPdfAscii(getPaymentStatusLabel(order?.paymentStatus, methodCode));
}

function resolvePdfFooterText(order: any, outletName: string): string {
  const status = String(order?.status || '').trim().toLowerCase();
  const payStatus = String(order?.paymentStatus || '').trim().toLowerCase();
  if (status === 'payment_expired' || (status === 'cancelled' && order?.cancellationReason === 'payment_expired')) {
    return 'Batas waktu pembayaran berakhir. Pesanan dibatalkan otomatis.';
  }
  if (payStatus === 'refunded') return 'Dana telah dikembalikan sesuai metode pembayaran.';
  if (status === 'cancelled') return 'Pesanan dibatalkan - bukan bukti pembayaran sah.';
  if (status === 'awaiting_payment' && hasSubmittedPaymentProof(order)) {
    return 'Menunggu verifikasi kasir. Status akan diperbarui otomatis.';
  }
  return `Struk digital resmi ${outletName}.`;
}

/**
 * Menghasilkan dan langsung mengunduh file PDF berukuran kertas struk thermal 80mm.
 * jsPDF di-import secara lazy saat user menekan Unduh PDF agar 0 KB di bundle awal.
 */
export async function downloadThermalReceiptPdf(params: ThermalReceiptPdfParams): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const order = params.invoiceData;
  if (!order) return;

  const PAPER_WIDTH = 80;
  const MARGIN_X = 5;
  const CONTENT_WIDTH = PAPER_WIDTH - MARGIN_X * 2;
  const RIGHT_X = PAPER_WIDTH - MARGIN_X;
  const CENTER_X = PAPER_WIDTH / 2;

  const status = String(order.status || '').trim().toLowerCase();
  const isExpired =
    status === 'payment_expired' ||
    (status === 'cancelled' && order.cancellationReason === 'payment_expired');
  const isCancelled = status === 'cancelled' || isExpired;
  const isCompleted = status === 'completed';
  const isPickup = String(order.orderType || 'delivery').toLowerCase() === 'pickup';
  const isPickupActive = isPickup && !isCancelled && !isCompleted;
  const pickupCode = getPickupVerificationCode(order.orderNumber);
  const methodCode = String(order.paymentMethodCodeSnapshot || order.paymentMethodCode || '').trim().toLowerCase();
  const methodLabel = toPdfAscii(
    order.paymentMethodSnapshot?.name
      ? String(order.paymentMethodSnapshot.name)
      : getAdminPaymentMethodText(methodCode),
  );
  const discountSummary = extractItemizedOrderDiscounts(order);
  const statusBadge = resolvePdfStatusLabel(order);

  const measureDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [PAPER_WIDTH, 200] });

  const renderReceipt = (targetDoc: typeof measureDoc | null): number => {
    const active = targetDoc ?? measureDoc;
    const draw = Boolean(targetDoc);
    let y = 8;

    const addDashedDivider = () => {
      y += 1.5;
      if (draw) {
        active.setDrawColor(190, 195, 192);
        active.setLineWidth(0.25);
        active.setLineDashPattern([1, 1], 0);
        active.line(MARGIN_X, y, RIGHT_X, y);
        active.setLineDashPattern([], 0);
      }
      y += 3.5;
    };

    const addCenteredLines = (
      rawText: string,
      opts: { size: number; bold?: boolean; color?: [number, number, number]; lineHeight?: number },
    ) => {
      const text = toPdfAscii(rawText);
      if (!text) return;
      active.setFont('helvetica', opts.bold ? 'bold' : 'normal');
      active.setFontSize(opts.size);
      const lines = active.splitTextToSize(text, CONTENT_WIDTH) as string[];
      const lh = opts.lineHeight ?? opts.size * 0.44;
      if (draw) {
        const [r, g, b] = opts.color ?? [24, 24, 27];
        active.setTextColor(r, g, b);
        for (const line of lines) {
          active.text(line, CENTER_X, y, { align: 'center' });
          y += lh;
        }
      } else {
        y += lines.length * lh;
      }
    };

    const addKeyValueRow = (
      leftRaw: string,
      rightRaw: string,
      opts?: { boldLeft?: boolean; boldRight?: boolean; size?: number; monoRight?: boolean },
    ) => {
      const size = opts?.size ?? 8;
      const leftText = toPdfAscii(leftRaw);
      const rightText = toPdfAscii(rightRaw);
      const lh = size * 0.45;
      active.setFont('helvetica', opts?.boldLeft ? 'bold' : 'normal');
      active.setFontSize(size);
      const rightReserve = rightText ? 26 : 0;
      const leftLines = active.splitTextToSize(leftText, CONTENT_WIDTH - rightReserve) as string[];

      if (draw) {
        active.setTextColor(55, 65, 81);
        active.text(leftLines, MARGIN_X, y);
        if (rightText) {
          active.setFont(opts?.monoRight ? 'courier' : 'helvetica', opts?.boldRight ? 'bold' : 'normal');
          active.setTextColor(17, 24, 39);
          active.text(rightText, RIGHT_X, y, { align: 'right' });
        }
      }
      y += Math.max(1, leftLines.length) * lh + 0.8;
    };

    const addLabeledBlock = (labelRaw: string, bodyRaw: string, boldBody = false, mono = false) => {
      const bodyText = toPdfAscii(bodyRaw);
      if (!bodyText) return;
      active.setFont('helvetica', 'normal');
      active.setFontSize(7.5);
      if (draw) {
        active.setTextColor(107, 114, 128);
        active.text(toPdfAscii(labelRaw), MARGIN_X, y);
      }
      y += 3.3;
      active.setFont(mono ? 'courier' : 'helvetica', boldBody ? 'bold' : 'normal');
      active.setFontSize(mono ? 7.5 : 8);
      const lines = active.splitTextToSize(bodyText, CONTENT_WIDTH) as string[];
      if (draw) {
        active.setTextColor(17, 24, 39);
        active.text(lines, MARGIN_X, y);
      }
      y += lines.length * 3.6 + 1;
    };

    // 1. Header Outlet & Status
    addCenteredLines(params.outletName, { size: 10.5, bold: true, color: [15, 56, 34], lineHeight: 4.5 });
    addCenteredLines(params.outletAddress, { size: 7.5, color: [100, 116, 139], lineHeight: 3.4 });
    y += 1;
    addCenteredLines(`[ ${statusBadge} ]`, { size: 8, bold: true, color: [15, 56, 34], lineHeight: 4 });

    addDashedDivider();

    // 2. Metadata Pesanan
    addKeyValueRow('No. Pesanan', `#${order.orderNumber || '-'}`, { boldRight: true, monoRight: true });
    if (params.activeToken) {
      addLabeledBlock('Token Lacak', params.activeToken, false, true);
    }
    if (isPickupActive && pickupCode) {
      addKeyValueRow('Kode Ambil Kasir', pickupCode, { boldLeft: true, boldRight: true, monoRight: true });
    }
    addKeyValueRow('Tanggal', safeFormatDateWib(order.createdAt));
    const customerLabel = `${order.customerName || 'Pelanggan'} (${order.customerPhone || '-'})`;
    if (customerLabel.length > 24) {
      addLabeledBlock('Pemesan', customerLabel);
    } else {
      addKeyValueRow('Pemesan', customerLabel);
    }
    addKeyValueRow('Layanan', isPickup ? 'Ambil Sendiri' : 'Pesan Antar');

    if (!isPickup && params.parsedAddress.address) {
      addLabeledBlock('Alamat Antar', params.parsedAddress.address);
    }
    if (!isPickup && params.parsedAddress.landmark) {
      addLabeledBlock('Patokan', params.parsedAddress.landmark);
    }
    if (params.parsedNote.isExactCash) {
      addKeyValueRow('COD', 'Uang Pas', { boldRight: true });
    } else if (params.parsedNote.codPaidAmount) {
      const changeNote =
        params.parsedNote.codChangeAmount > 0
          ? ` (Kembali ${formatRupiah(params.parsedNote.codChangeAmount)})`
          : '';
      addKeyValueRow('COD Bayar', `${formatRupiah(params.parsedNote.codPaidAmount)}${changeNote}`, {
        boldRight: true,
      });
    }

    addDashedDivider();

    // 3. Rincian Menu
    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items) {
      const titleText = toPdfAscii(`${item.quantity}x ${item.productNameSnapshot}`);
      const priceText = toPdfAscii(formatRupiah(item.subtotal));
      active.setFont('helvetica', 'bold');
      active.setFontSize(8);
      const titleLines = active.splitTextToSize(titleText, CONTENT_WIDTH - 22) as string[];
      if (draw) {
        active.setTextColor(17, 24, 39);
        active.text(titleLines, MARGIN_X, y);
        active.text(priceText, RIGHT_X, y, { align: 'right' });
      }
      y += titleLines.length * 3.6;

      const modifiers = toPdfAscii(formatOrderItemModifiers(item));
      if (modifiers) {
        active.setFont('helvetica', 'normal');
        active.setFontSize(7.5);
        const modLines = active.splitTextToSize(modifiers, CONTENT_WIDTH - 4) as string[];
        if (draw) {
          active.setTextColor(100, 116, 139);
          active.text(modLines, MARGIN_X + 2, y);
        }
        y += modLines.length * 3.3;
      }

      if (item.note) {
        active.setFont('helvetica', 'normal');
        active.setFontSize(7.5);
        const noteLines = active.splitTextToSize(toPdfAscii(`Catatan: ${item.note}`), CONTENT_WIDTH - 4) as string[];
        if (draw) {
          active.setTextColor(100, 116, 139);
          active.text(noteLines, MARGIN_X + 2, y);
        }
        y += noteLines.length * 3.3;
      }

      y += 1.4;
    }

    if (params.parsedNote.cleanNote) {
      y += 0.6;
      addLabeledBlock('Catatan pesanan', params.parsedNote.cleanNote);
    }

    addDashedDivider();

    // 4. Rincian Biaya
    addKeyValueRow('Subtotal Menu', formatRupiah(order.subtotal ?? 0));
    if (!isPickup) {
      addKeyValueRow('Ongkos Kirim', formatRupiah(order.deliveryFee ?? 0));
    }
    if (discountSummary.items.length > 0) {
      for (const disc of discountSummary.items) {
        addKeyValueRow(disc.label, `-${formatRupiah(disc.amount)}`);
      }
    } else {
      if (toSafeNumber(order.productDiscountTotal) > 0) {
        addKeyValueRow('Diskon Produk', `-${formatRupiah(order.productDiscountTotal)}`);
      }
      if (toSafeNumber(order.deliveryDiscount) > 0) {
        addKeyValueRow('Diskon Ongkir', `-${formatRupiah(order.deliveryDiscount)}`);
      }
    }

    y += 1;
    addKeyValueRow(`Total (${methodLabel})`, formatRupiah(order.totalAmount ?? 0), {
      boldLeft: true,
      boldRight: true,
      size: 9.5,
    });
    if (!isCancelled && discountSummary.totalSavings > 0) {
      addKeyValueRow('Total Hemat', formatRupiah(discountSummary.totalSavings), {
        boldRight: true,
        size: 8,
      });
    }

    addDashedDivider();

    // 5. Footer Jujur
    addCenteredLines(resolvePdfFooterText(order, params.outletName), {
      size: 7.5,
      color: [100, 116, 139],
      lineHeight: 3.4,
    });

    return y;
  };

  const finalY = renderReceipt(null);
  const pageHeight = Math.max(110, Math.ceil(finalY + 8));
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [PAPER_WIDTH, pageHeight],
  });

  renderReceipt(doc);

  const safeOrderNum = String(order.orderNumber || 'SANGRAY')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 40) || 'SANGRAY';
  doc.save(`Struk-${safeOrderNum}.pdf`);
}
