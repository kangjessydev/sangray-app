# Handoff 128: Audit-Only Gelombang 3 — Fase 3C (`banners`, `notifications`, `analytics`)

- **Tanggal:** 2026-12-02
- **Dari:** `role-asisten`
- **Kepada:** `role-security`, `role-bug-hunter`, `role-inspektur`
- **Mode:** **Audit-Only (Read-Only, 0 edit kode produksi)**
- **Arsitektur Role Aktif:** **2 Role (`owner` & `courier`)**
- **Status:** `open`

## Ruang Lingkup Audit
1. **Backend:**
   - `src/modules/banners/`: `banners.dto.ts` (152), `banners.controller.ts` (79), `banners.service.ts` (640)
   - `src/modules/notifications/`: `notifications.dto.ts` (99), `notifications.module.ts` (174), `notifications.service.ts` (477)
   - `src/modules/analytics/`: `analytics.dto.ts` (12), `analytics.module.ts` (32), `analytics.service.ts` (358)
2. **Frontend & Kontrak:**
   - `frontend/src/composables/useAdminBanners.ts`
   - `frontend/src/utils/notificationsApi.ts`, `frontend/src/utils/webPush.ts`
   - `frontend/src/views/NotificationsView.vue`, `frontend/src/views/AdminView.vue`
   - `docs/contract/api-specs.md` (Bagian 11, 12, & Banners)

## Aturan Pelaksanaan
- Wajib membaca berkas dalam potongan `<= 300` baris per bacaan (*Read Window Cap*).
- Dilarang mengubah satu baris pun kode produksi (`src/`, `frontend/src/`).
- Setiap temuan wajib menyertakan ID unik (`[SEC-3C-XX]`, `[BUG-3C-XX]`, `[INS-3C-XX]`), severity (`P0`–`P3`), bukti `file:baris`, skenario dampak/reproduksi, dan rekomendasi perbaikan.
