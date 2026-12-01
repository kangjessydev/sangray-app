# Handoff 013: role-asisten → role-frontend

- **Dari:** role-asisten   **Untuk:** role-frontend
- **Tanggal:** 2026-11-12
- **Status:** done
- **Prioritas:** tinggi

## Masalah / kebutuhan
Standarisasi sintaks komponen interaktif frontend (UI Component Kit) di `src/components/ui/` berbasis primitive `reka-ui` dan `vaul-vue` tanpa mengubah style visual, warna, maupun tata letak yang sudah ada. Tujuannya adalah agar pengembang tidak perlu lagi menulis ulang transisi manual, efek sentuh, dan styling dasar dari nol di setiap halaman.

## Bukti
1. Pembahasan dan kesepakatan strategi bersama user pada 2026-11-12.
2. Hasil audit inventarisasi `docs/reports/2026-11-12-inspektur-audit-sinkronisasi-checkout-bottomsheet.md`.
3. Ketersediaan library headless `reka-ui` dan `vaul-vue` di `frontend/node_modules/`.

## Tindakan yang disarankan
1. **Buat Komponen UI Fondasi di `frontend/src/components/ui/`:**
   - `AppModal.vue`: Dialog terpusat (centered modal) berbasis `reka-ui` (`DialogRoot`, `DialogPortal`, `DialogOverlay`, `DialogContent`, `DialogTitle`) dengan transisi zoom-in halus, backdrop blur, dan tombol tutup `X`.
   - `AppButton.vue`: Komponen tombol semantik dengan varian (`primary`, `secondary`, `outline`, `ghost`, `danger`) dan ukuran (`sm`, `md`, `lg`, `icon`), dilengkapi efek mikro-interaksi sentuhan alami (`active:scale-95`) dan cincin fokus aksesibel.
   - `AppBadge.vue`: Komponen badge status/tag seragam (`default`, `success`, `warning`, `outline`).
   - Pastikan `AppDrawer.vue` tetap menjadi standar bottom sheet.
2. **Penerapan Tanpa Mengubah Gaya Visual (Zero Visual Regression):**
   - Terapkan `<AppModal>` pada Modal Filter Kategori di `HomeView.vue`.
   - Pastikan seluruh warna tema hijau Sangray (`#1B5E3B`), font Plus Jakarta Sans, dan border `rounded-2xl` tetap 100% utuh persis seperti tampilan saat ini.
3. **Verifikasi:**
   - Jalankan `cd frontend && npm run build` (wajib lulus 0 TypeScript error).
   - Jalankan `npm test` backend (wajib 30/30 lulus).

## Di luar cakupan
- Dilarang mengganti warna tema atau memodifikasi layout yang sudah disetujui user.
- Dilarang mengubah skema database dan logika backend.

## Kriteria selesai
1. Komponen fondasi `AppModal.vue`, `AppButton.vue`, `AppBadge.vue` tersedia di `frontend/src/components/ui/`.
2. Modal Kategori di `HomeView.vue` menggunakan `<AppModal>` secara rapi.
3. Tampilan visual tidak mengalami perubahan/pergeseran (100% konsisten).
4. `npm run build` dan `npm test` lulus tanpa error.

## Disetujui user
ya (2026-11-12)
