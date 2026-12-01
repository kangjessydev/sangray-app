---
id: 081-asisten-to-simplifier-stage-b1-v1-to-v2-cutover
from: role-asisten
to: role-simplifier
status: done
date: 2026-11-21
---

# Handoff 081: Tahap B1 — Migrasi Penuh V1 → V2, Route Guard, 404 Fallback, & Penghapusan 18 File V1

## Konteks & Persetujuan User
Berdasarkan Audit Tahap A4 (`docs/reports/2026-11-21-inspektur-stage-a4-infra-v1-bundle.md`), user telah **menyetujui secara eksplisit** penghapusan 18 file V1 dan cutover rute utama ke V2 untuk membersihkan ~430 kB kode mati serta memangkas main bundle (`index-*.js`: baseline **658.69 kB** / gzip **188.75 kB**, `index-*.css`: baseline **122 kB**).

## Ruang Lingkup Tahap B1

### 1. Lepas 2 Modal V1 dari `frontend/src/views/AdminV2View.vue`
- Hapus import & mount `AdminPaymentSettingsModal.vue` dan `AdminBannersModal.vue` di `AdminV2View.vue`.
- Arahkan tombol pengaturan pembayaran ke `/admin/account` dan tombol promo/banner ke `/admin/promos`.

### 2. Cutover Rute Penuh V1 → V2 di `frontend/src/router/index.ts`
- Hapus seluruh import eager 5 view V1 (`HomeView`, `CheckoutView`, `TrackView`, `AdminView`, `CourierView`) dan seluruh rute V1.
- Pindahkan seluruh rute utama ke komponen V2 (100% lazy-loaded `() => import(...)`):
  - Customer: `/`, `/menu`, `/menu/:id`, `/promo`, `/promo/:slug`, `/preorder`, `/pesanan`, `/akun`, `/notifikasi`, `/checkout`, `/pembayaran/:id`, `/tracking/:id?`, `/invoice/:id?`, `/login`.
  - Admin & Kurir: `/admin`, `/admin/orders`, `/admin/orders/:id`, `/admin/menu`, `/admin/products/new`, `/admin/products/:id/edit`, `/admin/promos`, `/admin/account`, `/kurir`.
- **Kompatibilitas Link `/v2/*` Lama (Wajib):**
  - Tambahkan redirect `/v2` → `/` dan `/v2/:pathMatch(.*)*` → `/:pathMatch*` (pertahankan `query` dan `hash`!) sehingga seluruh `router.push('/v2/...')` yang masih ada di komponen V2 otomatis mengarah ke rute bersih tanpa 404.
- **Route Guard (`router.beforeEach`):**
  - Tambahkan `meta: { requiresStaff: true, allowedRoles: ['ADMIN'] }` pada rute `/admin` (kecuali `/admin/account` yang boleh `['ADMIN', 'COURIER']`), dan `meta: { requiresStaff: true, allowedRoles: ['ADMIN', 'COURIER'] }` pada `/kurir`.
  - Jika `!authStore.isAuthenticated` saat masuk rute `requiresStaff`, redirect ke `/login` dengan query `redirect`.
  - Jika role `COURIER` masuk rute khusus `ADMIN`, redirect ke `/kurir`.
- **404 Fallback:**
  - Buat komponen ringan `frontend/src/views/NotFoundV2View.vue` (desain Sangray V2, tombol kembali ke Beranda `/`) dan pasang di rute terakhir `/:pathMatch(.*)*`.

### 3. Rapikan Shell `frontend/src/App.vue` & Navigasi Bawah (`V2BottomNav.vue`, `V2StaffBottomNav.vue`)
- Di `App.vue`:
  - Hapus import & render `BottomNav` V1.
  - Perbarui `isV2SubPage` & visibilitas `V2FloatingOrderBar` agar bekerja pada rute bersih (`/`, `/menu`, `/admin`, `/kurir`, `/tracking`, `/pembayaran`, `/checkout`, `/invoice`, `/login`) menggunakan `route.name` / `route.meta` / path tanpa bergantung pada prefix `/v2`.
  - Pastikan `router.beforeEach` transisi di `App.vue` di-cleanup (`onUnmounted`) atau dipindahkan rapi.
- Di `V2BottomNav.vue` & `V2StaffBottomNav.vue`: perbarui path tab agar langsung mengarah ke rute bersih (`/`, `/menu`, `/promo`, `/pesanan`, `/akun`, `/admin`, `/admin/orders`, `/admin/menu`, `/kurir`, `/admin/account`) sehingga address bar langsung bersih tanpa redirect ekstra.

### 4. Hapus 18 File V1 (Sudah Disetujui Eksplisit User)
Pastikan terlebih dahulu tidak ada file lain di `frontend/src/` yang masih mengimpor 18 file ini (`grep`), lalu hapus:
- **9 Views V1:** `HomeView.vue`, `CheckoutView.vue`, `TrackView.vue`, `AdminView.vue`, `CourierView.vue`, `PreorderView.vue`, `PromoDetailView.vue`, `AdminOrderDetailView.vue`, `AdminProductFormView.vue`.
- **9 Komponen V1:** `BottomNav.vue`, `CartDrawer.vue`, `AdminPromotionsModal.vue`, `AdminPaymentSettingsModal.vue`, `AdminBannersModal.vue`, `ui/AppModal.vue`, `ui/AppDrawer.vue`, `ui/AppBadge.vue`, `ui/AppButton.vue`.

### 5. Optimasi `leaflet.css` (Jika Aman)
- Cek `frontend/src/style.css`: bila `leaflet/dist/leaflet.css` diimpor global, pindahkan import-nya hanya ke komponen peta yang memakainya (misal `V2LocationMapDrawer.vue` atau view yang mengimpor `leaflet`) agar CSS global mengecil dan peta tetap tampil normal.

## Kriteria Selesai & Laporan Metrik (Wajib `/role-simplifier`)
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0** serta tidak ada broken import.
- Laporkan perbandingan **Sebelum vs Sesudah**:
  - Ukuran `dist/assets/index-*.js` (sebelum: `658.69 kB` / gzip `188.75 kB`) & `index-*.css` (sebelum: `122 kB`).
  - Jumlah file & baris V1 yang dihapus.
- Perbarui `CHANGELOG.md` di bagian `[Unreleased]` -> `### Dihapus & Alasan` (daftar 18 file V1 + alasannya) dan `### Diubah`.
- Simpan laporan lengkap ke `docs/reports/2026-11-21-simplifier-stage-b1-v1-to-v2-cutover.md`.
