# Laporan Audit-Only: Gelombang 3 — Fase 3C (`banners`, `notifications`, `analytics`)

- **Tanggal:** 2026-12-02
- **Brief Rujukan:** [128-asisten-to-audit-team-gelombang3-fase3c-banners-notifications-analytics.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/128-asisten-to-audit-team-gelombang3-fase3c-banners-notifications-analytics.md)
- **Tim Auditor (Paralel, Read-Only):** `role-security`, `role-bug-hunter`, `role-inspektur`
- **Status:** Audit Selesai (0 baris kode produksi diubah)

---

## 1. Ringkasan Eksekutif & Tabel Severity

| Severity | Jumlah Unik | Ringkasan Fokus |
| --- | :---: | --- |
| **P0 (Kritis)** | **0** | Tidak ditemukan bypass auth atau SQLi. |
| **P1 (Tinggi)** | **5** | SSRF Web Push `endpoint` (`[SEC-3C-01]`), `limit` desimal 500 PG (`[BUG-3C-01]`/`[SEC-3C-07]`), guest `push/subscribe` menimpa subscription admin/kurir (`[BUG-3C-02]`), `analytics` in-memory + `inArray` >65.535 param (`[BUG-3C-03]`/`[SEC-3C-05]`), dan `createBanner`/`updateBanner` tidak mengembalikan `productIds`/`promotionIds` (`[INS-3C-01]`). |
| **P2 (Sedang)** | **10** | `@Throttle` publik (`[SEC-3C-02]`), `[AUDIT]` logging (`[SEC-3C-03]`), `sortOrder` PG `int4` (`[SEC-3C-04]`/`[BUG-3C-09]`), WIB offset `startsAt`/`endsAt` (`[BUG-3C-04]`), urutan `sortOrder` `getBannerBySlug` (`[BUG-3C-05]`), race `updateBanner` luar TX (`[BUG-3C-06]`), Web Push batching & timeout (`[BUG-3C-07]`), basis tanggal omzet `analytics` (`[BUG-3C-08]`), kontrak `api-specs.md` Banners & 2-role (`[INS-3C-02]`, `[INS-3C-03]`), serta optimistic update/VAPID error di UI (`[INS-3C-04]`). |
| **P3 (Rendah)** | **5** | Redaksi field publik (`[SEC-3C-06]`), `push/unsubscribe` `guestDeviceId` (`[SEC-3C-08]`), global `isRead` per audience (`[BUG-3C-10]`), silent fallback `AdminView`/`useAdminBanners` (`[INS-3C-05]`), dan guard `//` di `AccountNotificationSettingsSheet.vue` (`[INS-3C-06]`). |

---

## 2. Matriks Temuan Lengkap (Terdeduplikasi)

### P1 (Tinggi)
1. **`[SEC-3C-01]` SSRF via Unvalidated Web Push `endpoint` pada Endpoint Publik** — [notifications.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.dto.ts#L53-L62), [notifications.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.service.ts#L432-L439) (OWASP A10:2021, CWE-918).
2. **`[BUG-3C-01]` / `[SEC-3C-07]` Parameter `limit` Desimal (`?limit=10.5`) Memicu HTTP 500 PG `22P02`** — [notifications.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.module.ts#L44), [notifications.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.service.ts#L90) (juga validasi `slug` pada `BannersController`).
3. **`[BUG-3C-02]` Endpoint Publik `POST /notifications/push/subscribe` Dapat Menimpa Subscription `admin` / `courier`** — [notifications.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.service.ts#L197-L212).
4. **`[BUG-3C-03]` / `[SEC-3C-05]` `AnalyticsService.getOverview` Agregasi In-Memory & `inArray` Berisiko >65.535 Parameter PG / OOM** — [analytics.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/analytics/analytics.service.ts#L162-L289).
5. **`[INS-3C-01]` `createBanner` & `updateBanner` Tidak Mengembalikan `productIds` & `promotionIds`** — [banners.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.service.ts#L498), [useAdminBanners.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useAdminBanners.ts#L441-L451).

### P2 (Sedang)
6. **`[SEC-3C-02]` Tidak Ada `@Throttle` Ketat pada Endpoint Publik `notifications` & `banners`** — [notifications.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.module.ts#L31-L83), [banners.controller.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.controller.ts#L32-L40).
7. **`[SEC-3C-03]` Tidak Ada Structured `[AUDIT]` Logging pada Mutasi Admin (`banners` & `notifications`)** — [banners.controller.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.controller.ts#L53-L78), [notifications.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.module.ts#L128-L137).
8. **`[SEC-3C-04]` / `[BUG-3C-09]` `sortOrder` Tanpa Batas PG `int4` & Jendela `endsAt === startsAt` di `banners.dto.ts`** — [banners.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.dto.ts#L74-L141).
9. **`[BUG-3C-04]` `startsAt` / `endsAt` Menolak Format ISO Ber-offset WIB (`+07:00`)** — [banners.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.dto.ts#L76-L77).
10. **`[BUG-3C-05]` `getBannerBySlug` Menghilangkan Urutan `sortOrder` Produk & Promosi** — [banners.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.service.ts#L322-L360).
11. **`[BUG-3C-06]` Race Condition Validasi `startsAt` vs `endsAt` pada `updateBanner` di Luar Transaksi/Lock** — [banners.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.service.ts#L508-L588).
12. **`[BUG-3C-07]` `dispatchWebPushToSubscribers` Memblokir HTTP Response Tanpa Timeout & Chunk/Batching** — [notifications.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.service.ts#L410-L454).
13. **`[BUG-3C-08]` Omzet (`totalRevenue`) di `analytics` Difilter Berdasarkan `orders.createdAt` (Bukan `completedAt`)** — [analytics.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/analytics/analytics.service.ts#L175-L237).
14. **`[INS-3C-02]` & `[INS-3C-03]` Kontrak `api-specs.md` (Modul `banners` Belum Ada + Drift 2-Role di Bagian 11–12) & Copy `"kasir"` di `AdminView.vue:162`** — [api-specs.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/api-specs.md#L480-L520), [AdminView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminView.vue#L162).
15. **`[INS-3C-04]` Optimistic Update Tanpa Rollback & Status Error VAPID di UI** — [AccountNotificationSettingsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountNotificationSettingsSheet.vue#L63-L171), [webPush.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/webPush.ts#L68-L73).

### P3 (Rendah)
16. **`[SEC-3C-06]` Redaksi Field Publik & Filter `promotions.isActive` di `banners` & `notifications`** — [banners.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.service.ts#L154-L350), [notifications.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.service.ts#L113-L169).
17. **`[SEC-3C-08]` `POST /notifications/push/unsubscribe` Tanpa Verifikasi `guestDeviceId`** — [notifications.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/notifications/notifications.service.ts#L222-L245).
18. **`[BUG-3C-10]` `isRead` Staff Global per `audience`** — [schema.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L478-L479) (catatan arsitektural multi-akun).
19. **`[INS-3C-05]` Silent Fallback `AdminView.vue` & `useAdminBanners.ts`** — [AdminView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminView.vue#L102-L118), [useAdminBanners.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useAdminBanners.ts#L202-L212).
20. **`[INS-3C-06]` Guard `//` pada `targetPath` di `AccountNotificationSettingsSheet.vue`** — [AccountNotificationSettingsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountNotificationSettingsSheet.vue#L156).

---

## 3. Rencana Pembagian Batch Eksekusi (Menunggu Persetujuan User)
- **Batch 3C-1 (`banners.dto.ts`, `banners.controller.ts`, `banners.service.ts`):** WIB offset `startsAt`/`endsAt`, `sortOrder` PG `int4`, slug validation, `@Throttle`, `[AUDIT]` log, `updateBanner` TX + `.for('update')`, return `productIds`/`promotionIds`, urutan `sortOrder` `getBannerBySlug`, redaksi publik & filter `promotions.isActive = true`.
- **Batch 3C-2 (`notifications.dto.ts`, `notifications.module.ts`, `notifications.service.ts`):** Anti-SSRF `pushSubscribeSchema.endpoint`, `limit` integer pipe/sanitasi, `@Throttle` publik, `[AUDIT]` log broadcast, guard `onConflictDoUpdate` `guest` vs `admin`/`courier`, chunking + timeout Web Push (serta opsi async dispatch), redaksi `createdByAdminId` publik.
- **Batch 3C-3 (`analytics.service.ts` + Frontend & Kontrak):**
  - **3C-3A:** Migrasi `AnalyticsService.getOverview` ke agregasi SQL (`SUM`, `COUNT`, `GROUP BY`, `LIMIT 5`) bebas OOM/65k-param + basis tanggal omzet sesuai keputusan user.
  - **3C-3B:** Perbaikan UI (`AdminView.vue`, `AccountNotificationSettingsSheet.vue`, `webPush.ts`) + sinkronisasi `docs/contract/api-specs.md` (tambah seksi Banners & selaraskan 2-role Bagian 11–12).
