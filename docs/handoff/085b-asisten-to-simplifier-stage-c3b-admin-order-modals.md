---
id: 085b-asisten-to-simplifier-stage-c3b-admin-order-modals
from: role-asisten
to: role-simplifier
status: open
date: 2026-11-21
---

# Handoff 085b: Tahap C3B — Ekstrak Modal/Sheet Duplikat dari `AdminOrdersV2View.vue` & `AdminOrderDetailV2View.vue`

## Konteks
Berdasarkan Audit Fase 2 & Tahap A4, `AdminOrdersV2View.vue` (~1.875 baris) dan `AdminOrderDetailV2View.vue` (~1.742 baris) menduplikasi ~450+ baris template **BottomSheet & Lightbox** yang hampir identik (termasuk sheet pilih estimasi `prepEstimateMinutes`, serah terima Pickup, aksi GoSend, cetak/unduh/kirim email struk, pembatalan, dan lightbox bukti bayar) serta masih memakai `<DrawerRoot>` (`vaul-vue`) mentah.

Pada Tahap C3B ini, lakukan ***behavior-preserving refactor***: ekstrak seluruh sheet/modal bersama tersebut ke `frontend/src/components/v2/admin/orders/` memakai `<V2BottomSheet>` sehingga kedua view Admin Order memakai 1 sumber komponen yang sama dan bebas boilerplate `vaul-vue` mentah.

## Ruang Lingkup Tahap C3B
1. **Audit Baseline:** Catat jumlah baris (`wc -l`) `AdminOrdersV2View.vue` & `AdminOrderDetailV2View.vue` serta ukuran chunk Vite-nya sebelum refactor.
2. **Ekstrak Komponen Bersama di `frontend/src/components/v2/admin/orders/` (100% memakai `<V2BottomSheet>`):**
   - Ekstrak modal/sheet bersama (bisa sebagai 1 atau beberapa komponen fokus, misal `AdminOrderPrepSheet.vue`, `AdminOrderHandoverSheets.vue` [Pickup & GoSend], `AdminOrderReceiptSheet.vue`, `AdminOrderCancelSheet.vue`, `AdminPaymentProofLightbox.vue` — atau `AdminOrderSharedModals.vue` yang bersih & modular).
   - Pastikan **0 import `vaul-vue`/`DrawerRoot` mentah** tersisa di `AdminOrdersV2View.vue` dan `AdminOrderDetailV2View.vue` (semua memakai `<V2BottomSheet>`).
   - Pertahankan 100% perilaku eksisting (payload `gosendDriverNote`, `prepEstimateMinutes`, `paymentStatus = 'paid'`, `syncOrderPatchToCustomerStorage`, print/download/email struk, alasan batal, dan lightbox).
3. **Verifikasi & Laporan Metrik (Wajib `/role-simplifier`):**
   - Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
   - Pastikan `grep -n "vaul-vue\|DrawerRoot" frontend/src/views/AdminOrdersV2View.vue frontend/src/views/AdminOrderDetailV2View.vue` menghasilkan **0 kecocokan**.
   - Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan metrik Sebelum vs Sesudah ke `docs/reports/2026-11-21-simplifier-stage-c3b-admin-order-modals.md`.
