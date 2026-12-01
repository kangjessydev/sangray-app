# Laporan Pengerjaan — `role-frontend`: Tahap D4 (Bugfix Admin Audit A3 + Polish Akun & Riwayat)

- **Tanggal:** 2026-11-21
- **Peran:** `role-frontend`
- **Handoff Acuan:** [090-asisten-to-frontend-stage-d4-admin-bugfixes-account-orders-polish.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/090-asisten-to-frontend-stage-d4-admin-bugfixes-account-orders-polish.md)
- **Status:** Selesai & Terverifikasi (`npm run build` exit code 0, grep istilah terlarang 0 kecocokan)

---

## Ringkasan Perubahan

### 1. Dashboard Admin & Login Staf
- [AdminV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminV2View.vue):
  - Menghapus panggilan API V1 (`/operations/status`, `/admin/orders`, `/admin/operations/toggle-emergency`) dan auto-logout 401; membaca & menyimpan langsung dari storage V2 (`loadStoreOperations`, `trySaveStoreOperations`, `getStoredUserOrders`, `loadV2Products`, `loadV2Promos`) dengan `toSafeNumber()` aman dari `NaN` serta reaktif pada `sangray-v2-orders-updated`, `focus`, dan `storage`.
  - Menyeragamkan istilah: `'Ringkasan Pesanan'`, `'Kelola Pesanan'`, `'Perlu Disiapkan'`, `'Pesanan Selesai'`, `'Total N pesanan'`.
  - Mengganti `transition-all` pada 4 tombol Navigasi Cepat menjadi `transition-[transform,border-color] duration-150`.
- [StaffLoginV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/StaffLoginV2View.vue#L145):
  - Menyeragamkan `'Bar/Dapur'` → `'Dapur'`.

### 2. Katalog Storage & Form Produk Admin
- [v2CatalogStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2CatalogStorage.ts):
  - Menambahkan `resolveUniqueSlug()` untuk deduplikasi `slug` deterministik saat **edit** maupun **create** produk dan kategori (`p.id !== input.id`).
  - Membungkus `saveV2Categories`, `saveV2Products`, dan `saveV2FavoriteProductSlugs` dengan `safeLocalStorageSetItem` dari `v2OperationalStorage.ts`, serta menambahkan `upsertV2ProductSafe()` agar tidak melempar uncaught `QuotaExceededError`.
  - Menyeragamkan badge default `'BARISTA PICK'` → `'FAVORIT DAPUR'`.
- [productFormHelpers.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/productFormHelpers.ts#L19):
  - Menyeragamkan `BADGE_PRESETS`: `'BARISTA PICK'` → `'FAVORIT DAPUR'`.
- [ProductAddonGroupSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductAddonGroupSheet.vue#L234-L238):
  - Memblokir penyimpanan grup addon wajib (`minSelections >= 1`) bila `options.length === 0` dengan pesan toast error dan peringatan inline.
- [AdminProductFormV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminProductFormV2View.vue#L364-L370):
  - Validasi defensif grup addon wajib 0 opsi saat submit, beralih ke `upsertV2ProductSafe()`, dan menampilkan toast/banner error jujur saat `QuotaExceededError`.

### 3. Akun & Pengaturan Admin/Kurir
- [v2OperationalStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2OperationalStorage.ts):
  - Mengekspor `parseTimeToMinutes()`, menambahkan `isStartBeforeEndTime()`, dan menambahkan varian `trySaveStoreOperations`, `trySaveDeliveryOperations`, `trySaveBusinessProfile`, `trySavePaymentSettings` yang mengembalikan `{ ok, isQuotaExceeded, data }`.
- [AccountWeeklyScheduleSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountWeeklyScheduleSheet.vue#L36-L54):
  - Memvalidasi `openTime < closeTime` pada seluruh hari buka (baik saat menyimpan maupun saat menekan *Samakan jam hari buka*).
- [AccountDeliveryOperationsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountDeliveryOperationsSheet.vue#L46-L86):
  - Memvalidasi `startTime < endTime` pada jam aktif Kurir Kafe, Estimasi GoSend, dan Peak Hour dengan reset input DOM otomatis bila tidak valid.
  - Menyeragamkan label `'Estimasi GoSend'` dan `'Ambil Sendiri'`.
- [AccountPaymentChannelsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountPaymentChannelsSheet.vue#L54-L75):
  - Memblokir penyimpanan bila seluruh metode bayar dimatikan, bila QRIS aktif tanpa gambar QRIS, atau bila Transfer Bank aktif tanpa nama bank / nomor rekening / atas nama.
- [AdminAccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountV2View.vue):
  - Membatasi *Pratinjau Peran* (`canPreviewRoles`) hanya untuk akun login `ADMIN`.
  - Mencegah seluruh metode pengiriman/pengambilan dimatikan sekaligus di `toggleDeliveryFlag()`.
  - Menggunakan `trySave*` & `safeLocalStorageSetItem` di seluruh handler penyimpanan dengan toast error jujur saat `QuotaExceededError`.
  - Menyeragamkan ringkasan `'Estimasi GoSend'` dan `'Ambil Sendiri'`.

### 4. Akun Pelanggan & Riwayat Pesanan (Prioritas 3)
- [AccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AccountV2View.vue):
  - Membaca profil outlet, nomor WA CS, dan jam operasional hari ini secara dinamis dari `loadBusinessProfile()` & `loadStoreOperations()` (reaktif pada event `focus` & `storage`), menghapus WA `6281234567890` & jam `"16.00 – 22.00"` hardcode.
  - Mengganti `phaseNotice` + `setTimeout` manual dengan `useToastStore()`.
  - Menyeragamkan istilah: `'Pesanan & Promo'`, `'Pantau pesanan aktif & riwayat lokal'`, `'Catatan Pesanan Default'`, `'Hubungi CS Sangray'`, `'Rekomendasi Dapur'`.
- [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue#L499-L504):
  - Menambahkan `getOrderSavingsTotal()` (`productDiscountTotal + deliveryDiscount`) dan menampilkan badge hijau ringkas **`Hemat Rp X`** di sebelah total harga pada kartu riwayat pesanan selesai (`order.status === 'completed'`).

---

## Bukti Verifikasi

1. **TypeScript & Production Build (`cd frontend && npm run build`):**
   - `vue-tsc -b && vite build` → **exit code 0** (`✓ built in 19.59s`, 2.406 modules transformed).
   - Main bundle: `dist/assets/index-CyM9ox2X.js` (`231.77 kB`, gzip `80.57 kB`).
2. **Audit Istilah Terlarang (Grep):**
   - Pola: `Orderan|BARISTA PICK|Bar/Dapur|GoSend / Instant|Aktivitas Saya|Racikan Kopi|Halo Barista|Tanya Barista|seduhan` pada 12 file yang disentuh → **0 kecocokan** (`ZERO_MATCHES`).
3. **CHANGELOG:**
   - [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) telah diperbarui pada bagian `[Unreleased]` (`Dihapus & Alasan` dan `Diubah`).

---

## Checklist SOP
- [x] Membaca `role-frontend/SKILL.md`, `docs/conventions.md`, dan Handoff `090`.
- [x] Tidak ada panggilan API V1 / auto-logout 401 di `AdminV2View.vue`.
- [x] Proteksi `QuotaExceededError` di `v2CatalogStorage.ts`, `v2OperationalStorage.ts`, `AdminProductFormV2View.vue`, dan `AdminAccountV2View.vue`.
- [x] Build & TypeScript check hijau (`exit code 0`).
- [x] `CHANGELOG.md` dan laporan sesi diperbarui.
