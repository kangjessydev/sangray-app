# Handoff 105: role-backend → role-frontend

- **Dari:** `role-backend`   **Untuk:** `role-frontend`
- **Tanggal:** 2026-11-25
- **Status:** `done`
- **Prioritas:** tinggi

## Masalah / kebutuhan
Backend **Fase 2B ADR-014** (In-App Notifications & Self-Hosted VAPID Web Push) telah siap dan lulus 152/152 tes. Selanjutnya `role-frontend` membangun antarmuka pelanggan, PWA Service Worker Web Push, dan panel Admin Broadcast + centang hybrid Promo/Banner (**Fase 2C**, dibagi 2 sub-fase sesuai *Phase-Gating*).

## Kontrak Endpoint Siap Pakai (rujukan: `docs/contract/api-specs.md` Bagian 11)
- **Publik (Guest):**
  - `GET /api/v1/notifications/public?since=<ISO>&category=promo|info`
  - `POST /api/v1/notifications/guest-orders` (`{ orders: [{ orderNumber, accessToken }] }`)
  - `GET /api/v1/notifications/vapid-public-key` → `{ enabled, publicKey }`
  - `POST /api/v1/notifications/push/subscribe` & `POST /api/v1/notifications/push/unsubscribe`
- **Admin & Kurir (Cookie `HttpOnly`):**
  - `GET /api/v1/admin/notifications` → `{ audience: 'admin'|'courier', unreadCount, items }`
  - `PATCH /api/v1/admin/notifications/:id/read` & `PATCH /api/v1/admin/notifications/read-all`
  - `GET /api/v1/admin/notifications/broadcasts` & `POST /api/v1/admin/notifications/broadcast`
  - `POST /api/v1/admin/notifications/push/subscribe` & `unsubscribe`
- **Hybrid Promo & Banner:** `sendNotification?: boolean` pada `POST/PATCH /api/v1/admin/promotions` & `POST/PATCH /api/v1/admin/banners`.

## Tindakan yang disarankan (Phase-Gated)
- **Sub-Fase 2C-1 (Customer 2-Tab Alfagift UI, Lonceng Header, & PWA Web Push):**
  1. Buat `frontend/src/utils/notificationsApi.ts` & perbarui `frontend/src/stores/notifications.ts` (simpan `firstSeenAt` & daftar `readIds` di `localStorage`, ambil `public` + `guest-orders` dari server).
  2. Aktifkan kembali tombol lonceng `/notifikasi` (dengan badge unread real) di `AppHeader.vue`.
  3. Perbarui `NotificationsView.vue` menjadi **2 tab ala Alfagift**: **Promo** (banner/gambar + link tujuan + pin badge) & **Info** (info aplikasi + update status transaksi pesanan guest), lengkap dengan **tombol opt-in ramah Web Push** (memenuhi klik eksplisit iOS 16.4+ PWA & Android).
  4. Tambahkan handler `push` & `notificationclick` pada Service Worker PWA (`frontend/public/sw-push.js` / registrasi SW) agar push tetap masuk saat web ditutup.
- **Sub-Fase 2C-2 (Admin Manual Broadcast, Centang Hybrid Promo/Banner, & Notifikasi Transaksi Admin/Kurir):**
  1. Tambahkan sheet **Broadcast Notifikasi Manual** (kategori Promo/Info, opsi **Pin**, gambar WebP opsional, `targetPath`, & riwayat broadcast) di Admin (`AdminAccountView.vue` / `AccountNotificationSection.vue`).
  2. Tambahkan centang opsional **"Kirim Notifikasi ke Pelanggan"** (`sendNotification`) pada `AdminPromoFormSheet.vue` & `AdminBannerFormSheet.vue` (default `false`).
  3. Tambahkan tombol opt-in Web Push transaksi + tampilan notifikasi transaksi di panel Admin/Kurir.

## Kriteria selesai
- `npm run verify:fe` lulus (`vue-tsc`, `vitest`, `vite build`), 0 `transition-all`, 0 data dummy, A11y lengkap.

## Disetujui user
menunggu
