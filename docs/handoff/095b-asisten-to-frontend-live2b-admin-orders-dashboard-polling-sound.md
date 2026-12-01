---
id: 095b-asisten-to-frontend-live2b-admin-orders-dashboard-polling-sound
from: role-asisten
to: role-frontend
status: open
date: 2026-11-23
---

# Handoff 095b: Fase Live-2B — Dashboard Admin & Halaman Pesanan Admin 100% PostgreSQL + Polling & Notifikasi Suara

## Konteks
Fase Live-2A telah menyambungkan seluruh alur Customer Transaksi (`CheckoutV2View`, `PaymentV2View`, `TrackingV2View`, `OrdersV2View`) ke PostgreSQL API.
Berdasarkan Audit Storage vs DB (`2026-11-22-inspektur-storage-vs-db-and-testing-audit.md`), penyebab **Temuan #5** (*Dashboard Admin `1`, Halaman Pesanan Admin `0`, tanpa suara notif*) adalah:
- `AdminV2View.vue` membaca `getStoredUserOrders()` & `loadV2Products()` dari `localStorage`.
- `AdminOrdersV2View.vue` tidak pernah memanggil `GET /admin/orders`, tidak memiliki polling, dan tidak pernah mengimpor/memanggil `playNotificationBeep()`.

Pada Fase Live-2B ini, kita sambungkan penuh `AdminV2View.vue` dan `AdminOrdersV2View.vue` ke PostgreSQL API dan mengaktifkan polling + notifikasi suara pesanan baru.

## Endpoint Backend Aktual (via `request()` di `@/api/client` — `credentials: 'include'`)
Baca `src/modules/orders/orders.module.ts`, `orders.dto.ts`, dan `src/modules/payments/payments.module.ts` terlebih dahulu untuk memastikan bentuk response & payload 100% cocok:
- `GET /admin/orders` (mengembalikan daftar pesanan lengkap dengan `items`, `delivery`, `payment`, `statusHistories`)
- `GET /admin/orders/rating-summary` (sudah dipakai di `AdminV2View.vue`)
- `PATCH /admin/orders/:id/status` (`{ status, prepEstimateMinutes?, cancellationReason?, completionNotes?, gosendDriverNote? }`)
- `POST /admin/payments/:orderId/confirm` (konfirmasi pembayaran lunas)
- `fetchAdminProducts()` dari `@/utils/v2CatalogApi`
- `fetchOperationalSettingsFromApi()` / `syncOperationalSettingsToApi()` dari `@/utils/v2OperationalStorage`

## Ruang Lingkup Fase Live-2B (2 File)

### 1. `frontend/src/views/AdminV2View.vue`
- Ganti pembacaan `getStoredUserOrders()` & `loadV2Products()` (`localStorage`) dengan fetch nyata ke **`GET /admin/orders`** dan **`fetchAdminProducts()`** (plus `fetchOperationalSettingsFromApi()` untuk status toko & `fetchAdminRatingSummaryFromApi()` yang sudah ada).
- Tampilkan loading/error state jujur bila API gagal (jangan fallback diam-diam ke `localStorage` order!).
- Pastikan angka *Perlu Disiapkan*, *Siap / Diantar*, *Pesanan Selesai*, *Omzet Selesai*, & *Total Pesanan* dihitung 100% dari data `GET /admin/orders` PostgreSQL (sehingga selalu identik dengan `AdminOrdersV2View.vue`!).

### 2. `frontend/src/views/AdminOrdersV2View.vue`
- **Fetch Live dari PostgreSQL (`fetchOrders`):**
  - Panggil `GET /admin/orders` saat `onMounted`, tombol refresh manual, dan window `focus` (dengan loading skeleton & error state jujur + tombol *Coba Lagi*).
  - Hapus pola `USE_ADMIN_ORDERS_DEMO` in-memory kosong tanpa fetch; pastikan seluruh mutasi:
    - Konfirmasi bayar lunas → `POST /admin/payments/:orderId/confirm`
    - Terima & Siapkan (`preparing` + `prepEstimateMinutes`), Siap (`ready`), Diantar (`delivering`), Selesai (`completed` + `completionNotes`), Serah Terima/Selesai GoSend (`gosendDriverNote`), Batalkan (`cancelled` + `cancellationReason`) → `PATCH /admin/orders/:id/status`
    - **Wajib `await` API berhasil** (tampilkan toast error jujur bila gagal, jangan hanya mengubah state lokal!). Setelah berhasil, refresh dari server / perbarui item dari response server.
- **Polling & Notifikasi Suara Pesanan Baru (`playNotificationBeep`):**
  - Tambahkan polling berkala setiap **12 detik** (`setInterval`, skip saat `document.visibilityState === 'hidden'`, wajib dibersihkan di `onUnmounted`).
  - Lacak `knownOrderIds` (`Set<string>`): setelah fetch pertama selesai (jangan bunyi untuk order lama saat halaman baru dibuka!), jika pada fetch/polling berikutnya ditemukan order baru berstatus aktif (`awaiting_payment`, `placed`, `confirmed`):
    - Tandai highlight/glow sementara untuk order baru tersebut,
    - Jika `loadNotificationSettings().adminSoundEnabled` bernilai `true`, panggil **`playNotificationBeep()`** dari `@/utils/v2OperationalStorage`!
    - Jika `loadNotificationSettings().pushEnabled` bernilai `true` dan `Notification.permission === 'granted'`, kirim Browser Notification ringkas (`"Pesanan Baru Masuk"`, `#orderNumber`).

## Verifikasi Fase Live-2B
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Pastikan `grep -rn "getStoredUserOrders\|loadV2Products" frontend/src/views/AdminV2View.vue` menghasilkan **0 kecocokan**.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-23-frontend-live2b-admin-orders-polling-sound.md`.
