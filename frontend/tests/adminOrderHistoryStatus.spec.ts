import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as adminOrderHelpers from '../src/utils/adminOrderHelpers';

describe('Admin order history status & courier cashless copy', () => {
  it('membedakan awaiting_payment pasca konfirmasi pelanggan menjadi Menunggu Verifikasi', () => {
    const fn = (adminOrderHelpers as Record<string, unknown>).getAdminOrderHistoryStatusText as
      | ((newStatus: string | undefined, note?: string | null) => string)
      | undefined;

    expect(typeof fn).toBe('function');
    expect(
      fn!('awaiting_payment', 'Pelanggan mengonfirmasi pembayaran (menunggu verifikasi kasir)'),
    ).toBe('Menunggu Verifikasi');
    expect(
      fn!('awaiting_payment', 'Pesanan dibuat oleh pelanggan (menunggu konfirmasi pembayaran)'),
    ).toBe('Menunggu Bayar');
    expect(fn!('preparing', null)).toBe('Sedang Disiapkan');
  });

  it('CourierActiveOrderCard memakai copy cashless dan tidak memuat teks tagih uang COD lama', () => {
    const filePath = resolve(__dirname, '../src/components/courier/CourierActiveOrderCard.vue');
    const source = readFileSync(filePath, 'utf-8');

    expect(source).not.toContain('Jangan tagih uang ke pelanggan');
    expect(source).toContain('Pembayaran sudah terverifikasi kasir');
  });
});
