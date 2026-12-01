# Handoff: Fase 1D ADR-013 — Audit Integrasi E2E & Anti-AI Slop (DB ➔ Backend ➔ Frontend)

- **Dari:** `role-frontend`   **Untuk:** `role-inspektur`   **Tanggal:** `2026-11-25`
- **Status:** `done`
- **Mode:** Audit-Only (dilarang mengubah kode; laporkan temuan berbobot berbasis bukti `file:baris`)
- **Rujukan:**
  - [decisions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/decisions.md) (**ADR-013**)
  - [2026-11-25-database-adr013-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-database-adr013-schema.md)
  - [2026-11-25-backend-adr013-phase1b1-pricing-crud.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-backend-adr013-phase1b1-pricing-crud.md)
  - [2026-11-25-backend-adr013-phase1b2-integration.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-backend-adr013-phase1b2-integration.md)
  - [2026-11-25-frontend-adr013-phase1c1-admin-crud.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-frontend-adr013-phase1c1-admin-crud.md)
  - [2026-11-25-frontend-adr013-phase1c2-checkout-payment.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-frontend-adr013-phase1c2-checkout-payment.md)

---

## Ruang Lingkup Audit Fase 1D
1. **Sinkronisasi E2E DB ➔ API ➔ UI:**
   - Lacak alur pembuatan/edit `shipping_methods` (termasuk `distance_base_per_km`, `tiered_zones`, `peakHour`, & Live Simulator) hingga tampil & terhitung di `CheckoutView` dan tersimpan ke `deliveries.shipping_method_id` + `pricing_rule_snapshot`.
   - Lacak alur `payment_methods` berbasis 3 *archetype* (`qr_image`, `account_transfer`, `pay_on_fulfillment`), pemisahan `cash_pickup` (> Rp 50rb) vs `cash` COD Kurir (<= Rp 50rb), snapshot `orders.payment_method_snapshot`, dan tampilan instruksi di `PaymentView`.
   - Verifikasi RBAC Kurir berbasis `fulfillmentKind === 'internal_courier'`.
2. **Audit Anti-AI Slop & Kode Mati:**
   - Periksa Schema Mirroring pada `ShippingMethodFormSheet.vue` & `PaymentMethodFormSheet.vue`.
   - Periksa apakah masih ada sisa file yatim (`AccountDeliveryOperationsSheet.vue`, `AccountPaymentChannelsSheet.vue`) yang kini tidak lagi direferensikan.
   - Verifikasi `0` `transition-all`, `:focus-visible`, `tabular-nums`, dan tidak ada data dummy/mocking tersembunyi.
3. **Verifikasi Build & Test Menyeluruh:** `npm run verify:all`.
