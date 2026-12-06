import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Tahap K3 & K4: Komponen Kurir & Delivery Pass', () => {
  it('CourierActiveOrderCard bebas COD/deliveryLandmark/Siap di Dapur dan memuat jam tunggu + aria-label Maps + Selesai Antar', () => {
    const source = readFileSync(
      resolve(__dirname, '../src/components/courier/CourierActiveOrderCard.vue'),
      'utf-8',
    );
    expect(source).not.toContain('Tagih Tunai (COD)');
    expect(source).not.toContain('needsCodCollection');
    expect(source).not.toContain('order.deliveryLandmark');
    expect(source).not.toContain('Siap di Dapur');
    expect(source).toContain('formatElapsedTime(order.createdAt)');
    expect(source).toContain('aria-label="Buka Google Maps ke alamat tujuan"');
    expect(source).toContain(':disabled="!order.customerPhone"');
    expect(source).toContain('Selesai Antar');
  });

  it('CourierCompleteSheet bebas COD, menampilkan ringkasan alamat tujuan, dan label Menyimpan… saat loading', () => {
    const source = readFileSync(
      resolve(__dirname, '../src/components/courier/CourierCompleteSheet.vue'),
      'utf-8',
    );
    expect(source).not.toContain('needsCodCollection');
    expect(source).not.toContain('uang tunai COD');
    expect(source).toContain('parseDeliveryAddress(order.deliveryAddress).address');
    expect(source).toContain('Menyimpan…');
  });

  it('CourierHistorySection bebas Total Setoran COD & nominal rupiah, dan menampilkan jam selesai WIB', () => {
    const source = readFileSync(
      resolve(__dirname, '../src/components/courier/CourierHistorySection.vue'),
      'utf-8',
    );
    expect(source).not.toContain('Total Setoran COD Terkumpul');
    expect(source).not.toContain('formatRupiah');
    expect(source).toContain('safeFormatTimeWib');
  });

  it('CourierWhatsAppSheet memakai nama Sangray Kopi & Culture, bebas AI slop, dan punya opsi Tulis Pesan Sendiri', () => {
    const source = readFileSync(
      resolve(__dirname, '../src/components/courier/CourierWhatsAppSheet.vue'),
      'utf-8',
    );
    expect(source).toContain('Sangray Kopi & Culture');
    expect(source).not.toContain('Sangray Cafe');
    expect(source).not.toContain('tepat sasaran');
    expect(source).toContain('Tulis Pesan Sendiri');
  });

  it('DeliveryPassView memiliki watch(token), ErrorStateCard, WhatsApp, No. Pesanan, dan clipboard guard', () => {
    const source = readFileSync(resolve(__dirname, '../src/views/DeliveryPassView.vue'), 'utf-8');
    expect(source).toContain('watch(token');
    expect(source).toContain('ErrorStateCard');
    expect(source).toContain('classifyApiError');
    expect(source).toContain('https://wa.me/');
    expect(source).toContain('Sangray Kopi & Culture');
    expect(source).toContain('No. Pesanan');
    expect(source).toContain('!navigator.clipboard?.writeText');
  });
});
