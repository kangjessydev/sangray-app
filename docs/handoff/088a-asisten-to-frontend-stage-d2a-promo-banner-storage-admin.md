---
id: 088a-asisten-to-frontend-stage-d2a-promo-banner-storage-admin
from: role-asisten
to: role-frontend
status: open
date: 2026-11-21
---

# Handoff 088a: Tahap D2A — Schema Detail Voucher, Manajemen Banner Beranda, & Proteksi Storage (`v2PromoStorage.ts` & `AdminPromosV2View.vue`)

## Konteks
Berdasarkan hasil Bedah GoFood (Prioritas 1) dan Audit Tahap A2/A3, promo & banner di sisi Customer selama ini masih terputus/hardcode, sementara `V2PromoRule` belum menyimpan masa berlaku (`validUntil`), syarat & ketentuan (`terms`), cara pakai (`howToUse`), dan data Banner Beranda.

Pada Tahap D2A ini, kita perbarui fondasi storage, kontrak, dan halaman Admin Promo (belum menyentuh `PromoV2View`/`HomeV2View` — itu bagian Tahap D2B).

## Ruang Lingkup Tahap D2A

### 1. `frontend/src/utils/v2PromoStorage.ts` & `docs/contract/v2-promo-syntax-contract.md`
- **Perluas `V2PromoRule` (dan catat di `v2-promo-syntax-contract.md`):**
  - `validUntil?: string | null` (tanggal ISO `YYYY-MM-DD`, opsional; bila kosong berarti *"Berlaku setiap hari"*).
  - `terms?: string` (Syarat & Ketentuan tambahan yang ditulis Admin, selain S&K otomatis yang dibentuk dari rule `minSubtotal`, `paymentMethods`, `deliveryTypes`, `isStackable`).
  - `howToUse?: string` (Cara Pakai opsional; bila kosong nanti UI menampilkan template default sesuai `kind`).
  - Isi nilai default yang realistis pada `DEFAULT_V2_PROMOS` (pastikan promo kedaluwarsa `validUntil < today` otomatis dianggap tidak aktif/tidak bisa dipakai saat evaluasi checkout!).
- **Selected Voucher Bridge (Promo/Beranda → Checkout):**
  - Tambahkan helper `saveSelectedCheckoutVoucherCode(code: string | null)` dan `getSelectedCheckoutVoucherCode(): string | null` menggunakan `localStorage` (`sangray_v2_selected_voucher_code`) + custom event `'sangray-v2-promos-updated'` agar saat user klik *"Pakai Voucher"* di halaman Promo/Beranda, kode voucher otomatis terbawa ke Checkout!
- **Manajemen Banner Beranda (`V2HomeBanner`):**
  - Tambahkan interface `V2HomeBanner`: `{ id, slug, badge, title, subtitle, ctaText, targetPath, theme: 'forest' | 'espresso' | 'sage', isActive, sortOrder, promoCode?: string | null }`.
  - Sediakan `DEFAULT_V2_HOME_BANNERS` (3 banner Sangray yang sekarang dipakai di `V2HomeBannerCarousel.vue`), `loadV2HomeBanners()`, `saveV2HomeBanners()`, `getActiveV2HomeBanners()`, dan `findV2HomeBannerBySlug(slug)`.
- **Proteksi `QuotaExceededError`:**
  - Gunakan `safeLocalStorageSetItem` dari `@/utils/v2OperationalStorage` (jangan swallow error diam-diam di `catch {}` — kembalikan `{ ok, isQuotaExceeded }` atau lempar error terkontrol agar Admin mendapat toast error jujur bila storage penuh).

### 2. `frontend/src/views/AdminPromosV2View.vue`
- **Form Promo (`validUntil`, `terms`, `howToUse`):**
  - Tambahkan input tanggal **Masa Berlaku (`validUntil`)**, textarea **Syarat & Ketentuan Tambahan (`terms`)**, dan textarea **Cara Pakai (`howToUse`)** pada form tambah/edit promo.
  - Perbaiki temuan Audit A3:
    - Tampilkan toast error bila `saveV2Promos` gagal (`QuotaExceededError`), jangan toast sukses palsu.
    - Tambahkan `aria-label` pada switch status promo (`Aktifkan/nonaktifkan promo ...`).
    - Perbaiki simulator agar tidak memaksa `1%` saat input kosong dan baca ongkir default dari `loadDeliveryOperations().cafeCourierFee` (bukan hardcode `10000`).
    - Seragamkan `'GoSend'` -> `'Estimasi GoSend'`.
- **Tab/Section Kelola Banner Beranda:**
  - Tambahkan tab/bagian **Banner Beranda** di `AdminPromosV2View.vue` (atau sub-komponen baru di `frontend/src/components/v2/admin/promos/AdminBannerManagerSection.vue` memakai `<V2BottomSheet>` agar `AdminPromosV2View.vue` tidak makin gemuk — patuhi aturan Anti God-View di `docs/conventions.md:51`!) yang memungkinkan Admin:
    - Melihat daftar banner beranda, toggle aktif/nonaktif, tambah/edit/hapus banner (badge, judul, subjudul, teks CTA, rute tujuan `/promo` | `/menu` | `/preorder` | `/promo/:slug`, tema warna).

## Verifikasi Tahap D2A
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-frontend-stage-d2a-promo-banner-admin.md`.
