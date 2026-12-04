import QRCode from 'qrcode';

export interface GoSendCardItem {
  qty: number;
  label: string;
}

export interface GoSendCardData {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  address: string;
  landmark?: string;
  mapsUrl?: string | null;
  isPaid: boolean;
  items: GoSendCardItem[];
  totalItemQty: number;
  customerNote?: string;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 8,
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return ['-'];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length >= maxLines) break;
      }
      current = word;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar QR Code'));
    img.src = src;
  });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal membuat file gambar PNG'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1,
    );
  });
}

export async function downloadGoSendCardPng(data: GoSendCardData): Promise<string> {
  const WIDTH = 720;
  const PAD = 36;
  const CONTENT_W = WIDTH - PAD * 2;
  const FONT = '"Inter", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = WIDTH;
  measureCanvas.height = 100;
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Browser tidak mendukung Canvas 2D');

  const hasQr = Boolean(data.mapsUrl);
  const addressMaxW = hasQr ? 440 : CONTENT_W;
  mctx.font = `600 22px ${FONT}`;
  const addressLines = wrapTextLines(mctx, data.address || '-', addressMaxW, 6);
  mctx.font = `500 20px ${FONT}`;
  const landmarkLines = data.landmark
    ? wrapTextLines(mctx, `Patokan: ${data.landmark}`, addressMaxW, 3)
    : [];

  const maxDisplayItems = 7;
  const visibleItems = data.items.slice(0, maxDisplayItems);
  const overflowCount = Math.max(0, data.items.length - maxDisplayItems);

  mctx.font = `600 20px ${FONT}`;
  const noteLines = data.customerNote
    ? wrapTextLines(mctx, `Catatan: ${data.customerNote}`, CONTENT_W - 32, 3)
    : [];

  const headerH = 112;
  const statusBlockH = data.isPaid ? 0 : 64;
  const recipientBlockH = 96;
  const addressTextH = addressLines.length * 30 + (landmarkLines.length > 0 ? landmarkLines.length * 26 + 8 : 0);
  const addressBlockH = Math.max(hasQr ? 210 : 90, 44 + addressTextH) + 24;
  const itemsBlockH =
    48 +
    visibleItems.length * 32 +
    (overflowCount > 0 ? 30 : 0) +
    (noteLines.length > 0 ? noteLines.length * 26 + 28 : 0) +
    16;
  const footerH = 64;

  const totalHeight = Math.max(
    720,
    headerH + 24 + (statusBlockH > 0 ? statusBlockH + 24 : 0) + recipientBlockH + addressBlockH + itemsBlockH + footerH,
  );

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung Canvas 2D');

  // Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, WIDTH, totalHeight);

  // 1. Header Sangray (#0F3822) + Badge Lunas/Belum Lunas
  ctx.fillStyle = '#0F3822';
  ctx.fillRect(0, 0, WIDTH, headerH);

  ctx.fillStyle = '#A7C4B5';
  ctx.font = `700 16px ${FONT}`;
  ctx.fillText('SANGRAY CAFE', PAD, 38);

  const orderLabel = `#${data.orderNumber || '-'}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 28px ${FONT}`;
  ctx.fillText(orderLabel, PAD, 80);
  const orderLabelW = ctx.measureText(orderLabel).width;

  const statusBadgeText = data.isPaid ? '✓ LUNAS' : 'BELUM LUNAS';
  ctx.font = `800 14px ${FONT}`;
  const statusBadgeW = ctx.measureText(statusBadgeText).width + 22;
  const statusBadgeX = PAD + orderLabelW + 14;
  drawRoundedRect(ctx, statusBadgeX, 55, statusBadgeW, 30, 15);
  ctx.fillStyle = data.isPaid ? '#ECFDF5' : '#FEF3C7';
  ctx.fill();
  ctx.fillStyle = data.isPaid ? '#065F46' : '#92400E';
  ctx.fillText(statusBadgeText, statusBadgeX + 11, 75);

  const pillText = 'KARTU ANTAR GOSEND';
  ctx.font = `700 14px ${FONT}`;
  const pillW = ctx.measureText(pillText).width + 24;
  drawRoundedRect(ctx, WIDTH - PAD - pillW, 24, pillW, 30, 15);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(pillText, WIDTH - PAD - pillW + 12, 44);

  const wibTime = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(new Date());
  ctx.fillStyle = '#CBE0D3';
  ctx.font = `500 15px ${FONT}`;
  const timeW = ctx.measureText(`${wibTime} WIB`).width;
  ctx.fillText(`${wibTime} WIB`, WIDTH - PAD - timeW, 80);

  let y = headerH + 26;

  // 2. Banner Peringatan Hanya Jika Belum Lunas
  if (!data.isPaid) {
    drawRoundedRect(ctx, PAD, y, CONTENT_W, statusBlockH, 16);
    ctx.fillStyle = '#FFFBEB';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#F59E0B';
    ctx.stroke();

    ctx.fillStyle = '#92400E';
    ctx.font = `800 21px ${FONT}`;
    ctx.fillText('!  BELUM LUNAS — CEK PEMBAYARAN', PAD + 22, y + 40);
    y += statusBlockH + 26;
  }

  // 3. Penerima (Kiri) + No. HP (Kanan) — 1 Baris 2 Kolom Sejajar
  ctx.fillStyle = '#6B7280';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('PENERIMA', PAD, y);
  const hpLabel = 'NO. HP';
  const hpLabelW = ctx.measureText(hpLabel).width;
  ctx.fillText(hpLabel, WIDTH - PAD - hpLabelW, y);
  y += 32;

  ctx.fillStyle = '#111827';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText((data.customerName || 'Pelanggan').slice(0, 22), PAD, y);

  ctx.fillStyle = '#0F3822';
  ctx.font = `700 24px ${FONT}`;
  const phoneText = data.customerPhone || '-';
  const phoneW = ctx.measureText(phoneText).width;
  ctx.fillText(phoneText, WIDTH - PAD - phoneW, y);
  y += 28;

  // Divider
  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(WIDTH - PAD, y);
  ctx.stroke();
  y += 28;

  // 4. Alamat Antar + QR Maps
  const addrStartY = y;
  ctx.fillStyle = '#6B7280';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('ALAMAT ANTAR', PAD, y);
  y += 30;

  ctx.fillStyle = '#111827';
  ctx.font = `600 22px ${FONT}`;
  for (const line of addressLines) {
    ctx.fillText(line, PAD, y);
    y += 30;
  }

  if (landmarkLines.length > 0) {
    y += 6;
    ctx.fillStyle = '#374151';
    ctx.font = `500 20px ${FONT}`;
    for (const line of landmarkLines) {
      ctx.fillText(line, PAD, y);
      y += 26;
    }
  }

  if (hasQr && data.mapsUrl) {
    const qrBoxSize = 168;
    const qrX = WIDTH - PAD - qrBoxSize;
    const qrY = addrStartY - 8;

    drawRoundedRect(ctx, qrX - 8, qrY - 8, qrBoxSize + 16, qrBoxSize + 38, 14);
    ctx.fillStyle = '#F7FAF8';
    ctx.fill();
    ctx.strokeStyle = '#D5E3D8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const qrDataUrl = await QRCode.toDataURL(data.mapsUrl, {
      width: qrBoxSize,
      margin: 1,
      color: { dark: '#0F3822', light: '#FFFFFF' },
    });
    const qrImg = await loadImage(qrDataUrl);
    ctx.drawImage(qrImg, qrX, qrY, qrBoxSize, qrBoxSize);

    ctx.fillStyle = '#0F3822';
    ctx.font = `700 14px ${FONT}`;
    const qrCap = 'Scan Buka Maps';
    const qrCapW = ctx.measureText(qrCap).width;
    ctx.fillText(qrCap, qrX + (qrBoxSize - qrCapW) / 2, qrY + qrBoxSize + 19);

    y = Math.max(y + 12, qrY + qrBoxSize + 44);
  } else {
    y += 16;
  }

  // Divider
  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(WIDTH - PAD, y);
  ctx.stroke();
  y += 28;

  // 5. Isi Paket
  ctx.fillStyle = '#6B7280';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText(`ISI PAKET (${data.totalItemQty} ITEM)`, PAD, y);
  y += 32;

  ctx.fillStyle = '#111827';
  ctx.font = `600 22px ${FONT}`;
  for (const item of visibleItems) {
    ctx.fillText(`${item.qty}×  ${item.label}`.slice(0, 56), PAD, y);
    y += 32;
  }
  if (overflowCount > 0) {
    ctx.fillStyle = '#4B5563';
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText(`+${overflowCount} item lainnya`, PAD, y);
    y += 30;
  }

  if (noteLines.length > 0) {
    y += 8;
    const noteBoxH = noteLines.length * 26 + 24;
    drawRoundedRect(ctx, PAD, y, CONTENT_W, noteBoxH, 12);
    ctx.fillStyle = '#FFFBEB';
    ctx.fill();
    ctx.fillStyle = '#92400E';
    ctx.font = `600 20px ${FONT}`;
    let ny = y + 28;
    for (const line of noteLines) {
      ctx.fillText(line, PAD + 16, ny);
      ny += 26;
    }
    y += noteBoxH + 12;
  }

  // 6. Footer Mikro
  ctx.strokeStyle = '#F3F4F6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, totalHeight - 52);
  ctx.lineTo(WIDTH - PAD, totalHeight - 52);
  ctx.stroke();

  ctx.fillStyle = '#9CA3AF';
  ctx.font = `500 15px ${FONT}`;
  const footerText = 'Serahkan paket sesuai data di atas • Sangray Cafe';
  const footerW = ctx.measureText(footerText).width;
  ctx.fillText(footerText, (WIDTH - footerW) / 2, totalHeight - 22);

  const blob = await canvasToPngBlob(canvas);
  const safeOrderNum = (data.orderNumber || 'Order').replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `GoSend-${safeOrderNum || 'Order'}.png`;

  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return filename;
}
