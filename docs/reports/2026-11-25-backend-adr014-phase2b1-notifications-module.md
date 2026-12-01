# Laporan: role-backend — Modul Notifications & VAPID Web Push (Sub-Fase 2B-1 ADR-014)

- **Tanggal:** 2026-11-25   **Brief/handoff terkait:** [104-database-to-backend-adr014-notifications-push.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/104-database-to-backend-adr014-notifications-push.md)
- **Mode:** normal (*Phase-Gated Sub-Fase 2B-1*)

## Ringkasan
Memasang `web-push@^4.0.0` & `@types/web-push@^3.6.4` (terverifikasi *Live Registry Ping* 2026-11-25), menambahkan konfigurasi env VAPID opsional-aman, serta membangun modul `src/modules/notifications/` dengan pemisahan layer ketat, filter `firstSeenAt` + `isPinned`, verifikasi token anti-IDOR untuk `guest_order`, dan auto-deaktivasi subscription `404`/`410`.

## Yang dikerjakan & Bukti
- **Dependensi & Env:** `package.json` (`web-push@^4.0.0`, `@types/web-push@^3.6.4`), [.env.example](file:///home/kangjessy/Documents/projects/sangray-app/.env.example#L12-L15), [database.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/database.module.ts#L20-L22).
- **Modul Baru:**
  - [notifications.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.dto.ts) (Zod `.strict()`, reuse `isValidInternalTargetPath` & `isValidSafeImageUrl`).
  - [notifications.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.service.ts) (reuse `safeTimingEqual`, batch query anti-N+1, auto-nonaktif endpoint `404`/`410`).
  - [notifications.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.module.ts) & registrasi di [app.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/app.module.ts#L16).
- **Bukti Tes:** `notifications.spec.ts` **4/4 pass, 0 fail** (`dist/modules/notifications/notifications.spec.js`), seluruh `147` tes eksisting tetap hijau (`tsc --noEmit` & `nest build` exit code `0`).

## Rangkuman sesi
Sub-Fase 2B-1 selesai dan siap dilanjutkan ke Sub-Fase 2B-2 (trigger transaksi otomatis & hybrid broadcast Promo/Banner).
