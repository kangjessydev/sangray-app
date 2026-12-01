# Laporan Audit Tahap A4: Infrastruktur Frontend, Sisa V1, Animasi/Transisi, & Baseline Bundle

- **Tanggal:** 2026-11-21
- **Peran:** `role-inspektur` (Mode Audit Saja — Read-Only, 0 baris kode diubah)
- **Lingkup:** `frontend/src/router/index.ts`, `frontend/src/App.vue`, `frontend/src/stores/*`, `frontend/src/api/client.ts`, peta sisa V1 (`views/` & `components/`), pola animasi/transisi/`vaul-vue`, dan baseline build Vite (`npm run build`).
- **Acuan Standar Terbuka:** Vercel Web Interface Guidelines (Motion & A11y), OWASP ASVS (Client-Side Token Storage & Route Authorization), Vite/Rollup Code Splitting Best Practices.

---

## Ringkasan Kesehatan Kode

**Status: PERLU PERBAIKAN KRITIS (Sebelum Rilis & Sebelum Migrasi Tahap B/C)**

| Domain Audit | Status | Temuan Kunci |
| :--- | :---: | :--- |
| **1. Router & Shell (`router/index.ts`, `App.vue`)** | **KRITIS** | 5 view V1 raksasa di-import **eager** (menyeret `leaflet` & `reka-ui` ke main chunk); **0 route guard** untuk `/v2/admin/*` & `/v2/kurir`; **0 route 404 fallback**. |
| **2. Pinia Stores (`stores/*`)** | **KRITIS** | `auth.ts` belum siap `HttpOnly Cookie` (token JWT di `localStorage`); `notifications.ts` **100% mock hardcoded**; `location.ts` rentan bug `NaN` & unhandled `localStorage`; `cart.ts` rentan `RangeError` `BigInt`. |
| **3. Peta Migrasi V1 → V2** | **SIAP EKSEKUSI** | **15 file V1** (9 views + 6 komponen) 100% aman dihapus saat Tahap B. **3 file V1** (`AdminPaymentSettingsModal`, `AdminBannersModal`, `AppDrawer`) **MASIH DIPAKAI** oleh `AdminV2View.vue` — dilarang dihapus sebelum dimigrasi. |
| **4. Animasi, Transisi, & Baseline Bundle** | **PERLU PENYATUAN** | **56 instance** boilerplate `vaul-vue` di 20 file V2; **125 kemunculan `transition-all`**; main chunk `index-BczMLsf7.js` bengkak **658.69 kB (gzip 188.75 kB)** memicu Vite warning `> 500 kB`. |

---

## 1. Audit Router & Shell (`router/index.ts` & `App.vue`)

### 1.1 Eager Imports V1 yang Membengkakkan Main Entry Chunk
- **Bukti:** `frontend/src/router/index.ts:2-6`
  ```ts
  import HomeView from '../views/HomeView.vue';
  import CheckoutView from '../views/CheckoutView.vue';
  import TrackView from '../views/TrackView.vue';
  import AdminView from '../views/AdminView.vue';
  import CourierView from '../views/CourierView.vue';
  ```
- **Dampak:** Kelima view V1 berukuran total ~308 kB source code ini ikut ter-bundle langsung ke entry point utama (`index-BczMLsf7.js`), meskipun pengguna hanya mengakses `/v2`. Lebih parah lagi:
  - `CheckoutView.vue:9` melakukan eager `import L from 'leaflet'` → menarik seluruh library `leaflet` ke main chunk.
  - `HomeView.vue:7`, `AdminView.vue:6`, `CourierView.vue:6` meng-import `AppModal.vue` (`reka-ui`) → menarik modul `reka-ui` ke main chunk.
  - `AdminView.vue:8-10` meng-import 3 modal admin V1 sekaligus ke main chunk.
  - Sebaliknya, seluruh 23 route V2 (`router/index.ts:68-181`) dan 4 route V1 lainnya (`router/index.ts:28-36, 48-61`) sudah menggunakan lazy-loading `() => import(...)`.

### 1.2 Ketiadaan Route Guard untuk `/v2/admin/*` & `/v2/kurir` (KRITIS)
- **Bukti:** `frontend/src/router/index.ts:138-181` & hasil `grep -rn "router.beforeEach" frontend/src/` hanya menemukan `frontend/src/App.vue:150` (khusus animasi transisi).
- **Masalah:** Tidak ada navigation guard autentikasi/otorisasi (`meta: { requiresAuth: true, roles: ['ADMIN'] }`) di router. Siapa pun dapat langsung membuka `/v2/admin`, `/v2/admin/pesanan`, `/v2/admin/menu`, `/v2/admin/akun`, `/v2/admin/promos`, maupun `/v2/kurir` tanpa sesi login.
- **Dampak:** Komponen admin & kurir tetap ter-mount di browser, merender shell `V2StaffBottomNav`, dan menampilkan data lokal (`v2CatalogStorage`, `v2OperationalStorage`, `v2PromoStorage`) sebelum/tanpa verifikasi sesi server.

### 1.3 Ketiadaan 404 Catch-All Route & Inkonsistensi Penamaan Path
- **Bukti:** `frontend/src/router/index.ts:16-182`
- **Masalah:**
  - Tidak ada catch-all route `{ path: '/:pathMatch(.*)*', ... }`. URL yang tidak cocok merender `<main>` kosong di dalam shell `App.vue`.
  - Tidak ada route duplikat/bentrok eksplisit di antara 32 route, tetapi penamaan path V2 campur Bahasa Indonesia & Inggris: `/v2/admin/pesanan` vs `/v2/admin/orders/:id`, `/v2/admin/menu` vs `/v2/admin/products/new`, `/v2/promo` vs `/v2/admin/promos`.
  - `App.vue:86` mengecek `path.startsWith('/v2/courier')`, padahal route yang terdaftar di router adalah `/v2/kurir` (`router/index.ts:138`).

### 1.4 Evaluasi Shell `App.vue` & Koordinasi Navigasi / Floating Bar
- **Bukti:** `frontend/src/App.vue:4-9, 80-110, 133-163, 178-199`
- **Hal Baik:**
  - `V2BottomNav` (`App.vue:197`) dan `V2StaffBottomNav` (`App.vue:199`) dirender di shell berbasis `Set` route name (`V2_MAIN_TAB_NAMES`, `V2_STAFF_TAB_NAMES`) sehingga tidak berkedip saat pindah tab.
  - `V2FloatingOrderBar` sudah mendeteksi fokus input keyboard (`V2FloatingOrderBar.vue:40-71`) agar tidak menutupi field ketikan.
- **Temuan / Celah:**
  1. **Eager V1 Nav (`App.vue:4, 178`):** `BottomNav.vue` V1 di-import eager ke shell global.
  2. **Registrasi `router.beforeEach` di `<script setup>` (`App.vue:150-163`):** Tidak disimpan return unregister-nya (`onUnmounted`), berisiko menumpuk listener saat HMR/remount. Selain itu, navigasi antar dua sub-halaman V2 (misal `/v2/checkout` → `/v2/pembayaran/:id`) sama-sama memenuhi `isV2SubPage`, sehingga jatuh ke `page-fade` alih-alih `page-slide-left`.
  3. **Z-Index Collision (`z-40`):** `V2BottomNav.vue:24`, `V2StaffBottomNav.vue:24`, `V2FloatingCartBar.vue:42`, `V2FloatingOrderBar.vue:174`, dan `AppDrawer.vue:26` (`DrawerOverlay`) semuanya menggunakan `z-40`. Saat drawer terbuka, floating bar/bottom nav berpotensi menembus overlay tergantung urutan DOM.
  4. **Offset `V2FloatingOrderBar` (`App.vue:98-110`):** `hasFloatingCartForOrderBar` mengasumsikan semua route di `V2_FLOATING_CART_ROUTE_NAMES` (termasuk `orders-v2`, `promo-detail-v2`, `preorder-v2`) merender `V2FloatingCartBar` saat `cartStore.totalItemsCount > 0`. Perlu diverifikasi saat Tahap C agar tidak ada celah melayang (`bottom-[144px]`) di halaman yang tidak merender cart bar.

---

## 2. Audit Pinia Stores (`frontend/src/stores/`) & API Client

| Store / File | Tingkat Risiko | Temuan Konkret (`file:baris`) |
| :--- | :---: | :--- |
| **`auth.ts`** | **KRITIS** | 1. **Tidak Siap `HttpOnly Cookie` (`auth.ts:22-25, 28-29, 48`):** Token JWT disimpan di `localStorage` (`sangray_admin_token`) dan `isAuthenticated = computed(() => !!token.value)`. Jika backend pindah ke `HttpOnly Cookie`, `token` tidak bisa dibaca JS dan `isAuthenticated` akan selalu `false`.<br>2. **API Client belum kirim cookie (`api/client.ts:22-25`):** `fetch()` tidak menyertakan `credentials: 'include'`, sementara 12 file di `views/` & `components/` menempelkan `Authorization: Bearer ${authStore.token}` secara manual.<br>3. **Unhandled `localStorage` (`auth.ts:12, 22, 29, 32, 39, 41, 48-49`):** Tidak ada `try/catch` untuk `QuotaExceededError` / `SecurityError` (private browsing).<br>4. **No Schema Validation (`auth.ts:15`):** `JSON.parse(raw)` tidak memvalidasi apakah hasil berupa objek `AdminUser` valid (bisa mengembalikan `null`/`number`/`{}`). |
| **`notifications.ts`** | **KRITIS** | 1. **100% Mock Data Hardcoded (`notifications.ts:25-65`):** `DEFAULT_NOTIFICATIONS` menampilkan 3 notifikasi palsu (`#SNG-88219`, `#SNG-88142`, kode `NGOPIHEMAT`) ke setiap pengunjung baru, termasuk badge angka `2` di `V2Header.vue:19`.<br>2. **Crash jika `localStorage` berisi `"null"` (`notifications.ts:72, 83`):** `loadReadState()` mengembalikan `null` jika raw string adalah `"null"`, lalu `savedRead[item.id]` di baris 83 melempar `TypeError` saat inisialisasi store. |
| **`location.ts`** | **TINGGI** | 1. **Bug `NaN` dari `localStorage` korup (`location.ts:42-43, 48, 54, 69`):** `savedLat ? parseFloat(savedLat) : null` menghasilkan `NaN` jika storage rusak. Karena `NaN !== null`, `hasLocation` menjadi `true`, `straightLineDistanceKm` menjadi `"NaN"`, dan `isInCourierRange` menjadi `false` (memblokir pengiriman).<br>2. **Unhandled `localStorage` (`location.ts:38-40, 94-97, 117-118, 123, 146-148`):** Seluruh akses storage tanpa `try/catch`.<br>3. **Validasi koordinat absen (`location.ts:89-99`):** `setLocation` tidak memeriksa `Number.isFinite(lat/lng)`.<br>4. **Nominatim Direct Fetch (`location.ts:74-77`):** Tanpa `AbortController`/timeout, rawan hang atau rate-limit. |
| **`cart.ts`** | **SEDANG** | 1. **Bug `BigInt` crash (`cart.ts:14`):** `item.unitPrice * BigInt(item.quantity)` melempar `RangeError` jika `quantity` adalah `NaN`/float, atau `TypeError` jika `unitPrice` bukan `bigint`.<br>2. **Addon Comparison Order-Sensitive (`cart.ts:48-50`):** Membandingkan `selectedAddons` berdasarkan indeks array; urutan addon berbeda menghasilkan 2 baris item terpisah padahal identik.<br>3. **In-Memory Only (`cart.ts:6`):** Keranjang hilang saat reload browser. |
| **`guestProfile.ts`** | **RENDAH** | Sudah memakai `try/catch` pada seluruh operasi `localStorage` (`baris 32-42, 88-92, 106-110`). Edge case kecil: jika JSON korup mengisi `name`/`phone`/`address` bukan string, `.trim()` (`baris 49, 53, 57`) akan melempar `TypeError`. |
| **`toast.ts`** | **AMAN** | Manajemen `timers` via `Map` dan cleanup di `dismiss()` (`baris 27-36`) sudah rapi; batas maks 2 toast (`baris 44-47`). Tidak ada `localStorage` atau `BigInt`. |

---

## 3. Peta Migrasi V1 → V2 (Audit Kode Mati vs Dependensi Aktif V2)

Hasil penelusuran referensi `grep` pada seluruh `frontend/src/`:

### 3.1 File V1 yang 100% AMAN DIHAPUS saat Tahap B (Total: 15 File)

**A. Views V1 (9 file, ~429.9 kB source):**
1. `frontend/src/views/HomeView.vue` (64.8 kB)
2. `frontend/src/views/CheckoutView.vue` (86.9 kB) — *menghapus ini memutus eager import `leaflet` dari main chunk!*
3. `frontend/src/views/TrackView.vue` (25.8 kB)
4. `frontend/src/views/AdminView.vue` (91.9 kB)
5. `frontend/src/views/CourierView.vue` (38.5 kB)
6. `frontend/src/views/PreorderView.vue` (29.5 kB)
7. `frontend/src/views/PromoDetailView.vue` (27.5 kB)
8. `frontend/src/views/AdminOrderDetailView.vue` (34.9 kB)
9. `frontend/src/views/AdminProductFormView.vue` (30.2 kB)

*(Catatan: bersamaan dengan penghapusan route V1 di `router/index.ts:2-66` dan pengalihan `/` ke V2).*

**B. Komponen V1 (6 file, ~39.1 kB source):**
1. `frontend/src/components/BottomNav.vue` (3.8 kB) — *hapus import & tag di `App.vue:4, 178`*
2. `frontend/src/components/CartDrawer.vue` (10.0 kB) — hanya direferensikan oleh `HomeView`, `PreorderView`, `PromoDetailView`
3. `frontend/src/components/AdminPromotionsModal.vue` (19.8 kB) — hanya direferensikan oleh `AdminView` (sudah digantikan `AdminPromosV2View.vue`)
4. `frontend/src/components/ui/AppModal.vue` (2.0 kB) — hanya direferensikan oleh view V1 (menghapus ini juga memutus import langsung `reka-ui`)
5. `frontend/src/components/ui/AppBadge.vue` (1.2 kB) — **0 referensi di seluruh repo (sudah 100% kode mati)**
6. `frontend/src/components/ui/AppButton.vue` (2.3 kB) — **0 referensi di seluruh repo (sudah 100% kode mati)**

### 3.2 Komponen V1 yang MASIH DIIMPOR OLEH V2 — DILARANG DIHAPUS SEBELUM MIGRASI (3 File)

| File V1 | Diimpor Oleh | Aksi Wajib Sebelum Hapus |
| :--- | :--- | :--- |
| `frontend/src/components/AdminPaymentSettingsModal.vue` | `frontend/src/views/AdminV2View.vue:27, 446` | Migrasi ke komponen V2 (`<V2BottomSheet>`) atau integrasikan ke `AdminAccountV2View.vue` |
| `frontend/src/components/AdminBannersModal.vue` | `frontend/src/views/AdminV2View.vue:28, 447` | Migrasi ke komponen V2 (`<V2BottomSheet>`) atau `AdminPromosV2View.vue` |
| `frontend/src/components/ui/AppDrawer.vue` | `AdminPaymentSettingsModal.vue:4, 120` & `AdminBannersModal.vue:12, 272` | Baru aman dihapus setelah 2 modal di atas tidak lagi memakainya |

---

## 4. Audit Animasi, Transisi, Boilerplate `vaul-vue`, & Baseline Bundle

### 4.1 Boilerplate `vaul-vue` (Peluang `<V2BottomSheet>`)
- Total **56 instance `<DrawerRoot>`** tersebar di **20 file V2** (49 di 13 view V2 + 7 di `components/v2/`), mengulang struktur `DrawerRoot > DrawerPortal > DrawerOverlay > DrawerContent > handle bar > DrawerTitle > DrawerDescription`.
- Konsentrasi tertinggi:
  - `AdminProductFormV2View.vue`: **8 drawer**
  - `AdminAccountV2View.vue`: **8 drawer**
  - `AdminOrderDetailV2View.vue`: **6 drawer**
  - `AdminOrdersV2View.vue`: **5 drawer**
  - `CheckoutV2View.vue`: **4 drawer**
  - `AccountV2View.vue`: **4 drawer**
  - `InvoiceV2View.vue`: **3 drawer**
  - Sisanya 1–2 drawer di 13 file lainnya.
- **Rekomendasi:** Satukan ke satu primitive `<V2BottomSheet>` dengan standar `z-index` konsisten (`z-50` overlay, `z-[60]` content), handle bar, `aria-labelledby`, dan scroll lock.

### 4.2 Inkonsistensi Transisi, `@keyframes`, & Pelanggaran `transition-all`
1. **125 kemunculan `transition-all`** di `frontend/src/` (118+ di file V2; tertinggi: `AccountV2View.vue` 14x, `InvoiceV2View.vue` 12x, `TrackingV2View.vue` 11x, `NotificationsV2View.vue` 8x, `HomeV2View.vue` 8x, `V2MenuFilterDrawer.vue` 8x). Melanggar standar anti-slop motion karena memicu kalkulasi layout/paint yang tidak perlu — harus diganti ke properti spesifik (`transition-colors`, `transition-transform`, `transition-[opacity,transform]`).
2. **Transisi CSS terfragmentasi di 6 file berbeda:**
   - `App.vue:204-276`: `.page-fade-*` (0.2s/0.14s) & `.page-slide-left/right-*` (0.24s)
   - `TrackingV2View.vue:1252-1273`: `.v2-view-switch-*` (0.18s/0.2s, `translateY(8px)`)
   - `OrdersV2View.vue:1169-1190`: `.v2-tab-switch-*` (0.16s, `translateY(6px)`) — *duplikat fungsi dengan `v2-view-switch`*
   - `V2ToastContainer.vue:111-137`: `.v2-toast-*` (0.24s/0.16s)
   - `V2FloatingCartBar.vue:32-39` (`duration-200 ease-out translate-y-6`) vs `V2FloatingOrderBar.vue:163-170` (`cubic-bezier(0.16,1,0.3,1) translate-y-4`) — *kurva dan jarak berbeda untuk dua floating bar yang bertumpuk*
   - `@keyframes` tersebar: `newOrderGlow` (`AdminOrdersV2View.vue:1851`) dan `orderBarPulse` (`V2FloatingOrderBar.vue:271`).
3. **Peluang Penyatuan:** Ekstrak ke `frontend/src/styles/v2-transitions.css` (diimpor sekali di `style.css`) dengan token durasi/easing seragam (`--v2-ease-out: cubic-bezier(0.16, 1, 0.3, 1)`).
4. **Catatan Positif:** Proteksi `@media (prefers-reduced-motion: reduce)` sudah diterapkan secara global di `frontend/src/style.css:36-43` dan di blok `<style>` lokal.

### 4.3 Baseline Bundle Vite (`cd frontend && npm run build`)
- **Waktu Build:** `18.66s` (2367 modul ditransformasi; `vue-tsc -b` lulus 0 error)
- **Total Ukuran `dist/assets/`:** **1.9 MB** (59 file `.js` + 9 file `.css`)
- **Peringatan Vite:** `(!) Some chunks are larger than 500 kB after minification.`

| Chunk | Ukuran Raw | Gzip | Analisis Penyebab |
| :--- | ---: | ---: | :--- |
| **`index-BczMLsf7.js`** (Main Entry) | **658.69 kB** | **188.75 kB** | **5 view V1 eager** + `leaflet` (dari `CheckoutView`) + `reka-ui` (dari `AppModal`) + `BottomNav` V1 + tanpa `manualChunks` |
| **`index-vqeyVfUS.css`** (Main CSS) | **122.00 kB** | — | Tailwind CSS + **`@import "leaflet/dist/leaflet.css"` global di `style.css:1`** |
| `AdminProductFormV2View-BCHA3s4H.js` | 90.49 kB | 18.10 kB | God-View (134 kB source, 8 drawer `vaul-vue`) |
| `AdminMenuV2View-DPoCw8Li.js` | 66.93 kB | 21.64 kB | Mengandung `vue-draggable-plus` |
| `AdminAccountV2View-EsgnR8B7.js` | 64.38 kB | 12.48 kB | God-View (91.9 kB source, 8 drawer `vaul-vue`) |
| `AdminOrderDetailV2View-CIAehlSp.js` | 55.88 kB | 12.84 kB | God-View (76 kB source, 6 drawer `vaul-vue`) |
| `AdminOrdersV2View-BmZtSB3Y.js` | 55.31 kB | 12.60 kB | God-View (81 kB source, 5 drawer `vaul-vue`) |
| `CheckoutV2View-DA2w736w.js` | 51.79 kB | 13.46 kB | God-View (78 kB source, 4 drawer `vaul-vue`) |
| `ProductDetailV2View-BmQkZ1K3.js` | 43.54 kB | 11.43 kB | — |
| `CourierV2View-CK4wMDpf.js` | 40.18 kB | 11.10 kB | — |
| `TrackingV2View-g4Uh7Fsj.js` | 32.96 kB | 9.77 kB | — |
| `AdminPromosV2View-BrgTKeW7.js` | 32.23 kB | 8.30 kB | — |
| `MenuV2View-BeFtUUVu.js` | 31.26 kB | 9.04 kB | — |
| `InvoiceV2View-D0m5pIxp.js` | 29.39 kB | 8.04 kB | — |
| `OrdersV2View-CxY3hcSj.js` | 28.79 kB | 8.68 kB | — |
| `HomeV2View-BduRTj5-.js` | 28.66 kB | 7.70 kB | — |
| `PaymentV2View-ClhRv7Mp.js` | 28.02 kB | 8.81 kB | — |
| `AccountV2View-DU8mZ6Y6.js` | 27.44 kB | 6.55 kB | — |
| `V2AddressMapSheet-*.js` | 12.45 kB | 4.54 kB | *(Leaflet tidak masuk sini karena sudah terseret ke `index-*.js` oleh `CheckoutView`!)* |

**Catatan Penting `vite.config.ts`:** Saat ini `frontend/vite.config.ts:1-21` belum memiliki konfigurasi `build.rollupOptions.output.manualChunks`. Setelah 5 view V1 dihapus pada Tahap B dan `leaflet/dist/leaflet.css` dipindahkan ke `V2AddressMapSheet.vue`, `leaflet` otomatis keluar dari main chunk `index-*.js`, sehingga main chunk diperkirakan turun drastis dari **658.69 kB** menjadi **< 250 kB**.

---

## Rekomendasi Prioritas untuk Tahap B & C

1. **[Tahap B — Cleanup V1 & Route Guard]:**
   - Hapus 15 file V1 yang aman (9 views + 6 komponen) dan route V1 di `router/index.ts`.
   - Migrasi `AdminPaymentSettingsModal` & `AdminBannersModal` di `AdminV2View.vue` sebelum menghapus 3 file V1 tersisa.
   - Tambahkan route guard autentikasi + role (`ADMIN`/`COURIER`) untuk `/v2/admin/*` & `/v2/kurir` serta 404 catch-all route di `router/index.ts`.
   - Pindahkan `@import "leaflet/dist/leaflet.css"` dari `style.css:1` ke `V2AddressMapSheet.vue` dan tambahkan `manualChunks` di `vite.config.ts`.
2. **[Tahap B/C — Hardening Stores & Auth]:**
   - Siapkan `auth.ts` & `api/client.ts` (`credentials: 'include'`, state `user` berbasis `/auth/me` alih-alih `localStorage` token) untuk migrasi `HttpOnly Cookie`.
   - Ganti `notifications.ts` agar tidak lagi menampilkan 3 notifikasi mock hardcoded (`#SNG-88219`, `#SNG-88142`, `NGOPIHEMAT`).
   - Perbaiki bug `NaN` & `try/catch` `localStorage` di `location.ts`, `auth.ts`, `notifications.ts`, serta guard `BigInt` & perbandingan addon di `cart.ts`.
3. **[Tahap C — Penyatuan UI & Motion]:**
   - Buat `<V2BottomSheet>` untuk menggantikan 56 instance boilerplate `vaul-vue` dan rapikan hirarki `z-index` (`nav/floating: z-30/z-40`, `sheet overlay: z-50`, `sheet content: z-[60]`, `toast: z-[70]`).
   - Satukan transisi ke `v2-transitions.css` dan ganti 125 kemunculan `transition-all` ke properti spesifik.
