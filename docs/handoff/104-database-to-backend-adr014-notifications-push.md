# Handoff 104: role-database → role-backend

- **Dari:** `role-database`   **Untuk:** `role-backend`
- **Tanggal:** 2026-11-25
- **Status:** `done`
- **Prioritas:** tinggi

## Masalah / kebutuhan
Skema database **Fase 2A ADR-014** (`notifications` & `push_subscriptions`) telah diterapkan dan terverifikasi. Selanjutnya `role-backend` perlu membangun modul `NotificationsModule` (In-App API + Self-Hosted VAPID Web Push) sesuai [decisions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/decisions.md) (**ADR-014**).

## Bukti
- Migrasi: [0011_adr014_notifications_push.sql](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/0011_adr014_notifications_push.sql) (`RUN 1 OK`, `RUN 2 OK (IDEMPOTENT)`, `12` indeks aktif).
- Skema Drizzle: [schema.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L451-L503) (`notifications`, `pushSubscriptions`).
- Kontrak: [database-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/database-schema.md).

## Tindakan yang disarankan (Fase 2B — Phase-Gated)
1. **Verifikasi Versi Real-Time (*Live Registry Ping*)** sebelum memasang `web-push` & `@types/web-push` (`npm view web-push version`), serta tambahkan konfigurasi opsional/wajib `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` di `.env.example` & env validation (dengan fallback aman bila belum diisi saat dev/test).
2. **Bangun `src/modules/notifications/`:**
   - **Publik (Guest):**
     - `GET /api/v1/notifications/public?since=<ISO>&category=promo|info` — mengembalikan `guest_broadcast` dengan syarat `is_pinned = true OR created_at >= since` (filter `firstSeenAt`), ditambah `guest_order` bila menyertakan pasangan `(orderNumber, accessToken)` yang valid (atau endpoint terpisah tervalidasi token agar anti-IDOR).
     - `GET /api/v1/notifications/vapid-public-key` — mengembalikan public key VAPID untuk opt-in browser.
     - `POST /api/v1/notifications/push/subscribe` & `POST /api/v1/notifications/push/unsubscribe` — simpan/nonaktifkan `push_subscriptions` (`subscriber_type = 'guest'`).
   - **Admin & Kurir (`HttpOnly` Cookie):**
     - `GET /api/v1/admin/notifications` & `PATCH /api/v1/admin/notifications/:id/read` (atau `read-all`) — khusus transaksi (`audience = 'admin'` atau `'courier'` sesuai role, tanpa broadcast promo).
     - `POST /api/v1/admin/notifications/broadcast` (`owner`/`manager`) — broadcast manual Promo/Info dengan opsi `isPinned`, `imageUrl`, `targetPath`, + kirim Web Push ke subscriber `guest`.
     - `POST /api/v1/admin/notifications/push/subscribe` & `unsubscribe` — simpan `push_subscriptions` (`subscriber_type = 'admin' | 'courier'`, `admin_user_id = req.user.id`).
3. **Trigger Transaksi Otomatis & Hybrid Promo/Banner:**
   - Pesanan baru (`OrdersRepository.createGuestOrder`) → notifikasi `admin` + Web Push admin.
   - Bukti bayar masuk (`submitPaymentProof`) → notifikasi `admin` + Web Push admin.
   - Update status pesanan (`updateOrderStatus`) → notifikasi `guest_order` (+ `courier` saat `ready` pada `fulfillmentKind === 'internal_courier'`).
   - Opsi centang `sendNotification?: boolean` pada `POST/PATCH /admin/promotions` & `POST/PATCH /admin/banners` → otomatis buat broadcast `category = 'promo'` + Web Push `guest`.
4. **Penanganan Endpoint Kadaluarsa:** Jika `web-push` mengembalikan status `404`/`410`, tandai `push_subscriptions.is_active = false`.

## Di luar cakupan
- Tidak mengubah UI frontend maupun Service Worker (dikerjakan `role-frontend` di Fase 2C).

## Kriteria selesai
- Unit & integration test modul `notifications` lulus (`npm run lint && npm test`).
- `docs/contract/api-specs.md`, `docs/project-map.md`, dan `CHANGELOG.md` diperbarui.

## Disetujui user
menunggu
