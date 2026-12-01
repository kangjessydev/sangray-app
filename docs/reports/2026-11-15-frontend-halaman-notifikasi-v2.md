# Laporan Peran Frontend: Halaman Notifikasi V2 (`/v2/notifikasi`)

- **Tanggal:** 2026-11-15
- **Peran:** `role-frontend`
- **Status:** Selesai & Terverifikasi Build

## 1. Ringkasan Pekerjaan

Membangun **Halaman Notifikasi V2 (`/v2/notifikasi`)** yang diselaraskan dengan arsitektur *Guest Checkout* Sangray (tanpa autentikasi pelanggan, poin member, maupun aplikasi iOS native), sekaligus menghubungkan ikon lonceng pada `V2Header.vue` secara langsung ke halaman notifikasi.

## 2. Perubahan yang Dilakukan

1. **`frontend/src/stores/notifications.ts`** *(Baru)*
   - Store Pinia `useNotificationStore` dengan persistensi status baca di `localStorage` (`sangray_notifications_v1`).
   - Menyediakan `unreadCount`, `orderUnreadCount`, `promoUnreadCount`, `markAsRead(id)`, dan `markAllAsRead()`.
   - Menggunakan notifikasi nyata untuk kategori `order` dan `promo` dengan tautan langsung ke `/v2/tracking`, `/v2/invoice`, `/v2/promo`, dan `/v2/pesanan`.

2. **`frontend/src/views/NotificationsV2View.vue`** *(Baru)*
   - Header sticky bersih `Kembali | Notifikasi` + tombol cepat `Tandai semua dibaca`.
   - Bar ringkasan jumlah *unread* + tombol `Tandai Dibaca Semua`.
   - Filter kategori horizontal (`Semua`, `Pesanan`, `Promo`).
   - Pengelompokan waktu (`Hari Ini` & `Kemarin & Sebelumnya`) beserta empty state.
   - Footer `Preferensi Notifikasi` yang mengarah ke `/v2/akun`.

3. **`frontend/src/router/index.ts` & `frontend/src/components/v2/V2Header.vue`**
   - Mendaftarkan rute `/v2/notifikasi` (`notifications-v2`).
   - Menghubungkan tombol lonceng di `V2Header.vue` ke `/v2/notifikasi` dan mengikat titik oranye ke `notificationStore.unreadCount > 0`.

## 3. Verifikasi & Bukti

- **Command:** `npm --prefix frontend run build` (`vue-tsc -b && vite build`)
- **Hasil (`task-8135`):**
  - Exit code: `0`
  - `✓ 2312 modules transformed.`
  - `✓ built in 16.23s`
  - `dist/assets/notifications-CP6x4_55.js` (`1.99 kB`), `dist/assets/NotificationsV2View-BZ353Xk9.js` (`11.46 kB`).
