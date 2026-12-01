# Handoff 106: role-frontend → role-inspektur

- **Dari:** `role-frontend`   **Untuk:** `role-inspektur`
- **Tanggal:** 2026-11-26
- **Status:** `done`
- **Prioritas:** tinggi
- **Mode:** Audit-Only (dilarang mengubah kode; laporkan temuan berbobot berbasis bukti `file:baris`)

## Masalah / kebutuhan
Seluruh implementasi **Wave 2 — ADR-014** (*Sistem Notifikasi In-App 2-Tab Alfagift & Web Push PWA Mandiri VAPID*) telah selesai pada lapisan Database (Fase 2A), Backend (Fase 2B), dan Frontend (Fase 2C). Siap untuk audit integrasi End-to-End, keamanan anti-IDOR/SSRF, & kepatuhan Anti-AI Slop (**Fase 2D**).

## Ruang Lingkup Audit Fase 2D
1. **Sinkronisasi E2E DB ➔ API ➔ UI:**
   - Alur Broadcast Admin (`AccountBroadcastNotificationsSheet.vue`) & Hybrid Promo/Banner (`sendNotification`) → `POST /admin/notifications/broadcast` / `/admin/promotions` / `/admin/banners` → `notifications` → tampil di `NotificationsView.vue` (2 tab **Promo** & **Info**, filter `firstSeenAt`, badge **Disematkan**).
   - Alur Transaksi (`createGuestOrder`, `submitPaymentProof`, `updateOrderStatus`) → notifikasi `admin` / `courier` / `guest_order` → anti-IDOR `POST /notifications/guest-orders` (`safeTimingEqual`) & log staf di `AccountNotificationSection.vue`.
   - Alur Web Push PWA VAPID (`/sw-push.js`, `webPush.ts`, `push_subscriptions`, auto-deaktivasi `404`/`410`, tombol opt-in ramah iOS 16.4+ PWA).
2. **Audit Anti-AI Slop & Kode Mati:**
   - Cek `0` `transition-all`, `0` `<div @click>`, dimensi `<img>`, `tabular-nums`, `:focus-visible`, `<label for>`, dan `0` data dummy/mocking.
3. **Verifikasi Build & Test Menyeluruh:** `npm run verify:all`.

## Disetujui user
menunggu
