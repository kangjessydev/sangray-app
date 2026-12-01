# Handoff 110: role-inspektur → role-frontend

- **Dari:** `role-inspektur`   **Untuk:** `role-frontend`
- **Tanggal:** 2026-11-26
- **Status:** `done`
- **Prioritas:** tinggi

## Masalah / kebutuhan
Hasil audit 52 berkas Vue Admin & Kurir ([2026-11-26-inspektur-admin-uiux-consistency-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-26-inspektur-admin-uiux-consistency-audit.md)) menemukan 4 variasi Topbar berbeda, drift warna primer `#1B5E3B` vs `#0F3822` & kanvas `#F7FAF8` vs `#F3F7F4`, 4 `<DrawerRoot>` mentah di luar `<BottomSheet>`, serta 5 celah A11y/CLS minor.

## Rencana Penyelarasan (Phase-Gated 3 Fase)
- **Fase U1:** Buat komponen bersama `frontend/src/components/StaffPageHeader.vue` (serasi 100% dengan `AppHeader.vue` pelanggan: `bg-[#F3F7F4]/95`, `border-[#DFE7E1]`, `z-30`, ikon bulat `#E5ECE7` atau tombol Kembali), terapkan ke seluruh 8 halaman Admin & Kurir, dan samakan kanvas `AdminView.vue` ke `bg-[#F3F7F4]`.
- **Fase U2:** Samakan `#1B5E3B` → `#0F3822` + tambah `<label for>` di 4 sheet Metode Pengiriman/Pembayaran, perbaiki `focus-visible:ring-2` pada 2 input slug (`AdminMenuView.vue:1019`, `ProductIdentitySection.vue:265`), dan tambah `width`/`height` pada 3 `<img>` bukti bayar (`AdminOrderPaymentVerifySheet`, `AdminPaymentProofLightbox`, `AdminOrderDetailBillingCard`).
- **Fase U3:** Migrasikan 4 `<DrawerRoot>` mentah (`AdminMenuView.vue` x2, `CourierCompleteSheet.vue`, `CourierWhatsAppSheet.vue`) ke wrapper standar `<BottomSheet>`.

## Kriteria selesai
- Seluruh 8 halaman Admin & Kurir menggunakan `<StaffPageHeader>` seragam dan kanvas `bg-[#F3F7F4]`.
- `0` `#1B5E3B` pada tombol/ring primer, `0` `<DrawerRoot>` mentah di luar `BottomSheet.vue`, `0` `outline-none` tanpa `ring-`.
- `npm run verify:fe` lulus (`vue-tsc`, `vitest`, `vite build`).

## Disetujui user
ya (2026-11-26)
