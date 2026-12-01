# Laporan: role-frontend — Lonceng Header, UI 2-Tab Alfagift, & Web Push PWA Guest (Sub-Fase 2C-1 ADR-014)

- **Tanggal:** 2026-11-26   **Brief/handoff terkait:** [105-backend-to-frontend-adr014-notifications-ui-push.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/105-backend-to-frontend-adr014-notifications-ui-push.md)
- **Mode:** normal (*Phase-Gated Sub-Fase 2C-1*)

## Ringkasan
Mengaktifkan kembali tombol lonceng `/notifikasi` dengan badge unread real di `AppHeader.vue`, merombak `NotificationsView.vue` menjadi 2 tab ala Alfagift (**Promo** & **Info**) dengan filter `firstSeenAt` + badge **Disematkan (Pin)**, serta membangun integrasi Web Push PWA mandiri (VAPID) dengan tombol opt-in ramah (kompatibel iOS 16.4+ PWA & Android) dan Service Worker `/sw-push.js`.

## Yang dikerjakan & Bukti
- **Service Worker & Utilitas Web Push:**
  - [sw-push.js](file:///home/kangjessy/Documents/projects/sangray-app/frontend/public/sw-push.js): handler `push` & `notificationclick`.
  - [notificationsApi.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/notificationsApi.ts): typed client untuk semua endpoint `/notifications/*` & `/admin/notifications/*`.
  - [webPush.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/webPush.ts): inspeksi dukungan browser & iOS standalone, `enableWebPush` (dipicu klik eksplisit), `disableWebPush`.
- **Store & Antarmuka Pelanggan:**
  - [notifications.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/notifications.ts): persistensi `firstSeenAt`, `readIds`, `guestDeviceId`, sinkronisasi paralel `GET /notifications/public?since=...` + `POST /notifications/guest-orders`.
  - [AppHeader.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/AppHeader.vue#L137-L150): tombol lonceng `<RouterLink to="/notifikasi">` (`44x44px`, `tabular-nums`, `:focus-visible`).
  - [NotificationsView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/NotificationsView.vue): 2 tab **Promo** & **Info**, gambar `aspect-video` eksplisit (`width="640" height="360"`), kartu opt-in ramah Web Push + panduan iOS Home Screen, 0 `transition-all`, 0 data dummy.
- **Verifikasi (`npm run verify:fe`):** `vue-tsc --noEmit` (0 error), `vitest run` (**18/18 pass**), `vite build` (sukses, exit code `0`).

## Rangkuman sesi
Sub-Fase 2C-1 selesai & hijau. Siap dilanjutkan ke Sub-Fase 2C-2 (Admin Manual Broadcast, centang hybrid Promo/Banner, & opt-in Web Push transaksi Admin/Kurir).
