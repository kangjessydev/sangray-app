# Laporan: role-inspektur — Audit Integrasi E2E & Anti-AI Slop (Fase 2D ADR-014)

- **Tanggal:** 2026-11-26   **Brief/handoff terkait:** [106-frontend-to-inspektur-adr014-e2e-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/106-frontend-to-inspektur-adr014-e2e-audit.md)
- **Mode:** normal (*Audit-Only Mode* — hanya membaca, 0 baris kode diubah)
- **Atribusi Standar Audit:**
  - **Vercel Web Interface Guidelines** (v1.0.0, via `.agents/references/anti-ai-slop-ui.md`) & **W3C WCAG 2.1**.
  - **Konvensi Proyek & Stack** (`docs/conventions.md`, **ADR-014** di `docs/decisions.md`).

---

## Ringkasan Kesehatan Kode

- **Status Kelayakan Produksi (Wave 2 — ADR-014):** **SIAP RILIS**
- **Temuan Kritis (P0) / Tinggi (P1):** **0**
- **Temuan Rendah (P2 — Non-Blocker / Defense-in-Depth):** **1** (`sw-push.js:31` pengecekan `startsWith('/')` bisa diperketat dengan `&& !data.url.startsWith('//')` sebagai *defense-in-depth*; backend sendiri sudah memblokir `//` lewat `isValidInternalTargetPath`).
- **Hasil Verifikasi Lintas-Stack (`npm run verify:all`, exit code `0`):**
  - **Backend:** `tsc --noEmit` (0 error), `nest build` (OK), `node --test` **152/152 pass, 0 fail** (`49` suites).
  - **Frontend:** `vue-tsc --noEmit` (0 error), `vitest run` **18/18 pass, 0 fail**, `vite build` sukses (`index-CSPEvsnj.js` = `55.77 kB`, gzip `17.88 kB`).

---

## 1. Matriks Sinkronisasi Alur Data (UI ➔ API ➔ DB)

| Elemen UI / Form | Endpoint Backend (12/12 Paritas 1:1) | Tabel & Kolom DB | Status Alur Data |
| :--- | :--- | :--- | :--- |
| Lonceng Header & 2-Tab Alfagift **Promo / Info** (`AppHeader.vue`, `NotificationsView.vue`, `stores/notifications.ts`) | `GET /api/v1/notifications/public?since=&category=` | `notifications` (`audience = 'guest_broadcast'`, filter `is_pinned = true OR created_at >= since`) | **Sinkron Penuh** |
| Update Status Transaksi Pelanggan di Tab **Info** (`stores/notifications.ts`) | `POST /api/v1/notifications/guest-orders` | Verifikasi `orders.access_token_hash` via `safeTimingEqual` → baca `notifications` (`audience = 'guest_order'`) | **Sinkron Penuh** (Anti-IDOR) |
| Opt-In Ramah Web Push Guest & Staf (`NotificationsView.vue`, `AccountNotificationSection.vue`, `webPush.ts`, `sw-push.js`) | `GET /notifications/vapid-public-key`, `POST /notifications/push/subscribe|unsubscribe`, `POST /admin/notifications/push/subscribe|unsubscribe` | `push_subscriptions` (`UNIQUE(endpoint)`, `subscriber_type`, `admin_user_id`, `guest_device_id`, auto `is_active = false` saat `404`/`410`) | **Sinkron Penuh** |
| Admin Manual Broadcast (`AccountBroadcastNotificationsSheet.vue`) | `GET /admin/notifications/broadcasts`, `POST /admin/notifications/broadcast` | `notifications` (`category`, `title`, `body`, `image_url`, `target_path`, `is_pinned`) + Web Push `guest` | **Sinkron Penuh** (100% Schema Mirroring) |
| Centang Hybrid Promo & Banner (`AdminPromoFormSheet.vue`, `AdminBannerFormSheet.vue`) | `POST/PATCH /admin/promotions`, `POST/PATCH /admin/banners` (`sendNotification?: boolean`) | `promotions`/`banners` → trigger `notifications` (`promotion_id`/`banner_id`) + Web Push `guest` | **Sinkron Penuh** |
| Trigger Transaksi & Log Staf/Kurir (`OrdersRepository`, `AccountNotificationSection.vue`) | `GET /admin/notifications`, `PATCH /admin/notifications/:id/read`, `PATCH /admin/notifications/read-all` | `notifications` (`audience = 'admin'|'courier'`, khusus transaksi tanpa broadcast promo) | **Sinkron Penuh** |

---

## 2. Audit Kepatuhan Anti-AI Slop & Keamanan (Bukti)

### Yang Lulus Penuh
- **`transition-all` / `transition: all`:** **0 temuan** di seluruh 6 berkas Frontend ADR-014 (`grep` → `NONE`).
- **Semantik Interaksi (`<div @click>` / `<span @click>`):** **0 temuan** (`grep` → `NONE`).
- **Indikator Fokus (`outline-none` tanpa `ring-`):** **0 temuan** (`grep` → `NONE`); seluruh elemen interaktif memakai `focus-visible:ring-2`.
- **Dimensi Gambar (`<img>`):** Kedua `<img>` memiliki dimensi & aspect ratio eksplisit (`NotificationsView.vue:309-314` `width="640" height="360"` + `aspect-video`; `AccountBroadcastNotificationsSheet.vue:249-254` `width="320" height="180"` + `aspect-video`).
- **Label Form (`<label for>`):** Seluruh 5 input utama di `AccountBroadcastNotificationsSheet.vue` terikat `for`/`id` (`bc-category`, `bc-target`, `bc-title`, `bc-body`, `bc-image`).
- **Data Dummy / Mocking:** **0 temuan** (`grep` → `NONE`).
- **Keamanan & Layering Backend:**
  - Controller `notifications.module.ts` bersih dari query DB (`grep "this.db\|DRIZZLE_DB"` → `NONE`).
  - Anti-IDOR `safeTimingEqual` aktif (`notifications.service.ts:146`), validasi `https://` endpoint push (`notifications.dto.ts:59`), anti open-redirect `isValidInternalTargetPath` (`notifications.dto.ts:35`), dan auto-deaktivasi `404`/`410` (`notifications.service.ts:443`).

### Catatan Rendah (P2 — Opsional / Defense-in-Depth)
1. **Service Worker URL Guard (`frontend/public/sw-push.js:31`):** Saat ini memeriksa `data.url.startsWith('/')`. Dapat diperketat menjadi `data.url.startsWith('/') && !data.url.startsWith('//')` di iterasi pemeliharaan berikutnya (risiko saat ini sangat rendah karena backend sudah menolak `//` via `isValidInternalTargetPath`).

---

## Belum terverifikasi
- Pengiriman Web Push riil ke perangkat fisik Android/iOS 16.4+ PWA (memerlukan pengisian `VAPID_PUBLIC_KEY` & `VAPID_PRIVATE_KEY` nyata via `npx web-push generate-vapid-keys` di `.env` produksi dan hosting HTTPS).

## Handoff yang ditutup
- [106-frontend-to-inspektur-adr014-e2e-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/106-frontend-to-inspektur-adr014-e2e-audit.md) (`done`)

## Rangkuman sesi
Audit **Fase 2D (ADR-014)** selesai dalam mode *Audit-Only*. Seluruh 12 endpoint, trigger transaksi, broadcast hybrid, 2-tab Alfagift UI, dan PWA Web Push VAPID terverifikasi sinkron penuh dengan **0 temuan kritis/tinggi** dan `npm run verify:all` lulus **100%** (BE `152/152`, FE `18/18` + `vue-tsc` + `vite build`). **Wave 1 (ADR-013) & Wave 2 (ADR-014) keduanya dinyatakan SIAP RILIS.**
