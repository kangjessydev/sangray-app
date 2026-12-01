# Laporan Tahap B1: Cutover Penuh V1 → V2, Route Guard, 404 Fallback, & Penghapusan 18 File V1

- **Tanggal:** 2026-11-21
- **Peran:** `role-simplifier`
- **Dasar Tugas:** [081-asisten-to-simplifier-stage-b1-v1-to-v2-cutover.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/081-asisten-to-simplifier-stage-b1-v1-to-v2-cutover.md) & [2026-11-21-inspektur-stage-a4-infra-v1-bundle.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-21-inspektur-stage-a4-infra-v1-bundle.md)
- **Status Build:** **HIJAU** (`cd frontend && npm run build` → `vue-tsc -b && vite build` exit code `0`, 0 error, 0 Vite `> 500 kB` warning)

---

## 1. Perbandingan Metrik Sebelum vs Sesudah

| Metrik | Sebelum (Baseline A4) | Sesudah (Tahap B1) | Perubahan |
| :--- | ---: | ---: | ---: |
| **Main Entry JS (`dist/assets/index-*.js`)** | `658.69 kB` | `225.91 kB` | **-432.78 kB (-65.7%)** |
| **Main Entry JS (Gzip)** | `188.75 kB` | `78.64 kB` | **-110.11 kB (-58.3%)** |
| **Main Global CSS (`dist/assets/index-*.css`)** | `122.00 kB` | `81.49 kB` (gzip `13.34 kB`) | **-40.51 kB (-33.2%)** |
| **Lazy Map Chunk (`V2AddressMapSheet`)** | `12.45 kB` JS *(leaflet terseret ke main)* | `165.21 kB` JS (gzip `48.92 kB`) + `15.04 kB` CSS (gzip `6.38 kB`) | Leaflet 100% lazy-loaded |
| **Total `dist/assets/`** | `1.9 MB` | `1.7 MB` | **-0.2 MB** |
| **Vite Chunk Warning (`> 500 kB`)** | 1 warning | **0 warning** | Terselesaikan |
| **Waktu Build (`vite build`)** | `18.66s` (2367 modul) | `16.25s` (2336 modul) | **-2.41s (-31 modul)** |
| **File V1 Dihapus** | 18 file (`12.103` baris) | **0 file V1 tersisa** | **-18 file / -12.103 baris** |

---

## 2. Ringkasan Perubahan Kode

### 2.1 Pelepasan 2 Modal V1 dari `AdminV2View.vue`
- [AdminV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminV2View.vue):
  - Menghapus import & mount `AdminPaymentSettingsModal.vue` dan `AdminBannersModal.vue` beserta state `isPaymentModalOpen` & `isBannersModalOpen`.
  - Mengarahkan tombol **Metode Pembayaran** ke `/admin/account` dan tombol **Promo & Voucher** serta **Banner Beranda** ke `/admin/promos`.
  - Memperbarui tautan navigasi cepat ke rute bersih (`/admin/orders`, `/admin/menu`, `/kurir`, `/admin/account`, `/login`).

### 2.2 Cutover Rute Penuh V1 → V2, Route Guard, & 404 Fallback
- [router/index.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/router/index.ts):
  - Menghapus seluruh 5 eager import view V1 dan seluruh rute V1.
  - Memindahkan seluruh rute utama ke komponen V2 (`100%` lazy-loaded `() => import(...)`):
    - **Customer:** `/`, `/menu`, `/menu/:slug` *(dipertahankan `:slug` sesuai `ProductDetailV2View.vue:68`)*, `/promo`, `/promo/:slug`, `/preorder`, `/pesanan`, `/akun`, `/notifikasi`, `/checkout`, `/pembayaran/:id`, `/tracking/:id?`, `/invoice/:id?`, `/login`.
    - **Admin & Kurir:** `/admin`, `/admin/orders`, `/admin/orders/:id`, `/admin/menu`, `/admin/products/new`, `/admin/products/:id/edit`, `/admin/promos`, `/admin/account`, `/kurir`.
  - **Kompatibilitas Link Lama:** Menambahkan redirect `/v2 → /`, `/v2/admin/pesanan → /admin/orders`, `/v2/admin/akun → /admin/account`, `/v2/:pathMatch(.*)* → /:pathMatch*`, serta alias `/admin/pesanan → /admin/orders`, `/admin/akun → /admin/account`, `/track → /tracking`, `/courier → /kurir` — semuanya mempertahankan `query` dan `hash`.
  - **Route Guard (`router.beforeEach`):** Menambahkan `meta: { requiresStaff: true, allowedRoles }` (`['ADMIN']` untuk rute admin, `['ADMIN', 'COURIER']` untuk `/admin/account` & `/kurir`). Pengunjung belum login diarahkan ke `/login?redirect=<fullPath>`; role `COURIER` yang mengakses rute khusus `ADMIN` diarahkan ke `/kurir`.
  - **404 Fallback:** Memasang rute catch-all `/:pathMatch(.*)*` ke [NotFoundV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/NotFoundV2View.vue) (chunk `2.48 kB` / gzip `1.20 kB`).

### 2.3 Pembersihan Shell `App.vue` & Navigasi Bawah V2
- [App.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/App.vue):
  - Menghapus import & render `BottomNav` V1.
  - Memperbarui `isFloatingOrderBarAllowedRoute` (berbasis `route.meta.requiresStaff`, `FLOATING_ORDER_BAR_HIDDEN_ROUTE_NAMES`, dan path bersih) serta `isV2SubPage` agar bekerja pada rute bersih tanpa prefix `/v2`.
  - Menyimpan unregister `removeTransitionGuard = router.beforeEach(...)` dan memanggilnya di `onUnmounted()`.
- [V2BottomNav.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2BottomNav.vue) & [V2StaffBottomNav.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2StaffBottomNav.vue):
  - Memperbarui seluruh path tab langsung ke rute bersih (`/`, `/menu`, `/promo`, `/pesanan`, `/akun`, `/admin`, `/admin/orders`, `/admin/menu`, `/kurir`, `/admin/account`).

### 2.4 Optimasi `leaflet.css`
- [style.css](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/style.css): Menghapus `@import "leaflet/dist/leaflet.css";` global.
- [V2AddressMapSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2AddressMapSheet.vue): Menambahkan `import 'leaflet/dist/leaflet.css';` di samping `import L from 'leaflet';` (satu-satunya komponen V2 yang memakai `leaflet`, diverifikasi via `grep -rn "leaflet" src/`).

### 2.5 Daftar 18 File V1 yang Dihapus (Total 12.103 Baris)
Verifikasi `grep` sebelum penghapusan mengonfirmasi **0 referensi** di luar ke-18 file tersebut.

| Kategori | File | Baris |
| :--- | :--- | ---: |
| View V1 | `frontend/src/views/HomeView.vue` | 1.499 |
| View V1 | `frontend/src/views/CheckoutView.vue` | 2.085 |
| View V1 | `frontend/src/views/TrackView.vue` | 617 |
| View V1 | `frontend/src/views/AdminView.vue` | 2.082 |
| View V1 | `frontend/src/views/CourierView.vue` | 890 |
| View V1 | `frontend/src/views/PreorderView.vue` | 729 |
| View V1 | `frontend/src/views/PromoDetailView.vue` | 714 |
| View V1 | `frontend/src/views/AdminOrderDetailView.vue` | 790 |
| View V1 | `frontend/src/views/AdminProductFormView.vue` | 751 |
| Komponen V1 | `frontend/src/components/BottomNav.vue` | 120 |
| Komponen V1 | `frontend/src/components/CartDrawer.vue` | 258 |
| Komponen V1 | `frontend/src/components/AdminPromotionsModal.vue` | 487 |
| Komponen V1 | `frontend/src/components/AdminPaymentSettingsModal.vue` | 263 |
| Komponen V1 | `frontend/src/components/AdminBannersModal.vue` | 601 |
| Komponen UI V1 | `frontend/src/components/ui/AppModal.vue` | 62 |
| Komponen UI V1 | `frontend/src/components/ui/AppDrawer.vue` | 43 |
| Komponen UI V1 | `frontend/src/components/ui/AppBadge.vue` | 43 |
| Komponen UI V1 | `frontend/src/components/ui/AppButton.vue` | 69 |
| **Total** | **18 file (+ folder kosong `components/ui/`)** | **12.103** |

---

## 3. Bukti Verifikasi & Checklist SOP

- [x] **Grep bebas referensi V1:** `grep -rnE ... src/` sebelum penghapusan mengembalikan `CLEAN: 0 references found outside the 18 V1 files`.
- [x] **Grep penggunaan `leaflet`:** Hanya `V2AddressMapSheet.vue` yang mengimpor `leaflet` setelah `CheckoutView.vue` dihapus.
- [x] **TypeScript & Production Build:** `cd frontend && npm run build` (`vue-tsc -b && vite build`) selesai dengan **exit code 0** (`✓ built in 16.25s`, 0 error, 0 chunk size warning).
- [x] **Disiplin `CHANGELOG.md`:** Diperbarui pada `[Unreleased]` bagian `### Dihapus & Alasan`, `### Diubah`, dan `### Ditambahkan`.
- [x] **Log Penyimpangan:** Tidak ada penyimpangan dari ruang lingkup Handoff 081. Catatan teknis: parameter rute detail produk dipertahankan `:slug` (`/menu/:slug`) mengikuti implementasi aktif `ProductDetailV2View.vue:68` (`route.params.slug`), dan alias redirect `/admin/pesanan → /admin/orders` serta `/admin/akun → /admin/account` ditambahkan agar seluruh link internal V2 lama tetap berfungsi mulus.
