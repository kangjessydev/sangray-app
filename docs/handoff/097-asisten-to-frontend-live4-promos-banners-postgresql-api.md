---
id: 097-asisten-to-frontend-live4-promos-banners-postgresql-api
from: role-asisten
to: role-frontend
status: open
date: 2026-11-23
---

# Handoff 097: Fase Live-4 — Promo & Banner 100% PostgreSQL (`v2PromoStorage.ts`, Admin Promo/Banner, & Customer Promo/Banner/Checkout)

## Konteks
Tahap Live-1 (Katalog), Live-2 (Order/Pembayaran/Tracking/Admin Orders + Suara), dan Live-3 (Operasional/Outlet/Jadwal 7 Hari) telah 100% tersambung ke PostgreSQL.
Pada Fase Live-4 (terakhir), kita sambungkan domain **Promo & Banner** 100% ke PostgreSQL API (hapus ketergantungan simpan/baca promo & banner di `localStorage`, sambil tetap membiarkan `sangray_v2_selected_voucher_code` sebagai preferensi guest browser yang sah!).

## Kontrak Endpoint Backend Aktual (WAJIB baca `src/modules/promotions/promotions.dto.ts` & `src/modules/banners/banners.dto.ts`)
- **Public:**
  - `GET /promotions/active`
  - `POST /promotions/evaluate`
  - `GET /banners`, `GET /banners/:slug`
- **Admin (`credentials: 'include'` via `request()` di `@/api/client`):**
  - `GET /admin/promotions`, `POST /admin/promotions`, `PATCH /admin/promotions/:id`, `DELETE /admin/promotions/:id`
  - `GET /admin/banners`, `POST /admin/banners`, `PATCH /admin/banners/:id`, `DELETE /admin/banners/:id`

## Ruang Lingkup Fase Live-4

### 1. Perluas Adapter API di `frontend/src/utils/v2PromoStorage.ts` (atau `v2PromoApi.ts` yang di-re-export)
- **Wajib baca `promotions.dto.ts` & `banners.dto.ts`** agar field payload 100% patuh Zod `.strict()` backend (misal `name`/`title`, `promoType`, `discountType`, `discountValue`, `minimumSubtotal`, `maximumDiscount`, `targetPaymentMethod`, `applicableCourier`, `isStackable`, `countdownSeconds`, `validUntil`, `terms`, `howToUse`, `isActive`, serta `badge`, `theme`, `targetPath`, `promoCode`, `imageUrl`, `sortOrder`).
- Sediakan fungsi async 100% live PostgreSQL (**0 silent fallback ke `localStorage` pada mutasi Admin!**):
  - **Admin Promo:** `fetchAdminPromosFromApi()`, `createAdminPromoApi()`, `updateAdminPromoApi()`, `deleteAdminPromoApi()`
  - **Admin Banner:** `fetchAdminBannersFromApi()`, `createAdminBannerApi()`, `updateAdminBannerApi()`, `deleteAdminBannerApi()`
  - **Public:** `fetchPublicPromosFromApi()` (`GET /promotions/active`), `fetchPublicBannersFromApi()` (`GET /banners`), `fetchPublicBannerBySlugFromApi(slug)` (`GET /banners/:slug`), `evaluateCheckoutPromosViaApi(input)` (`POST /promotions/evaluate`).
- `saveSelectedCheckoutVoucherCode()` & `getSelectedCheckoutVoucherCode()` tetap di `localStorage` (preferensi guest browser non-sensitif).

### 2. Admin Promo & Banner (`AdminPromosV2View.vue` & `AdminBannerManagerSection.vue`)
- **`AdminPromosV2View.vue`:**
  - Muat daftar promo dari `await fetchAdminPromosFromApi()` (loading state + error state jujur + tombol *Coba Lagi*).
  - Seluruh aksi tambah/edit/toggle aktif/hapus promo wajib `await` ke `/admin/promotions` (tampilkan toast error spesifik bila API menolak, jangan tulis diam-diam ke `localStorage`!).
- **`AdminBannerManagerSection.vue`:**
  - Muat daftar banner dari `await fetchAdminBannersFromApi()` (loading state + error state jujur + *Coba Lagi*).
  - Seluruh aksi tambah/edit/toggle aktif/hapus banner wajib `await` ke `/admin/banners` (tampilkan toast error spesifik bila API menolak).

### 3. Customer Promo, Banner, & Checkout (`PromoV2View.vue`, `PromoDetailV2View.vue`, `V2HomeBannerCarousel.vue`, `HomeV2View.vue`, `MenuV2View.vue`, `CheckoutV2View.vue`)
- **`PromoV2View.vue`, `HomeV2View.vue`, `MenuV2View.vue`:** Muat promo aktif dari `await fetchPublicPromosFromApi()` (bukan `loadV2Promos()` lokal) & banner aktif dari `await fetchPublicBannersFromApi()`.
- **`V2HomeBannerCarousel.vue`:** Muat banner aktif dari `await fetchPublicBannersFromApi()` (sembunyi rapi bila kosong).
- **`PromoDetailV2View.vue`:** Muat detail banner dari `await fetchPublicBannerBySlugFromApi(slug)` (not-found state jujur bila 404).
- **`CheckoutV2View.vue`:**
  - Muat promo aktif dari `await fetchPublicPromosFromApi()`.
  - Panggil `evaluateCheckoutPromosViaApi(...)` (`POST /promotions/evaluate`) untuk mengevaluasi voucher & stacking diskon di server (dengan debounce/guard agar tidak spam request saat ketik, dan pastikan total & rincian diskon tampil akurat).

## Verifikasi Fase Live-4
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Jalankan juga `npm run lint && npm run build` di root (backend) untuk memastikan full-stack tetap hijau.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-23-frontend-live4-promos-banners-api.md`.
