# Laporan Eksekusi `Fix-16A` — Frontend A11y, Dead Demo/File Cleanup, Hardcode WA & `transition-all`

- **Tanggal:** 2026-11-25
- **Peran:** `role-simplifier`
- **Fase:** `Fix-16A` (Gelombang 8 — P1, *Behavior-Preserving Refactor*)
- **Temuan Ditutup:** `F-L08`, `F-L15`, `F-L16`, `F-L17`
- **Status:** **SELESAI & TERVERIFIKASI** (`vue-tsc -b && vite build` exit code `0`)

---

## 1. Ringkasan Perubahan

1. **`F-L08` — Hapus Dead Files, Dead Demo/Seed Code & Hardcode WA `6281234567890`:**
   - **2 Komponen Yatim Dihapus** (diverifikasi 0 referensi via `grep -rn` sebelum dihapus):
     - `frontend/src/components/v2/admin/account/AccountStaffProfileSheet.vue` (`129` baris)
     - `frontend/src/components/v2/admin/product-form/ProductReviewSection.vue` (`200` baris)
   - **Hardcode WA `6281234567890` Dibersihkan (6 ➔ 0):**
     - Menambahkan helper `formatOperationalWhatsappNumber()` di [v2OperationalStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2OperationalStorage.ts) dan mengosongkan `DEFAULT_BUSINESS_PROFILE.cashierWhatsapp` menjadi `''`.
     - Memperbarui [PaymentV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue) & [PaymentExpiredCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/payment/PaymentExpiredCard.vue) (`v-if="whatsappHelpUrl"`), [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue) (`v-if="whatsappCashierUrl"` & `v-if="whatsappSupportUrl"`), [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue) & [V2ProfileQuickDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2ProfileQuickDrawer.vue) (toast sopan bila nomor WA outlet belum dikonfigurasi), serta placeholder di [AccountBusinessProfileSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountBusinessProfileSheet.vue).
   - **Dead Demo & Seed Code Dihapus (diverifikasi 0 pemanggil via `grep -rn`):**
     - [v2CatalogStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2CatalogStorage.ts): Menghapus `V2_CATEGORIES_STORAGE_KEY`, `V2_PRODUCTS_STORAGE_KEY`, `USE_LOCAL_DEFAULT_CATALOG_SEEDS`, `NOW_ISO`, `DEFAULT_V2_CATEGORIES`, `DEFAULT_V2_PRODUCTS`, serta seluruh fungsi CRUD katalog `localStorage` yatim (`loadV2Categories`, `saveV2Categories`, `upsertV2Category`, `deleteV2Category`, `loadV2Products`, `saveV2Products`, `getV2ProductById`, `upsertV2ProductSafe`, `upsertV2Product`, `deleteV2Product`, `toggleV2ProductAvailability`). Seluruh tipe/interface aktif, `slugifyV2`, `createDefaultDrinkVariants`, `createDefaultDrinkAddonGroups`, dan penyimpanan favorit lokal tetap utuh.
     - [adminOrderHelpers.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/adminOrderHelpers.ts): Menghapus `DEMO_TRANSFER_PROOF_SVG` dan `DEMO_ADMIN_ORDERS` (0 pemanggil setelah cabang demo di `AdminOrderDetailV2View.vue` dibersihkan).
     - [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue): Menghapus `DEMO_ONGOING_ORDER`, `DEMO_HISTORY_ORDERS`, `USE_DEMO_ONGOING_FALLBACK`, dan `USE_DEMO_HISTORY_FALLBACK`.
     - [CourierV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierV2View.vue): Menghapus `USE_COURIER_DEMO_DATA`, `DEMO_COURIER_ORDERS`, cabang demo di `fetchCourierOrders`, dan banner mode demo.
     - [InvoiceV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/InvoiceV2View.vue): Menghapus `DEMO_INVOICE`, `USE_INVOICE_DEMO_FALLBACK`, dan cabang demo di `loadInvoice`.
     - [AdminOrderDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue): Menghapus impor `DEMO_ADMIN_ORDERS`, `USE_ADMIN_ORDER_DETAIL_DEMO`, dan cabang demo di `fetchOrderDetail`.

2. **`F-L15` — Aksesibilitas Keyboard Kartu Interaktif (`<article @click>`):**
   - Memperbarui seluruh 4 `<article @click>` interaktif (2 di [AdminOrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrdersV2View.vue) dan 2 di [NotificationsV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/NotificationsV2View.vue)) dengan `role="button"`, `tabindex="0"`, `@keydown.enter.self.prevent`, `@keydown.space.self.prevent` (menggunakan `.self` agar tidak menelan event tombol anak di dalam kartu), serta `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A32]/30`.

3. **`F-L16` — Indikator Fokus (`focus-visible`) pada Range Slider:**
   - Memperbarui seluruh 3 `<input type="range">` aktif pada [V2MenuFilterDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2MenuFilterDrawer.vue), [AccountDeliveryCoverageSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountDeliveryCoverageSheet.vue), dan [AccountDeliveryOperationsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountDeliveryOperationsSheet.vue) dari `outline-none` telanjang menjadi `outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A32] focus-visible:ring-offset-2`.

4. **`F-L17` — Eliminasi Seluruh `transition-all` (78 ➔ 0):**
   - Mengganti seluruh `78` kemunculan `transition-all` di 15 file (`AccountV2View.vue`, `TrackingV2View.vue`, `MenuV2View.vue`, `InvoiceV2View.vue`, `OrdersV2View.vue`, `ProductDetailV2View.vue`, `NotificationsV2View.vue`, `V2FulfillmentSwitcher.vue`, `V2QuickCartDrawer.vue`, `V2MenuFilterDrawer.vue`, `V2ProfileQuickDrawer.vue`, `V2BottomNav.vue`, `V2AddressMapSheet.vue`, `V2ShareMenuDrawer.vue`, `PaymentExpiredCard.vue`) menjadi utilitas transisi spesifik (`transition-colors`, `transition-[width]`, `transition-[background-color,border-color,box-shadow]`, `transition-[background-color,transform]`, `transition-[background-color,border-color,color,transform]`).

---

## 2. Perbandingan Metrik Sebelum vs Sesudah

### A. Jumlah Baris File Target (`wc -l`)

| File | Sebelum | Sesudah | Selisih |
|---|---:|---:|---:|
| `AccountStaffProfileSheet.vue` *(dihapus)* | 129 | 0 | **-129** |
| `ProductReviewSection.vue` *(dihapus)* | 200 | 0 | **-200** |
| `v2CatalogStorage.ts` | 1.058 | 335 | **-723** |
| `adminOrderHelpers.ts` | 959 | 461 | **-498** |
| `CourierV2View.vue` | 1.543 | 1.296 | **-247** |
| `OrdersV2View.vue` | 1.406 | 1.238 | **-168** |
| `InvoiceV2View.vue` | 994 | 912 | **-82** |
| `AdminOrderDetailV2View.vue` | 1.255 | 1.245 | **-10** |
| `v2OperationalStorage.ts` | 1.113 | 1.120 | +7 |
| `AdminOrdersV2View.vue` | 1.567 | 1.575 | +8 |
| `NotificationsV2View.vue` | 313 | 321 | +8 |
| `TrackingV2View.vue` | 1.367 | 1.375 | +8 |
| `PaymentV2View.vue` | 1.206 | 1.208 | +2 |
| `V2ProfileQuickDrawer.vue` | 260 | 271 | +11 |
| `AccountBusinessProfileSheet.vue` | 191 | 191 | 0 |
| `V2MenuFilterDrawer.vue` | 426 | 426 | 0 |
| `AccountDeliveryCoverageSheet.vue` | 188 | 188 | 0 |
| `AccountDeliveryOperationsSheet.vue` | 559 | 559 | 0 |
| **Total** | **14.734** | **12.721** | **-2.013 baris** |

### B. Metrik Audit & Ukuran Bundle Vite (`npm run build`)

| Metrik / Chunk | Sebelum | Sesudah | Perubahan |
|---|---:|---:|---:|
| `grep -rn "transition-all" frontend/src/` | 78 | **0** | **-78 (100% bersih)** |
| `grep -rn "6281234567890" frontend/src/` | 6 | **0** | **-6 (100% bersih)** |
| Dead component files (`AccountStaffProfileSheet`, `ProductReviewSection`) | 2 file | **0 file** | **-2 file** |
| `dist/assets/adminOrderHelpers-*.js` | 11.64 kB (gzip 3.86 kB) | **8.08 kB (gzip 3.06 kB)** | **-3.56 kB (-30,6%)** |
| `dist/assets/InvoiceV2View-*.js` | 52.94 kB (gzip 17.74 kB) | **52.16 kB (gzip 17.29 kB)** | **-0.78 kB** |
| `dist/assets/CourierV2View-*.js` | 38.17 kB (gzip 11.02 kB) | **37.88 kB (gzip 10.97 kB)** | **-0.29 kB** |
| `dist/assets/index-*.js` (main entry) | 240.53 kB (gzip 83.49 kB) | **240.53 kB (gzip 83.48 kB)** | Stabil (-0.01 kB gzip) |
| Build time (`vue-tsc -b && vite build`) | 16.11s (`exit 0`) | **15.73s (`exit 0`)** | **PASS (0 TS error)** |

---

## 3. Bukti Verifikasi

1. `cd /home/kangjessy/Documents/projects/sangray-app/frontend && npm run build`:
   - `vue-tsc -b && vite build` ➔ **exit code 0**, `✓ 2451 modules transformed`, `✓ built in 15.73s`.
2. `grep -rn "transition-all" frontend/src/ | wc -l`: **`0`**.
3. `grep -rn "6281234567890" frontend/src/ | wc -l`: **`0`**.
4. `ls frontend/src/components/v2/admin/account/AccountStaffProfileSheet.vue frontend/src/components/v2/admin/product-form/ProductReviewSection.vue`:
   - Keduanya mengembalikan `No such file or directory`.

---

## 4. Checklist SOP & Batas Wewenang
- [x] Baseline ukuran baris & bundle dicatat sebelum perubahan.
- [x] *Behavior-preserving*: 0 fitur baru ditambah, 0 kontrak API/DB diubah, 0 simbol aktif terhapus.
- [x] `CHANGELOG.md` (`[Unreleased]` ➔ `Dihapus & Alasan` & `Diubah`) diperbarui.
- [x] `docs/reports/2026-11-24-master-fix-roadmap.md` diperbarui (`Sub-batch 16A` ditandai `[DONE — 2026-11-25]`).
