# Brief Handoff: Fase 1 — Relasi Varian ↔ Grup Addon di `v2CatalogStorage.ts`

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 1 dari 3 fase yang disetujui user)

## Acuan Kontrak
- `docs/contract/v2-catalog-syntax-contract.md` (Bagian 3: `visibleVariantIds?: string[] | null`).

## Ruang Lingkup Perubahan (`frontend/src/utils/v2CatalogStorage.ts`)
1. Tambahkan `visibleVariantIds?: string[] | null` pada interface `V2ProductAddonGroup`.
2. Perbarui `cloneProducts()` agar menyalin array `visibleVariantIds` secara aman (`Array.isArray(g.visibleVariantIds) ? [...g.visibleVariantIds] : null`).
3. Perbarui `createDefaultDrinkAddonGroups(prefix)` agar grup **`Tingkat Es Batu`** (`${prefix}-grp-ice`) memiliki `visibleVariantIds: [`${prefix}-var-iced`]`, sedangkan grup lain (`Takaran Gula Aren`, `Pilihan Susu`, `Tambahan Topping`) memiliki `visibleVariantIds: null` (tampil untuk semua varian).
4. Pastikan juga di `DEFAULT_V2_PRODUCTS`, seluruh produk minuman yang memakai `createDefaultDrinkAddonGroups` otomatis membawa relasi `visibleVariantIds` tersebut.

## Batasan
- Pada Fase 1 ini hanya ubah `frontend/src/utils/v2CatalogStorage.ts`.
- Jangan sentuh `AdminProductFormV2View.vue` (Fase 2), `ProductDetailV2View.vue` / `MenuV2View.vue` (Fase 3), maupun `src/`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
