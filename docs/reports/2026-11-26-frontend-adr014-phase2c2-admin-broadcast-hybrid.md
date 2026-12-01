# Laporan: role-frontend — Admin Manual Broadcast, Centang Hybrid Promo/Banner, & Web Push Staf (Sub-Fase 2C-2 ADR-014)

- **Tanggal:** 2026-11-26   **Brief/handoff terkait:** [105-backend-to-frontend-adr014-notifications-ui-push.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/105-backend-to-frontend-adr014-notifications-ui-push.md)
- **Mode:** normal (*Phase-Gated Sub-Fase 2C-2*)

## Ringkasan
Menyelesaikan antarmuka Admin & Kurir untuk ADR-014: menu **Broadcast Notifikasi Pelanggan** manual (Promo/Info + Pin + kompresi WebP + riwayat), centang opsional **"Kirim Notifikasi ke Pelanggan"** (default `false`) pada form Promo & Banner, serta integrasi Web Push VAPID transaksi & log transaksi staf/kurir.

## Yang dikerjakan & Bukti
1. **Menu Broadcast Notifikasi Manual:**
   - [AccountBroadcastNotificationsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountBroadcastNotificationsSheet.vue): 100% Schema Mirroring (`category`, `title`, `body`, `imageUrl` WebP `<= 450 KB` dengan `width="320" height="180"`, `targetPath`, `isPinned`, `sendPush`, riwayat broadcast, semua `<label for>` terikat ke `id`).
   - Terpasang di [AdminAccountView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountView.vue) khusus role `ADMIN`.
2. **Centang Hybrid Promo & Banner:**
   - [promoStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/promoStorage.ts), [useAdminBanners.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useAdminBanners.ts), [AdminPromoFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/promos/AdminPromoFormSheet.vue), & [AdminBannerFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/promos/AdminBannerFormSheet.vue): centang `sendNotification` (reset `false` setiap form dibuka).
3. **Web Push Transaksi & Log Staf/Kurir:**
   - [AccountNotificationSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountNotificationSection.vue): toggle terhubung ke `enableWebPush({ mode: 'staff' })` / `disableWebPush('staff')`, log transaksi terbaru (`GET /admin/notifications`), & `Tandai Dibaca`.
4. **Sinkronisasi & Verifikasi:**
   - `npm run verify:fe` (`vue-tsc` 0 error, `vitest` 18/18 pass, `vite build` sukses).
   - [project-map.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/project-map.md) & [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) diperbarui.

## Handoff yang dibuat / ditutup
- Ditutup: [105-backend-to-frontend-adr014-notifications-ui-push.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/105-backend-to-frontend-adr014-notifications-ui-push.md) (`done`)
- Dibuat: [106-frontend-to-inspektur-adr014-e2e-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/106-frontend-to-inspektur-adr014-e2e-audit.md) (`open`)

## Rangkuman sesi
Seluruh Fase 2C ADR-014 (`role-frontend`) tuntas dan hijau. Siap diaudit E2E & Anti-AI Slop oleh `role-inspektur` (Fase 2D).
