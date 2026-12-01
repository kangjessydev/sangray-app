# Laporan Pekerjaan — `role-frontend`: Fase Live-4 Promo & Banner 100% PostgreSQL API

- **Tanggal:** 2026-11-23
- **Peran:** `role-frontend`
- **Handoff Acuan:** [097-asisten-to-frontend-live4-promos-banners-postgresql-api.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/097-asisten-to-frontend-live4-promos-banners-postgresql-api.md)
- **Status:** Selesai & Terverifikasi (Build Frontend & Backend Hijau)

---

## 1. Ringkasan Perubahan

Seluruh domain **Promo & Banner** pada aplikasi V2 (sisi Admin maupun Customer) telah disambungkan 100% ke Backend PostgreSQL API dengan payload yang patuh terhadap skema Zod di [promotions.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.dto.ts) dan [banners.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.dto.ts), serta **0 silent fallback ke `localStorage`** pada mutasi Admin. Preferensi guest browser `sangray_v2_selected_voucher_code` tetap dipertahankan di `localStorage` sesuai kontrak.

### Daftar File Diubah
1. [v2PromoStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2PromoStorage.ts#L1042-L1372)
   - Menambahkan payload builder `buildAdminPromoPayload`, `buildAdminPromoPatchPayload`, `buildAdminBannerPayload`, `buildAdminBannerPatchPayload` sesuai kontrak Zod (`name`, `code`, `promoType`, `discountType`, `discountValue`, `minimumSubtotal`, `maximumDiscount`, `applicableCourier`, `isAutoApply`, `isStackable`, `targetPaymentMethod`, `countdownSeconds`, `validUntil`, `terms`, `howToUse`, `isActive`; serta `title`, `slug`, `subtitle`, `badge`, `theme`, `targetPath`, `promoCode`, `ctaText`, `sortOrder`, `isActive`).
   - Menambahkan fungsi async live PostgreSQL:
     - **Admin Promo:** `fetchAdminPromosFromApi()`, `createAdminPromoApi()`, `updateAdminPromoApi()`, `deleteAdminPromoApi()`
     - **Admin Banner:** `fetchAdminBannersFromApi()`, `createAdminBannerApi()`, `updateAdminBannerApi()`, `deleteAdminBannerApi()`
     - **Public:** `fetchPublicPromosFromApi()`, `fetchPublicBannersFromApi()`, `fetchPublicBannerBySlugFromApi(slug)`, `evaluateCheckoutPromosViaApi(input)` (menghapus silent fallback ke `localStorage`).
2. [AdminPromosV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminPromosV2View.vue)
   - Memuat daftar promo dari `fetchAdminPromosFromApi()` dan statistik tab banner dari `fetchAdminBannersFromApi()`.
   - Menambahkan loading skeleton, error state jujur + tombol *Coba Lagi*, serta disabled/spinner guard pada aksi tambah, edit, toggle aktif, dan hapus promo ke `/admin/promotions`.
3. [AdminBannerManagerSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/promos/AdminBannerManagerSection.vue)
   - Memuat daftar banner dari `fetchAdminBannersFromApi()` dengan loading skeleton & error state + *Coba Lagi*.
   - Seluruh aksi tambah, edit, toggle aktif, dan hapus banner `await` ke `/admin/banners` dengan toast error spesifik bila API menolak.
4. [AdminV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminV2View.vue) & [AdminAccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountV2View.vue)
   - Memperbarui perhitungan `activePromoCount` agar mengambil langsung dari `fetchAdminPromosFromApi()` (menghapus `loadV2Promos()`).
5. [V2HomeBannerCarousel.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2HomeBannerCarousel.vue)
   - Memuat banner aktif dari `fetchPublicBannersFromApi()` dan sembunyi rapi bila kosong/gagal.
6. [PromoV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoV2View.vue)
   - Memuat promo aktif dari `fetchPublicPromosFromApi()` & banner aktif dari `fetchPublicBannersFromApi()` dengan guard `isLoadingPromos` agar tidak terjadi flash empty-state.
7. [PromoDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoDetailV2View.vue)
   - Memuat detail banner dari `fetchPublicBannerBySlugFromApi(slug)` & promo aktif dari `fetchPublicPromosFromApi()`, lengkap dengan loading skeleton, error state + *Coba Lagi*, serta not-found state jujur saat 404.
8. [HomeV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeV2View.vue) & [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue)
   - Memuat promo aktif dari `fetchPublicPromosFromApi()`.
9. [CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue)
   - Memuat promo aktif dari `fetchPublicPromosFromApi()`.
   - Menyambungkan evaluasi diskon & stacking voucher ke `evaluateCheckoutPromosViaApi(...)` (`POST /promotions/evaluate`) dengan debounce 200ms dan sequence guard (`promoEvalSeq`) untuk mencegah spam request maupun race condition.
10. [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md)
    - Mencatat penghapusan ketergantungan promo/banner lokal pada `[Unreleased] -> Dihapus & Alasan` serta ringkasan perubahan Fase Live-4 pada `[Unreleased] -> Diubah`.

---

## 2. Bukti Verifikasi

1. **Audit Grep Zero Local Promo/Banner Calls di luar adapter:**
   ```bash
   grep -rnE "loadV2Promos|loadV2HomeBanners|upsertV2Promo|deleteV2Promo|toggleV2PromoActive|upsertV2HomeBanner|deleteV2HomeBanner|toggleV2HomeBannerActive|getActiveV2HomeBanners|findV2HomeBannerBySlug" frontend/src/
   ```
   - **Hasil:** 0 pemanggilan fungsi lokal pada seluruh view & komponen di luar definisi internal `v2PromoStorage.ts`.

2. **Type-Check & Production Build Frontend:**
   ```bash
   cd frontend && npm run build
   ```
   - **Hasil:** `vue-tsc -b && vite build` lulus dengan **exit code 0** (`✓ 2407 modules transformed`, built in `20.25s`).

3. **Lint & Build Backend (Full-Stack Sanity Check):**
   ```bash
   npm run lint && npm run build
   ```
   - **Hasil:** `tsc --noEmit` dan `nest build` lulus dengan **exit code 0**.

---

## 3. Log Penyimpangan
- Tidak ada penyimpangan dari ruang lingkup Handoff 097. Bonus pembersihan ringan dilakukan pada `AdminV2View.vue` dan `AdminAccountV2View.vue` agar tidak ada sisa pemanggilan `loadV2Promos()` di sisi admin.
