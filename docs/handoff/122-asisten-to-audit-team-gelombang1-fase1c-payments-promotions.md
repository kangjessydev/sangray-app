# Handoff 122: `role-asisten` -> Tim Audit (`role-inspektur`, `role-bug-hunter`, `role-security`)

- **Tanggal:** 2026-12-01
- **Dari:** `role-asisten`
- **Untuk:** `role-inspektur`, `role-bug-hunter`, `role-security`
- **Status:** `done`
- **Gelombang / Fase:** Gelombang 1 — Fase 1C (`payments` & `promotions` modules)
- **Mode:** **Audit-Only (Strict Read-Only)** — dilarang mengubah satu baris kode pun di `src/` atau `frontend/`.

## Ringkasan Tugas
Melakukan audit menyeluruh terhadap modul `payments` dan `promotions` (backend NestJS, skema DB `payment_methods`, `payments`, `promotions`, `order_discounts`, kontrak `docs/contract/api-specs.md`, serta integrasi/form admin/checkout frontend terkait) dengan bukti `file:baris` yang terverifikasi.

## Pembagian Peran
1. **`role-inspektur`**:
   - Matriks sinkronisasi 19 endpoint FE ↔ BE ↔ `docs/contract/api-specs.md`.
   - Schema Mirroring form Admin (`PaymentMethodFormSheet.vue`, `AdminPromoFormSheet.vue`, `AdminOrderPaymentVerifySheet.vue`) vs kolom DB & DTO.
   - Kepatuhan ADR-013 (`promoStorage.ts`, `useAdminPromos.ts`, `PaymentView.vue`, `promotions.helper.ts`).
   - Deteksi kode mati, dummy seed, & duplikasi logika (`evaluateCheckoutPromos` vs `evaluatePromotionsStacking`).
2. **`role-bug-hunter`**:
   - Race condition, concurrency edge cases, & state machine pembayaran (`confirmPayment`, `payments_order_paid_uq`, `payments_paid_amount_positive_ck`, `assertAtLeastOneOtherActive`).
   - Kalkulasi diskon & stacking (`free_delivery`, `percentage`, `maximumDiscount`, `usageLimit`/`usageCount`, `removeOrArchive`, `updateSettings`).
   - Unhandled PostgreSQL errors (`23503`, `23514`, `23505`, `22003`).
3. **`role-security`**:
   - RBAC & otorisasi (`AdminPromotionsController` vs `AdminPaymentMethodsController`, push broadcast).
   - Kebocoran data pada endpoint publik (`GET /promotions/active`, `GET /payments/channels`, `GET /payment-methods`), `@Throttle` & enumeration oracle.
   - Validasi input (`qrImageUrl`, `nonNegativeBigInt`, `.strict()`, mass assignment), `X-Order-Token`, dan audit trail (`adminUserId`).

## Output Terkait
- Laporan konsolidasi: [2026-12-01-gelombang1-fase1c-payments-promotions-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-12-01-gelombang1-fase1c-payments-promotions-audit.md)
