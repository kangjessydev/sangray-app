import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const composablePath = resolve(__dirname, '../src/composables/useCheckoutDeliveryAndSlots.ts');
const adminViewPath = resolve(__dirname, '../src/views/AdminShippingSettingsView.vue');

describe('Batch 2B-3 Frontend Adversarial — Checkout Delivery & Admin Shipping Settings', () => {
  it('[INS-2B-02] useCheckoutDeliveryAndSlots menyertakan skipAuthRedirect: true pada /operations/delivery-slots dan /pricing/delivery-quote', () => {
    const src = readFileSync(composablePath, 'utf8');

    const slotsCallMatch = src.match(
      /request<[^>]+>\(\s*['"]\/operations\/delivery-slots['"]\s*,\s*\{[\s\S]*?\}\s*\)/,
    );
    expect(
      slotsCallMatch?.[0],
      'Pemanggilan request("/operations/delivery-slots", ...) harus menyertakan opsi skipAuthRedirect: true',
    ).toBeTruthy();
    expect(slotsCallMatch![0]).toContain('skipAuthRedirect: true');

    const quoteCallMatch = src.match(
      /request<[^>]+>\(\s*['"]\/pricing\/delivery-quote['"]\s*,\s*\{[\s\S]*?\}\s*\)/,
    );
    expect(
      quoteCallMatch?.[0],
      'Pemanggilan request("/pricing/delivery-quote", ...) harus menyertakan opsi skipAuthRedirect: true',
    ).toBeTruthy();
    expect(quoteCallMatch![0]).toContain('skipAuthRedirect: true');
  });

  it('[INS-2B-02] serverDeliveryQuote.value secara eksplisit memetakan fulfillmentKind dan pricingMode dari res', () => {
    const src = readFileSync(composablePath, 'utf8');

    const assignMatch = src.match(/serverDeliveryQuote\.value\s*=\s*\{[\s\S]*?\n\s*\};/);
    expect(assignMatch?.[0]).toBeTruthy();
    const block = assignMatch![0];

    expect(block).toMatch(/fulfillmentKind\s*:[\s\S]*?res\.fulfillmentKind/);
    expect(block).toMatch(/pricingMode\s*:[\s\S]*?res\.pricingMode/);
  });

  it('[INS-2B-01] cafeCourierDisplayFee dan gosendDisplayFee meresolusi tarif dari availableMethods berdasarkan fulfillmentKind', () => {
    const src = readFileSync(composablePath, 'utf8');

    const cafeFeeMatch = src.match(
      /const cafeCourierDisplayFee\s*=\s*computed<bigint>\(\(\)\s*=>\s*\{[\s\S]*?\n\s*\}\);/,
    );
    expect(cafeFeeMatch?.[0]).toBeTruthy();
    expect(cafeFeeMatch![0]).toContain('availableMethods');
    expect(cafeFeeMatch![0]).toContain('internal_courier');

    const gosendFeeMatch = src.match(
      /const gosendDisplayFee\s*=\s*computed<bigint>\(\(\)\s*=>\s*\{[\s\S]*?\n\s*\}\);/,
    );
    expect(gosendFeeMatch?.[0]).toBeTruthy();
    expect(gosendFeeMatch![0]).toContain('availableMethods');
    expect(gosendFeeMatch![0]).toContain('external_courier');
  });

  it('[INS-2B-03] AdminShippingSettingsView tidak menampilkan jam fiktif 08:00/21:00 saat operatingHours kosong dan menampilkan "Ikuti jam buka kafe"', () => {
    const src = readFileSync(adminViewPath, 'utf8');

    expect(src).not.toMatch(/operatingHours\?\.startTime\s*\?\?\s*['"]08:00['"]/);
    expect(src).not.toMatch(/operatingHours\?\.endTime\s*\?\?\s*['"]21:00['"]/);
    expect(src).toContain('Ikuti jam buka kafe');
  });

  it('[INS-2B-06] Tombol toggle switch, Edit, dan Hapus di AdminShippingSettingsView memiliki :disabled="Boolean(busyId) || isSavingReorder"', () => {
    const src = readFileSync(adminViewPath, 'utf8');

    const switchBlock = src.match(/<button(?:(?!<button)[\s\S])*?role="switch"[\s\S]*?>/);
    expect(switchBlock?.[0]).toBeTruthy();
    expect(switchBlock![0]).toContain(':disabled="Boolean(busyId) || isSavingReorder"');

    const editBlock = src.match(/<button(?:(?!<button)[\s\S])*?@click="openEdit\(item\)"[\s\S]*?>/);
    expect(editBlock?.[0]).toBeTruthy();
    expect(editBlock![0]).toContain(':disabled="Boolean(busyId) || isSavingReorder"');

    const deleteBlock = src.match(/<button(?:(?!<button)[\s\S])*?@click="requestDelete\(item\)"[\s\S]*?>/);
    expect(deleteBlock?.[0]).toBeTruthy();
    expect(deleteBlock![0]).toContain(':disabled="Boolean(busyId) || isSavingReorder"');
  });
});
