# Laporan `role-frontend`: Fase Live-2B — Dashboard Admin & Halaman Pesanan Admin 100% PostgreSQL + Polling & Notifikasi Suara

- **Tanggal:** 2026-11-23
- **Peran:** `role-frontend`
- **Handoff Acuan:** [095b-asisten-to-frontend-live2b-admin-orders-dashboard-polling-sound.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/095b-asisten-to-frontend-live2b-admin-orders-dashboard-polling-sound.md)
- **Kontrak Backend Diverifikasi:**
  - [orders.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.module.ts) (`GET /admin/orders`, `PATCH /admin/orders/:id/status`, `GET /admin/orders/rating-summary`)
  - [orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts) (`updateOrderStatusSchema`: `status`, `note`, `cancellationReason`, `prepEstimateMinutes`, `completionNotes`, `gosendDriverNote`)
  - [orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts) (`listAdminOrders`, `updateOrderStatus`)
  - [payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts) & [payments.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.dto.ts) (`POST /admin/payments/:orderId/confirm` dengan `confirmPaymentSchema`)

---

## Ringkasan Perubahan

### 1. [AdminV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminV2View.vue)
- Menghapus seluruh ketergantungan pada `getStoredUserOrders()`, `loadV2Products()`, dan `subscribeV2OrdersUpdated()`.
- Mengganti `fetchDashboard()` menjadi fetch paralel (`Promise.allSettled`) langsung ke PostgreSQL API:
  - `GET /admin/orders` (`request<AdminOrderSummaryRow[]>('/admin/orders')`)
  - `fetchAdminProducts()` dari `@/utils/v2CatalogApi`
  - `fetchOperationalSettingsFromApi()` dari `@/utils/v2OperationalStorage`
  - `fetchAdminRatingSummaryFromApi()` dari `@/utils/v2OrderReviewStorage`
  - `fetchPromosAndBannersFromApi()` dari `@/utils/v2PromoStorage`
- Menghitung metrik *Perlu Disiapkan*, *Siap / Diantar*, *Pesanan Selesai*, *Omzet Selesai*, dan *Total Pesanan* 100% dari respons `GET /admin/orders` (selaras dengan `AdminOrdersV2View.vue`).
- Menambahkan skeleton loading zero-CLS pada 4 kartu ringkasan pesanan saat pemuatan awal dan banner error jujur (`role="alert"`) + tombol **Coba Lagi** bila API gagal (tanpa fallback ke `localStorage`).
- Menyinkronkan aksi toggle buka/tutup toko (`confirmToggleStore`) secara `async` ke `syncOperationalSettingsToApi()` dan menampilkan error toast jujur bila gagal menyinkronkan ke server.

### 2. [AdminOrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrdersV2View.vue)
- Menghapus pola `USE_ADMIN_ORDERS_DEMO` & import `DEMO_ADMIN_ORDERS`.
- Menyambungkan `fetchOrders()` ke `GET /admin/orders` saat `onMounted`, tombol refresh manual (`RefreshCw`), window `focus`, dan polling berkala setiap **12 detik** (`POLL_INTERVAL_MS = 12_000`, skip otomatis saat `document.visibilityState === 'hidden'`, dibersihkan penuh di `onUnmounted`).
- Menambahkan skeleton loading zero-CLS saat muat awal dan error state jujur + tombol **Coba Lagi** bila `GET /admin/orders` gagal.
- Menyambungkan seluruh mutasi pesanan ke endpoint PostgreSQL nyata (`await` berhasil sebelum memperbarui state/menutup BottomSheet, menampilkan toast error jujur bila gagal, serta mengirim prop `:confirm-loading`/`:loading` dan `:disabled` pada tombol aksi):
  - Konfirmasi pembayaran lunas → `POST /admin/payments/:orderId/confirm`
  - Tolak pembayaran / tolak pesanan masuk → `PATCH /admin/orders/:id/status` (`status: 'cancelled'`, `cancellationReason`, `note`)
  - Terima & Siapkan (`placed` → `preparing`) → `PATCH /admin/orders/:id/status` (`status: 'preparing'`, `prepEstimateMinutes`, `note`)
  - Mulai Siapkan (`confirmed` → `preparing`) & Selesai Disiapkan (`preparing` → `ready`) → `PATCH /admin/orders/:id/status`
  - Serah terima Pickup (`ready` → `completed`) → `PATCH /admin/orders/:id/status` (`status: 'completed'`, `completionNotes`, `note`)
  - GoSend Handover (`ready` → `delivering`) & Selesai (`delivering` → `completed`) → `PATCH /admin/orders/:id/status` (`gosendDriverNote`, `completionNotes`, `note`)
- Menambahkan mekanisme deteksi pesanan baru masuk (`knownOrderIds` + `hasSeededKnownOrders`):
  - Fetch awal hanya menyemai `knownOrderIds` (tidak membunyikan suara untuk pesanan lama saat halaman baru dibuka).
  - Pada fetch/polling berikutnya, bila muncul pesanan baru berstatus aktif (`awaiting_payment`, `placed`, `confirmed`):
    - Menyalakan efek glow sementara (20 detik, timer dibersihkan di `onUnmounted`),
    - Memanggil `playNotificationBeep()` bila `loadNotificationSettings().adminSoundEnabled === true`,
    - Menampilkan toast notifikasi pesanan baru,
    - Mengirim Browser Notification (`"Pesanan Baru Masuk"`) bila `loadNotificationSettings().pushEnabled === true` dan `Notification.permission === 'granted'`.
- Merapikan import ikon (`AlertCircle`, `RefreshCw`, `X`) serta rute navigasi kanonis (`/admin/orders/:id`, `/admin/account`).

---

## Bukti Verifikasi

1. **Type-Check & Production Build (`cd frontend && npm run build`):**
   - Perintah: `vue-tsc -b && vite build`
   - Hasil: **exit code 0** (`✓ built in 18.73s`)
   - Chunk terverifikasi: `AdminV2View-CRSPOsvz.js` (`17.52 kB`, gzip `5.52 kB`), `AdminOrdersV2View-CvMFacOY.js` (`34.39 kB`, gzip `9.81 kB`).

2. **Audit Grep Kebersihan `localStorage` & Demo:**
   - `grep -rn "getStoredUserOrders\|loadV2Products" frontend/src/views/AdminV2View.vue` → **0 kecocokan**
   - `grep -rn "USE_ADMIN_ORDERS_DEMO\|DEMO_ADMIN_ORDERS" frontend/src/views/AdminOrdersV2View.vue` → **0 kecocokan**

3. **Audit Grep Integrasi Live API, Polling, & Suara:**
   - `AdminV2View.vue:126` → `request<AdminOrderSummaryRow[]>('/admin/orders')`
   - `AdminV2View.vue:127` → `fetchAdminProducts()`
   - `AdminOrdersV2View.vue:58` → `const POLL_INTERVAL_MS = 12_000;`
   - `AdminOrdersV2View.vue:173` → `playNotificationBeep();`
   - `AdminOrdersV2View.vue:210` → `const rows = await request<any[]>('/admin/orders');`
   - `AdminOrdersV2View.vue:545` → `request<any>(\`/admin/orders/${encodeURIComponent(orderId)}/status\`, ...)`
   - `AdminOrdersV2View.vue:565` → `request<any>(\`/admin/payments/${encodeURIComponent(order.id)}/confirm\`, ...)`

4. **Checklist Standar Frontend (Vercel Web Interface Guidelines v1.0 & SOP Proyek):**
   - [x] Angka metrik, total, & harga menggunakan `tabular-nums`.
   - [x] Skeleton loading zero-CLS pada state muat awal kedua halaman.
   - [x] Tombol menggunakan `<button type="button">` dengan state `:disabled` saat loading/mutasi dan `:focus-visible`.
   - [x] `@media (prefers-reduced-motion: reduce)` dipertahankan pada `.new-order-glow`.
   - [x] `CHANGELOG.md` bagian `[Unreleased]` telah diperbarui.
