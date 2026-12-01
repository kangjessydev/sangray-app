# Laporan Eksekusi `Fix-15` — Frontend Hardening (Gelombang 7 — P1)

- **Tanggal:** 2026-11-25
- **Peran:** `role-frontend`
- **Roadmap Acuan:** [2026-11-24-master-fix-roadmap.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-24-master-fix-roadmap.md)
- **Temuan Ditutup:** `F-M20` *(FE form banner)*, `F-M22`, `F-M24`, `F-M26`, `F-M27`, `F-M29` *(`AccountV2View`)*, `F-L09`
- **Status Akhir:** **SELESAI & TERVERIFIKASI** (`vue-tsc -b && vite build` lulus `exit 0`)

---

## 1. Ringkasan Perubahan Per Temuan

### 1.1 `F-M20` — Schema Mirroring Form Admin Banner (100% Kolom Backend)
- **Berkas diubah:**
  - [v2PromoStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2PromoStorage.ts#L45-L64), [L445-L515](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2PromoStorage.ts#L445-L515), [L1322-L1372](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2PromoStorage.ts#L1322-L1372)
  - [AdminBannerManagerSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/promos/AdminBannerManagerSection.vue)
- **Detail implementasi:**
  - Memperluas tipe `V2HomeBanner`, normalisasi `normalizeHomeBanner`, serta builder `buildAdminBannerPayload` & `buildAdminBannerPatchPayload` agar membawa 6 kolom skema penuh dari `src/modules/banners/banners.dto.ts`: `imageUrl`, `content`, `startsAt`, `endsAt`, `productIds`, `promotionIds`.
  - Melengkapi form tambah/edit di `AdminBannerManagerSection.vue`:
    - `imageUrl`: upload file gambar raster (PNG/JPG/WEBP) melalui `isAllowedRasterImageFile` & `compressImageToWebpDataUrl` (menolak SVG) + input URL `https://` / path lokal `/...` + preview `aspect-[16/7]` (`width="640" height="280"`, zero CLS) dan tombol hapus gambar.
    - `content`: textarea deskripsi/konten detail (`maxlength="20000"`).
    - `startsAt` & `endsAt`: input `datetime-local` opsional dengan konversi `isoToDatetimeLocal` saat hydrate edit, `datetimeLocalToIso` saat submit, dan validasi client `endsAt >= startsAt`.
    - `productIds` & `promotionIds`: multi-select produk katalog nyata dari `fetchAdminProducts()` (`@/utils/v2CatalogApi`) lengkap dengan filter pencarian, serta multi-select promo dari `props.promos`.
  - Menampilkan badge ringkas jadwal tayang serta jumlah produk & promo tertaut pada kartu daftar banner.

### 1.2 `F-M27` — Map Sheet Race Condition & Timer Cleanup
- **Berkas diubah:**
  - [V2AddressMapSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2AddressMapSheet.vue#L54-L298)
  - [location.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/location.ts#L138-L157)
- **Detail implementasi:**
  - Menambahkan `searchAbortController` dan `reverseAbortController` (`AbortController`) untuk setiap panggilan Nominatim (`searchAddressCoordinates` & `resolveAddress`) sehingga request lama otomatis dibatalkan saat user mengetik, menggeser pin, menutup sheet, atau komponen unmount.
  - Menangani respons `!res.ok` secara eksplisit dengan pesan error yang jelas pada `gpsFeedbackError` (tidak lagi *silent fail*).
  - Menyimpan ID timer `invalidateSizeTimer` (serta `searchDebounceTimer` & `reverseDebounceTimer`) dan membersihkan semuanya dengan `clearTimeout` pada `destroyMap()` (dipanggil saat sheet ditutup dan di `onBeforeUnmount`).

### 1.3 `F-M26` — Penghapusan Manipulasi History Mentah di Drawer
- **Berkas diubah:**
  - [V2OutletDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2OutletDrawer.vue#L78-L90)
  - [V2MenuFilterDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2MenuFilterDrawer.vue#L44-L55)
  - [V2ProfileQuickDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2ProfileQuickDrawer.vue#L33-L68)
  - [V2ShareMenuDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2ShareMenuDrawer.vue#L100-L120)
- **Detail implementasi:**
  - Menghapus seluruh manipulasi `window.history.pushState` / `window.history.back()` dan listener `popstate` manual yang berbenturan dengan state internal Vue Router.
  - Menggunakan penutupan reaktif bawaan `vaul-vue` (`Escape`, overlay click, drag-to-dismiss) ditambah `watch(() => route.fullPath, ...)` untuk menutup drawer secara bersih saat navigasi rute berubah.

### 1.4 `F-M29` — Sinkronisasi Pengaturan Operasional pada `AccountV2View.vue`
- **Berkas diubah:**
  - [AccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AccountV2View.vue#L33-L70)
- **Detail implementasi:**
  - Memanggil `fetchOperationalSettingsFromApi()` di `onMounted()` lalu menyegarkan `businessProfile` dan `storeOps` via `refreshOutletInfo()` dengan `.catch()` aman agar tidak memecahkan UI bila offline.

### 1.5 `F-M22` — Pencegahan Reverse Tabnabbing (`noopener,noreferrer`)
- **Berkas diubah:**
  - [AdminOrderDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue#L550)
  - [CourierV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierV2View.vue#L628-L639), [L673](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierV2View.vue#L673)
  - [V2ProfileQuickDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2ProfileQuickDrawer.vue#L57)
  - [V2ShareMenuDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2ShareMenuDrawer.vue#L83-L95)
- **Detail implementasi:**
  - Seluruh 11 pemanggilan `window.open(..., '_blank', ...)` di `frontend/src/` kini 100% menyertakan `'noopener,noreferrer'`.
  - Seluruh 6 elemen `<a target="_blank">` di `frontend/src/` diverifikasi sudah memiliki `rel="noopener noreferrer"`.

### 1.6 `F-M24` — Pembersihan Rute Legacy `/v2/...` & Perbaikan `InvoiceV2View.handleHeaderBack()`
- **Berkas diubah:**
  - [InvoiceV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/InvoiceV2View.vue#L257-L292)
  - [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue#L114-L120), [L408-L420](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue#L408-L420), [L531-L542](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue#L531-L542), [L1302](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue#L1302)
  - [AccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AccountV2View.vue#L340-L357)
  - [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue#L610-L628), [L808-L845](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue#L808-L845), [L1190](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue#L1190)
  - [CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L321), [L357](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L357), [L580](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L580), [L1111](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L1111), [L1476](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L1476)
  - [AdminOrderDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue#L183), [L202](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue#L202), [L564](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue#L564)
  - [AdminAccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountV2View.vue#L782)
  - [CourierV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierV2View.vue#L791-L838)
  - [NotificationsV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/NotificationsV2View.vue#L35-L41)
  - [V2QuickCartDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2QuickCartDrawer.vue#L48-L51)
  - [V2ProfileQuickDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2ProfileQuickDrawer.vue#L42-L52)
  - [V2ShareMenuDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2ShareMenuDrawer.vue#L43-L48)
- **Detail implementasi:**
  - Seluruh sisa navigasi `/v2/...` dan `/v2` di views & components dibersihkan ke rute kanonis pada `frontend/src/router/index.ts` (`/`, `/menu`, `/promo`, `/pesanan`, `/akun`, `/checkout`, `/pembayaran/:id`, `/tracking/:id`, `/invoice/:id`, `/admin`, `/admin/orders`, `/admin/promos`, `/admin/account`, `/login`).
  - `InvoiceV2View.handleHeaderBack()` kini mencocokkan `/checkout`, `/pembayaran`, `/pesanan`, `/orders` tanpa prefix `/v2/`.

### 1.7 `F-L09` — Mapper Kanonis Status Pembayaran (`refunded` & `partially_refunded`)
- **Berkas diubah:**
  - [adminOrderHelpers.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/adminOrderHelpers.ts#L258-L320)
  - [AdminOrderReceiptSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderReceiptSheet.vue#L9), [L91](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderReceiptSheet.vue#L91)
  - [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue#L557), [L1190-L1195](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue#L1190-L1195)
  - [AdminOrderDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue#L946-L953)
  - [AdminOrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrdersV2View.vue#L1319)
  - [CourierV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierV2View.vue#L1205)
- **Detail implementasi:**
  - Menambahkan helper kanonis `getPaymentStatusLabel` dan `getPaymentStatusBadgeClass` yang memetakan seluruh status pembayaran DB: `paid` (`LUNAS`), `refunded` (`DIKEMBALIKAN`), `partially_refunded` (`DIKEMBALIKAN SEBAGIAN`), `awaiting_verification` (`MENUNGGU VERIFIKASI`), `failed` (`GAGAL BAYAR`), serta `pending`/`unpaid` (`COD` untuk tunai, `BELUM BAYAR` untuk non-tunai).

---

## 2. Bukti Verifikasi

| Pemeriksaan | Perintah | Hasil |
|---|---|---|
| TypeScript & Production Build | `cd frontend && npm run build` (`vue-tsc -b && vite build`) | **PASS** (`exit 0`, built in 16.25s, 2451 modules transformed) |
| Audit `window.open` `noopener,noreferrer` | `grep -rn -A 4 "window.open(" frontend/src/` | **PASS** (11/11 pemanggilan menyertakan `'noopener,noreferrer'`) |
| Audit `<a target="_blank">` `rel` | `grep -rn -A 3 'target="_blank"' frontend/src/` | **PASS** (6/6 tautan memiliki `rel="noopener noreferrer"`) |
| Audit residu rute `/v2/` | `grep -rn "'/v2/"`, `grep -rn '"/v2/'`, `grep -rn "\`/v2/\|'/v2'\|\"/v2\"\|origin}/v2"` pada `views/` & `components/` | **PASS** (`0 matches`) |
| Audit manipulasi History di drawer | `grep -rn "history.pushState\|history.back" frontend/src/components/v2/` | **PASS** (`0 matches`) |
| Audit `AbortController` peta | `grep -rn "AbortController" frontend/src/components/v2/V2AddressMapSheet.vue` | **PASS** (`searchAbortController` & `reverseAbortController` aktif) |
| Audit status `refunded` / `partially_refunded` | `grep -rn "partially_refunded\|refunded\|getPaymentStatusLabel" ...` | **PASS** (terpasang di `adminOrderHelpers.ts`, `TrackingV2View.vue`, `AdminOrderReceiptSheet.vue`, `AdminOrderDetailV2View.vue`, `AdminOrdersV2View.vue`, `CourierV2View.vue`) |

---

## 3. Checklist SOP & Konvensi

- [x] **Schema Mirroring:** Form banner admin mencerminkan 100% kolom DTO backend (`createBannerSchema` / `updateBannerSchema`).
- [x] **Zero CLS & Tabular Numbers:** Preview gambar banner memiliki dimensi/rasio eksplisit (`aspect-[16/7]`, `width`/`height`); angka jadwal/jumlah memakai `tabular-nums`.
- [x] **Keamanan & A11y:** Seluruh `window.open` dan `<a target="_blank">` terlindungi `noopener,noreferrer`; gambar banner menolak SVG sebelum kompresi WebP; tombol form menggunakan `<button type="button">` dengan `focus-visible:ring-*`.
- [x] **CHANGELOG Discipline:** Perubahan & penghapusan dicatat di `CHANGELOG.md` bagian `[Unreleased]`.
