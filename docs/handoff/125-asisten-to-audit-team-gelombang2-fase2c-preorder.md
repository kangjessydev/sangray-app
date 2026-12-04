# Brief Handoff 125 — Audit-Only Gelombang 2 Fase 2C (`preorder` module)

- **Tanggal:** 2026-12-01
- **Dari:** `role-asisten`
- **Kepada:** Tim Audit (`role-security`, `role-bug-hunter`, `role-inspektur`)
- **Status:** `done`
- **Mode:** **Audit-Only** (Read-Only, dilarang mengubah kode produksi/tes)
- **Aturan Baca:** Batas baca kode `<= 300` baris per pemanggilan `read_file` (pecah `preorder.service.ts` 353 baris menjadi 2 blok).

## Ruang Lingkup Audit
1. **Backend `src/modules/preorder/`:**
   - `preorder.controller.ts` (69 baris)
   - `preorder.dto.ts` (109 baris)
   - `preorder.module.ts` (13 baris)
   - `preorder.service.ts` (353 baris; Blok A 1–180, Blok B 181–353)
2. **Integrasi Lintas Modul & Frontend:**
   - `src/modules/orders/orders.repository.ts`, `src/database/schema.ts`, `src/common/http.common.ts`
   - `frontend/src/views/PreorderView.vue`, `AdminProductFormView.vue`, `ProductPricingScheduleSection.vue`, `useCheckoutSubmit.ts`, `useMenuCatalog.ts`, `PromoView.vue`, `stores/cart.ts`, `promoStorage.ts`, `catalogApi.ts`
   - `docs/contract/api-specs.md` & `docs/decisions.md` (ADR-009, ADR-011, ADR-016)

## Output
- Laporan konsolidasi: [2026-12-01-gelombang2-fase2c-preorder-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-12-01-gelombang2-fase2c-preorder-audit.md)
