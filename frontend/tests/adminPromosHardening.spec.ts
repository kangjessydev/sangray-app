import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const mockRequest = vi.fn();
const mockToastStore = {
  success: vi.fn(),
  error: vi.fn(),
};

vi.mock('@/api/client', () => ({
  ApiError: class ApiError extends Error {
    statusCode: number;
    constructor(message: string, statusCode = 500) {
      super(message);
      this.statusCode = statusCode;
    }
  },
  request: (...args: unknown[]) => mockRequest(...args),
}));

vi.mock('@/stores/toast', () => ({
  useToastStore: () => mockToastStore,
}));

import { buildAdminPromoPatchPayload, deleteAdminPromoApi } from '@/utils/promoStorage';
import { useAdminPromos } from '@/composables/useAdminPromos';
import { datetimeLocalToIso, isoToDatetimeLocal } from '@/composables/useAdminBanners';

describe('Fase B-1: Admin Promo Data Integrity ([RED-2B-02], [RED-2B-03])', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('[RED-2B-02] mengedit promo free_delivery via buildAdminPromoPatchPayload & savePromo tetap mempertahankan discountType=free_delivery dan maximumDeliverySubsidy', async () => {
    const patchPayload = buildAdminPromoPatchPayload({
      title: 'Gratis Ongkir Member',
      promoType: 'voucher',
      discountType: 'fixed',
      discountValue: 10000,
      backendDiscountType: 'free_delivery',
    } as any);

    expect(patchPayload.discountType).toBe('free_delivery');
    expect(patchPayload.maximumDeliverySubsidy).toBe(10000);

    // Jika admin sengaja mengganti ke percentage, payload harus berubah ke percentage
    const pctPayload = buildAdminPromoPatchPayload({
      title: 'Diskon 15%',
      promoType: 'voucher',
      discountType: 'percentage',
      discountValue: 15,
      backendDiscountType: 'free_delivery',
    } as any);
    expect(pctPayload.discountType).toBe('percentage');

    // Verifikasi end-to-end lewat useAdminPromos().savePromo saat form tidak mengirim backendDiscountType
    mockRequest.mockResolvedValue({
      id: 'promo-free-1',
      name: 'Gratis Ongkir Member Updated',
      code: 'ONGKIR10',
      promoType: 'voucher',
      discountType: 'free_delivery',
      discountValue: 0,
      maximumDeliverySubsidy: 10000,
      minimumSubtotal: 30000,
      isActive: true,
      isStackable: false,
    });

    const adminPromos = useAdminPromos();
    adminPromos.promos.value = [
      {
        id: 'promo-free-1',
        title: 'Gratis Ongkir Member',
        code: 'ONGKIR10',
        promoType: 'voucher',
        discountType: 'fixed',
        backendDiscountType: 'free_delivery',
        discountValue: 10000,
        minSubtotal: 30000,
        maxDiscountAmount: 10000,
        isStackable: false,
        isActive: true,
      } as any,
    ];

    await adminPromos.savePromo({
      id: 'promo-free-1',
      title: 'Gratis Ongkir Member Updated',
      code: 'ONGKIR10',
      promoType: 'voucher',
      discountType: 'fixed',
      discountValue: 10000,
      minSubtotal: 30000,
      maxDiscountAmount: 10000,
      isStackable: false,
      isActive: true,
    } as any);

    const patchCall = mockRequest.mock.calls.find(
      ([url, init]) => url === '/admin/promotions/promo-free-1' && (init as RequestInit)?.method === 'PATCH',
    );
    expect(patchCall).toBeTruthy();
    const sentBody = JSON.parse((patchCall![1] as RequestInit).body as string);
    expect(sentBody.discountType).toBe('free_delivery');
    expect(sentBody.maximumDeliverySubsidy).toBe(10000);
  });

  it('[RED-2B-03] deleteAdminPromoApi & deletePromo mempertahankan promo sebagai nonaktif saat backend mengembalikan archived=true', async () => {
    mockRequest.mockResolvedValue({ deleted: false, archived: true });

    const apiRes = await deleteAdminPromoApi('promo-used-1');
    expect(apiRes).toEqual({ deleted: false, archived: true });

    vi.clearAllMocks();
    mockRequest.mockResolvedValue({ deleted: false, archived: true });
    const adminPromos = useAdminPromos();
    const usedPromo = {
      id: 'promo-used-1',
      title: 'Promo Pernah Dipakai',
      code: 'USED10',
      promoType: 'voucher',
      discountType: 'fixed',
      discountValue: 5000,
      minSubtotal: 0,
      isStackable: false,
      isActive: true,
    } as any;
    adminPromos.promos.value = [usedPromo];

    await adminPromos.deletePromo(usedPromo);

    expect(adminPromos.promos.value).toHaveLength(1);
    expect(adminPromos.promos.value[0].isActive).toBe(false);
    expect(mockToastStore.success).toHaveBeenCalledWith(expect.stringContaining('diarsipkan'));
  });
});

describe('Fase B-2: Anti-Stale Cache, Write-After-Success & Banner WIB', () => {
  it('[RED-2B-07] useAdminBanners.ts mengonversi tanggal secara deterministik WIB (+07:00) dan mengunci submit saat isCompressingImage', () => {
    expect(datetimeLocalToIso('2026-12-03T09:30')).toBe('2026-12-03T02:30:00.000Z');
    expect(isoToDatetimeLocal('2026-12-03T02:30:00.000Z')).toBe('2026-12-03T09:30');

    const source = readFileSync(
      resolve(process.cwd(), 'src/composables/useAdminBanners.ts'),
      'utf8',
    );
    expect(source).toContain('if (isSavingBanner.value || isCompressingImage.value) return;');
  });

  it('[RED-2B-04] AdminScheduleSettingsView.vue mengecek res.synced dan memblokir handleSave saat loadError aktif', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/views/AdminScheduleSettingsView.vue'),
      'utf8',
    );

    expect(source).toContain('loadError');
    expect(source).toContain('!res.synced');
    expect(source).toContain('if (isSaving.value || loadError.value) return;');
  });

  it('[RED-2B-05] AdminAccountView.vue menerapkan Write-After-Success tanpa early-return trySave sebelum sync API', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/views/AdminAccountView.vue'),
      'utf8',
    );

    expect(source).not.toContain('showStorageErrorToast');
    expect(source).not.toMatch(/trySaveStoreOperations[\s\S]{0,300}syncOperationalSettingsToApi/);
    expect(source).not.toMatch(/trySaveBusinessProfile[\s\S]{0,300}syncOperationalSettingsToApi/);
    expect(source).not.toMatch(/trySaveDeliveryOperations[\s\S]{0,300}syncCourierOnlineStatusToApi/);
  });
});

describe('Fase B-3: Race Condition Locks (Reorder vs Toggle/Delete/Save)', () => {
  it('[RED-2B-06a] AdminMenuView.vue saling mengunci reorder, toggle availability, dan delete produk', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/views/AdminMenuView.vue'),
      'utf8',
    );

    expect(source).toContain(
      'if (togglingProductIds.value.has(prod.id) || isSavingReorder.value || isDeletingProduct.value) return;',
    );
    expect(source).toContain(
      ':disabled="!canDirectReorder || isSavingReorder || togglingProductIds.size > 0 || isDeletingProduct"',
    );
    expect(source).toContain(
      ':disabled="togglingProductIds.has(prod.id) || isSavingReorder || isDeletingProduct"',
    );
  });

  it('[RED-2B-06b] AdminPaymentSettingsView.vue saling mengunci reorder, toggle active, dan edit metode pembayaran', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/views/AdminPaymentSettingsView.vue'),
      'utf8',
    );

    expect(source).toContain('if (busyId.value || isSavingReorder.value) return;');
    expect(source).not.toContain(':disabled="busyId === item.id"');
    expect(source).toMatch(/:disabled="Boolean\(busyId\) \|\| isSavingReorder"[\s\S]*?@click="handleToggleActive\(item\)"/);
    expect(source).toMatch(/:disabled="Boolean\(busyId\) \|\| isSavingReorder"[\s\S]*?@click="openEdit\(item\)"/);
  });

  it('[RED-2B-08] AdminProductFormView.vue saling mengunci handleSubmit (isSaving) dan handleConfirmDelete (isDeleting)', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/views/AdminProductFormView.vue'),
      'utf8',
    );

    expect(source).toContain('if (isSaving.value || isDeleting.value) return;');
    expect(source).toContain('if (!productId.value || isDeleting.value || isSaving.value) return;');
    expect(source).toContain(':disabled="isSaving || isDeleting"');
  });
});

describe('Fase B-4A: Doktrin UI/UX AdminMenuView, AdminPromosView & AdminPromoDeleteSheet', () => {
  it('[RED-2B-UI-01a] AdminMenuView.vue memakai Neutral Elevated tabs + ARIA, kontras KPI >= gray-600, #footer hapus produk, dan max-h-[90dvh]', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/views/AdminMenuView.vue'),
      'utf8',
    );

    expect(source).toContain('role="tablist"');
    expect(source).toContain('role="tab"');
    expect(source).toContain(':aria-selected="stockFilter === \'all\'"');
    expect(source).toContain("'bg-white text-gray-900 shadow-xs'");
    expect(source).not.toContain('text-[10px] text-gray-400');
    expect(source).not.toContain('max-h-[88vh]');
    expect(source).toContain('<template #footer>');
  });

  it('[RED-2B-UI-01b] AdminPromosView.vue memakai Neutral Elevated tabs dan 1-row filter chips dengan :aria-pressed', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/views/AdminPromosView.vue'),
      'utf8',
    );

    expect(source).toContain("'bg-white text-gray-900 shadow-xs'");
    expect(source).toContain(':aria-pressed="activeFilter === opt.value"');
    expect(source).toContain('overflow-x-auto');
    expect(source).not.toContain('class="flex flex-wrap gap-2" role="group"');
  });

  it('[RED-2B-UI-02a] AdminPromoDeleteSheet.vue memakai #footer sticky dan max-h-[90dvh]', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/admin/promos/AdminPromoDeleteSheet.vue'),
      'utf8',
    );

    expect(source).toContain('<template #footer>');
    expect(source).toContain('max-h-[90dvh]');
  });
});

describe('Fase B-4B: Doktrin BottomSheet #footer, max-h-[90dvh] & Hit Area Penutup Tahap 2B', () => {
  it('[RED-2B-UI-02b] AdminBannerDeleteSheet.vue memakai #footer sticky dan max-h-[90dvh]', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/admin/promos/AdminBannerDeleteSheet.vue'),
      'utf8',
    );

    expect(source).toContain('<template #footer>');
    expect(source).toContain('max-h-[90dvh]');
  });

  it('[RED-2B-UI-02c] AdminProductFormView.vue memakai #footer hapus produk, max-h-[90dvh], dan hit area x', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/views/AdminProductFormView.vue'),
      'utf8',
    );

    expect(source).toContain('<template #footer>');
    expect(source).toContain('max-h-[90dvh]');
    expect(source).not.toContain('max-h-[82vh]');
    expect(source).toContain('after:-inset-1.5');
  });

  it('[RED-2B-UI-02d] ProductPresetPickerSheet.vue memakai #footer sticky untuk tombol simpan custom dan hit area x', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/admin/product-form/ProductPresetPickerSheet.vue'),
      'utf8',
    );

    expect(source).toContain('<template v-if="isCustomMode" #footer>');
    expect(source).toContain('after:-inset-1.5');
  });
});
