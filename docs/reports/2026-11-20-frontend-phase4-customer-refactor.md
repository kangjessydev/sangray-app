# Laporan Fase 4 (`role-frontend`) — Refactor & Bugfix Halaman Customer Menggunakan `v2OrderHelper.ts`

- **Tanggal:** 2026-11-20
- **Peran:** `role-frontend`
- **Handoff Acuan:** [078-asisten-to-frontend-phase4-customer-refactor-and-bugfixes.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/078-asisten-to-frontend-phase4-customer-refactor-and-bugfixes.md)
- **Audit Acuan:** [2026-11-20-inspektur-phase1-adversarial-customer.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-20-inspektur-phase1-adversarial-customer.md)

---

## Ringkasan Perubahan (4 Berkas Customer)

### 1. [V2FloatingOrderBar.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2FloatingOrderBar.vue)
- Menghapus `switch (status)` manual dan menggantinya dengan `getV2OrderStatusMeta()` serta `getV2OrderEtaText()` dari `@/utils/v2OrderHelper`.
- Menghapus istilah `'Dikonfirmasi Kafe'` / `'Sedang Diracik'` dan mengganti ikon `Coffee` menjadi `UtensilsCrossed` agar netral *food-delivery*.
- Memperbaiki perhitungan total item agar `quantity: 0` tidak berubah menjadi `1`.
- Menambahkan pembersihan `focusOutTimer` pada `onUnmounted`.

### 2. [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue)
- Mengganti logika status, stepper, format tanggal, format addons, lookup localStorage, dan ETA dengan helper tunggal dari `@/utils/v2OrderHelper` (`getV2OrderStatusMeta`, `getV2OrderStepper`, `getV2OrderEtaText`, `safeFormatDateWib`, `formatV2OrderAddons`, `findStoredV2Order`, `hasSubmittedPaymentProof`, `normalizeOrderLookupKey`).
- Memisahkan banner `awaiting_payment`:
  - Belum upload bukti (`isAwaitingPaymentUnpaid`): menampilkan banner *"Menunggu Pembayaran"* dengan tombol CTA *"Bayar Sekarang"* menuju `/v2/pembayaran/:id`.
  - Sudah upload bukti (`isAwaitingPaymentVerification`): menampilkan banner *"Pembayaran sedang dicek kasir"*.
- Menambahkan `watch(() => [route.params.id, route.query.code, route.query.t], loadFromRoute)` dan validasi token saat `:id` diakses dengan query `?t=`.
- Menghapus `BigInt(...)` pada template diskon dengan `toSafeNumber(...)` + `formatRupiah(...)`.
- Menambahkan `handleReorderCancelled()` yang memeriksa ketersediaan produk di `loadV2Products()` dan `cartStore.canAddItem(...)`.
- Menyeragamkan istilah (`Disiapkan`, `Estimasi GoSend`, `Kurir Toko`, `Ambil Sendiri`, `Dapur`, `pesanan`), membersihkan timer di `onUnmounted`, dan memperbaiki `:key` item.

### 3. [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue)
- Menggunakan `hydrateStoredV2Order()`, `sortV2OrdersByNewest()`, `getV2OrderStatusMeta()`, `getV2OrderStepper()`, `getV2OrderEtaText()`, `safeFormatElapsedTime()`, dan `formatV2OrderAddons()`.
- Memastikan order `awaiting_payment` yang sudah mengunggah bukti bayar berstatus *"Menunggu Verifikasi Kasir"* (`step: 1`) dengan tombol CTA *"Lihat Status"* ke `/v2/tracking/:id` (bukan *"Bayar Sekarang"*).
- Mengganti seluruh `Number(...).toLocaleString('id-ID')` di template dan script dengan `formatRupiah(...)`.
- Memperbaiki `handleReorder(order)` agar memvalidasi item kosong, memeriksa status aktif/tersedia di `loadV2Products()`, menyalin `imageUrl`, memeriksa `cartStore.canAddItem(...)` (pemisahan `preorder` vs `regular`), serta hanya menampilkan toast sukses dan status `"Ditambahkan"` jika minimal 1 item berhasil ditambahkan.
- Menyeragamkan istilah (`Disiapkan`, `Dapur Sangray Soreang`, `Kurir Toko`, `Estimasi GoSend`, `menu`), membersihkan `reorderTimer` saat `onUnmounted`, dan memperbaiki `:key` item.

### 4. [InvoiceV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/InvoiceV2View.vue)
- **Menghapus kebocoran data demo:** menghapus `{ ...DEMO_INVOICE, ...parsed }` dan menggantinya dengan `findStoredV2Order(lookupKey)` sehingga order nyata tidak pernah tertimpa data dummy (`Rian Ramadhan`).
- Menggunakan `safeFormatDateWib()`, `formatV2OrderAddons()`, `getV2OrderEtaText()`, dan `toSafeNumber()` + `formatRupiah()` (menghapus `BigInt(...)` di template diskon).
- Menambahkan `watch` perubahan route, membersihkan `copyTimer` & `emailTimer` di `onUnmounted`, memperbaiki `:key` item, dan menyeragamkan `'Ambil Sendiri'`.

---

## Verifikasi
- **Perintah:** `cd frontend && npm run build` (`vue-tsc -b && vite build`)
- **Hasil:** Exit code `0` (`✓ 2367 modules transformed`, `✓ built in 17.12s`).
- **Ruang Lingkup Terjaga:** Tidak ada berkas Admin (`AdminOrdersV2View`, `AdminOrderDetailV2View`, `CourierV2View`) yang disentuh pada Fase 4 ini.
- **CHANGELOG:** Bagian `[Unreleased]` di [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) telah diperbarui.
