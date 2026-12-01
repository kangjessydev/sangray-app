import { describe, expect, it } from 'vitest';
import {
  DEFAULT_V2_PROMOS,
  evaluateCheckoutPromos,
  type V2PromoRule,
} from '@/utils/promoStorage';
import { resolveAuthenticatedStaffRedirect } from '@/router/index';

describe('evaluateCheckoutPromos — Characterization Tests (Voucher & Promo Stacking)', () => {
  const fixedNow = new Date('2026-11-25T05:00:00.000Z');

  it('menerapkan voucher SOREANG5 (stackable) dan menghitung totalDiscount dengan benar', () => {
    const res = evaluateCheckoutPromos({
      subtotal: 40000,
      deliveryFee: 5000,
      orderType: 'delivery',
      deliveryType: 'cafe_courier',
      paymentMethodCode: 'cash',
      voucherCode: 'soreang5',
      promos: DEFAULT_V2_PROMOS,
      now: fixedNow,
    });

    expect(res.voucherError).toBeNull();
    expect(res.voucherDiscount).toBe(5000);
    expect(res.appliedVoucher?.code).toBe('SOREANG5');
    expect(res.totalDiscount).toBeGreaterThanOrEqual(5000);
  });

  it('menolak voucher NGOPIHEMAT jika subtotal belum memenuhi minimal belanja Rp 50.000', () => {
    const res = evaluateCheckoutPromos({
      subtotal: 35000,
      deliveryFee: 5000,
      orderType: 'delivery',
      deliveryType: 'cafe_courier',
      paymentMethodCode: 'gopay_qris',
      voucherCode: 'NGOPIHEMAT',
      promos: DEFAULT_V2_PROMOS,
      now: fixedNow,
    });

    expect(res.voucherDiscount).toBe(0);
    expect(res.appliedVoucher).toBeNull();
    expect(res.voucherError).toBeTruthy();
  });

  it('menolak kode voucher tidak dikenal dengan pesan error', () => {
    const res = evaluateCheckoutPromos({
      subtotal: 60000,
      deliveryFee: 5000,
      orderType: 'pickup',
      deliveryType: 'cafe_courier',
      paymentMethodCode: 'gopay_qris',
      voucherCode: 'KODEPALSU999',
      promos: DEFAULT_V2_PROMOS,
      now: fixedNow,
    });

    expect(res.voucherDiscount).toBe(0);
    expect(res.voucherError).toBeTruthy();
  });

  it('menolak voucher yang sudah kedaluwarsa (validUntil di masa lalu)', () => {
    const expiredPromo: V2PromoRule = {
      ...DEFAULT_V2_PROMOS[0],
      id: 'promo-expired',
      code: 'EXPIRED5',
      validUntil: '2026-11-01',
    };

    const res = evaluateCheckoutPromos({
      subtotal: 50000,
      deliveryFee: 0,
      orderType: 'pickup',
      deliveryType: 'cafe_courier',
      paymentMethodCode: 'gopay_qris',
      voucherCode: 'EXPIRED5',
      promos: [expiredPromo],
      now: fixedNow,
    });

    expect(res.voucherDiscount).toBe(0);
    expect(res.voucherError).toBeTruthy();
  });

  it('menerapkan diskon persentase dengan batas maxDiscountAmount secara akurat', () => {
    const percentPromo: V2PromoRule = {
      ...DEFAULT_V2_PROMOS[0],
      id: 'promo-pct',
      code: 'PERSEN20',
      discountType: 'percentage',
      discountValue: 20,
      maxDiscountAmount: 10000,
      minSubtotal: 20000,
    };

    const res = evaluateCheckoutPromos({
      subtotal: 100000,
      deliveryFee: 0,
      orderType: 'pickup',
      deliveryType: 'cafe_courier',
      paymentMethodCode: 'gopay_qris',
      voucherCode: 'PERSEN20',
      promos: [percentPromo],
      now: fixedNow,
    });

    expect(res.voucherError).toBeNull();
    expect(res.voucherDiscount).toBe(10000);
    expect(res.totalDiscount).toBe(10000);
  });
});

describe('resolveAuthenticatedStaffRedirect — Characterization Tests (Open-Redirect & Role Guard)', () => {
  it('memblokir protokol eksternal, protocol-relative, backslash, dan loop /login', () => {
    expect(resolveAuthenticatedStaffRedirect('ADMIN', 'https://evil.com')).toBe('/admin');
    expect(resolveAuthenticatedStaffRedirect('ADMIN', '//evil.com/phish')).toBe('/admin');
    expect(resolveAuthenticatedStaffRedirect('ADMIN', '/\\evil.com')).toBe('/admin');
    expect(resolveAuthenticatedStaffRedirect('ADMIN', '/login?redirect=/admin')).toBe('/admin');
    expect(resolveAuthenticatedStaffRedirect('COURIER', '//evil.com')).toBe('/kurir');
  });

  it('membatasi redirect COURIER hanya ke /kurir/* dan /admin/account', () => {
    expect(resolveAuthenticatedStaffRedirect('COURIER', '/kurir')).toBe('/kurir');
    expect(resolveAuthenticatedStaffRedirect('COURIER', '/admin/account')).toBe('/admin/account');
    expect(resolveAuthenticatedStaffRedirect('COURIER', '/admin/orders')).toBe('/kurir');
    expect(resolveAuthenticatedStaffRedirect('COURIER', '/admin/promos')).toBe('/kurir');
  });

  it('mengizinkan ADMIN mengakses path /admin/* dan /kurir/*', () => {
    expect(resolveAuthenticatedStaffRedirect('ADMIN', '/admin/orders')).toBe('/admin/orders');
    expect(resolveAuthenticatedStaffRedirect('ADMIN', '/kurir')).toBe('/kurir');
    expect(resolveAuthenticatedStaffRedirect('ADMIN', '/menu')).toBe('/admin');
  });
});
