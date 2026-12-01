# Handoff 121: `role-asisten` -> Tim Audit (`role-inspektur`, `role-bug-hunter`, `role-security`, `role-research`)

- **Tanggal:** 2026-11-30
- **Dari:** `role-asisten`
- **Untuk:** `role-inspektur`, `role-bug-hunter`, `role-security`, `role-research`
- **Status:** `done`
- **Gelombang / Fase:** Gelombang 1 — Fase 1B (`orders` module & alur checkout/tracking/admin/kurir)
- **Mode:** **Audit-Only (Strict Read-Only)** — dilarang mengubah satu baris kode pun di `src/` atau `frontend/`.

## Ringkasan Tugas
Melakukan audit menyeluruh terhadap modul `orders` (backend NestJS, sinkronisasi FE Admin/Kurir/Customer, skema/DB boundary, kontrak API, keamanan & RBAC/IDOR, serta riset standar idempotency & SSE authentication) dengan bukti `file:baris` dan verifikasi eksternal bertanggal.

## Pembagian Peran
1. **`role-inspektur`**:
   - Sinkronisasi state machine & kontrak FE↔BE↔`api-specs.md` (`AdminOrderDetailActionBar.vue`, `useAdminOrders.ts`, `useAdminOrderDetail.ts`, `useCourierDashboard.ts`, `adminOrderHelpers.ts`, `useCheckoutSubmit.ts`).
   - Kepatuhan ADR-013 dynamic fulfillment/payment rules.
   - Akar masalah 10 integration specs backend yang gagal (`orders.spec.ts`, `adr013-dynamic-checkout.spec.ts`, dsb.).
   - Arsitektur `orders.repository.ts` & kebersihan kontrak (`v2-order-syntax-contract.md`, endpoint orphan/duplikasi).
2. **`role-bug-hunter`**:
   - Logika promo & diskon (`evaluatePromotionsStacking`, `maxUsesPerCustomer`, diskon 100% / `totalAmount = 0n`).
   - Lifecycle sweeper (`onModuleInit` vs `DISABLE_AUTO_SEED=true`, `sweepExpiredOrders`), idempotent replay (`rawAccessToken: null`), payment proof expiry freeze, multi-entity TOCTOU, pre-order quote, cancel order payment status, dan `deliveries.status` sync.
3. **`role-security`**:
   - RBAC & BOLA/IDOR (`courier` role, `staff` cancel `paid` order, `actorRole` default).
   - Fail-open `codCashConfirmed`, guest `accessToken` di `?token=` & SSE without TTL/cap/auto-close, kebocoran field admin di guest response, `trust proxy` di `main.ts`, `exitIntentClaimed` / slot / phone regex bypass, serta throttling & upload proof.
4. **`role-research`**:
   - Verifikasi standar `IETF draft-ietf-httpapi-idempotency-key-header` + pola state Stripe (`absent`, `in_flight` -> `409`, `completed` -> replay, hash mismatch -> `422`).
   - Verifikasi panduan OWASP SSE Authentication terkait risiko `?token=` query-string leakage dan mitigasi (*short-lived single-use ticket*, *HttpOnly cookie*, `fetch-event-source`).

## Output Terkait
- Laporan konsolidasi: [2026-11-30-gelombang1-fase1b-orders-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-30-gelombang1-fase1b-orders-audit.md)
