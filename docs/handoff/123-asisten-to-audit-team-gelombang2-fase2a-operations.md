# Handoff 123: `role-asisten` -> Tim Audit (`role-security`, `role-bug-hunter`, `role-inspektur`)

- **Tanggal:** 2026-12-01
- **Dari:** `role-asisten`
- **Untuk:** `role-security`, `role-bug-hunter`, `role-inspektur`
- **Status:** `done`
- **Gelombang / Fase:** Gelombang 2 — Fase 2A (`operations` module)
- **Mode:** **Audit-Only (Strict Read-Only)** — dilarang mengubah satu baris kode pun di `src/` atau `frontend/`.
- **Kepatuhan Read Window Cap:** Seluruh pembacaan kode dipecah bertahap `<= 300` baris per blok (`operations.dto.ts` 2 blok, `operations.module.ts` 4 blok, `AdminScheduleSettingsView.vue` 2 blok, `operationalStorage.ts` via `grep` + blok relevan).

## Pembagian Peran
1. **`role-security`**:
   - Validasi `isValidSafeImageUrl` & `mapsUrl` (`operations.dto.ts:1-240`) — SSRF, path traversal, Base64 DoS lintas 5 modul.
   - RBAC `AdminOperationsController`, audit trail, `@Throttle`, serta kebocoran data/bandwidth di `GET /operations/settings`.
2. **`role-bug-hunter`**:
   - Timezone `Asia/Jakarta` (`getLocalJakartaTime`), jadwal overnight (`closesNextDay`), `getStoreStatus`, `getDeliverySlots` (`hasCustomTimeSlots`, `allowAsap`), dan race condition `onModuleInit` / `upsertBusinessHours` / `toggleEmergencyClose`.
3. **`role-inspektur`**:
   - Matriks sinkronisasi 12 endpoint `operations` (FE ↔ BE ↔ `docs/contract/api-specs.md`), Schema Mirroring `AdminScheduleSettingsView.vue`, pelanggaran ADR-013 & Write-After-Success, serta dead code di `operationalStorage.ts`.

## Output Terkait
- Laporan konsolidasi: [2026-12-01-gelombang2-fase2a-operations-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-12-01-gelombang2-fase2a-operations-audit.md)
