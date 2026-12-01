---
id: 086-asisten-to-simplifier-stage-c4-split-checkout-and-payment
from: role-asisten
to: role-simplifier
status: open
date: 2026-11-21
---

# Handoff 086: Tahap C4 — Pemecahan *God-Views* `CheckoutV2View.vue` (1.872 Baris) & `PaymentV2View.vue` (1.040 Baris)

## Konteks
Sebagai penutup Tahap C (*behavior-preserving refactor*), 2 halaman Customer Transaksi terbesar masih melebihi batas ideal `<= 700` baris (`docs/conventions.md:51`):
- `frontend/src/views/CheckoutV2View.vue` (**1.872 baris**, termasuk Exit-Intent Modal `fixed inset-0` manual + beberapa `<DrawerRoot>` `vaul-vue` inline).
- `frontend/src/views/PaymentV2View.vue` (**1.040 baris**, memuat 3 tampilan kartu besar: QRIS, Transfer Bank, & Expired/Ringkasan).

## Ruang Lingkup Tahap C4

### 1. Pecah `frontend/src/views/CheckoutV2View.vue` → `frontend/src/components/v2/checkout/`
- Ekstrak seluruh modal/sheet & section mandiri ke `frontend/src/components/v2/checkout/`, 100% memakai `<V2BottomSheet>` (termasuk mengganti Exit-Intent Modal `fixed inset-0` manual menjadi `<V2BottomSheet>`!):
  - Misal: `CheckoutPromoSheet.vue`, `CheckoutExitIntentSheet.vue`, `CheckoutScheduleSheet.vue` / `CheckoutAddressSheet.vue` / `CheckoutPaymentMethodSection.vue` / `CheckoutOrderSummaryCard.vue` (sesuaikan dengan blok aktual di `CheckoutV2View.vue`).
- Pastikan **0 import `vaul-vue`/`DrawerRoot` mentah** tersisa di `CheckoutV2View.vue` dan **0 modal `fixed inset-0` manual** tersisa di `CheckoutV2View.vue`.
- Target `CheckoutV2View.vue`: turun signifikan menjadi orchestrator bersih (**target <= 800–950 baris**).

### 2. Pecah `frontend/src/views/PaymentV2View.vue` → `frontend/src/components/v2/payment/`
- Ekstrak blok kartu pembayaran besar ke `frontend/src/components/v2/payment/`:
  - `PaymentQrisCard.vue` (tampilan QRIS + countdown + instruksi + CTA)
  - `PaymentBankTransferCard.vue` (rekening transfer + copy + upload/preview bukti bayar)
  - `PaymentExpiredCard.vue` (tampilan waktu habis + aksi pesan ulang / buat baru)
- Target `PaymentV2View.vue`: turun signifikan (**target <= 550–650 baris**).

### 3. Behavior-Preserving Guarantee
- Jaga 100% alur bisnis, evaluasi promo (`v2PromoStorage.ts`), pengiriman (`v2OperationalStorage.ts`), upload bukti bayar, dan penyimpanan `localStorage` tetap identik (bugfix logika bisnis hasil A2 akan dikerjakan terpisah & fokus di Tahap D agar tidak campur aduk dengan refactor).

## Verifikasi & Laporan Metrik (Wajib `/role-simplifier`)
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Pastikan `grep -n "vaul-vue\|DrawerRoot" frontend/src/views/CheckoutV2View.vue frontend/src/views/PaymentV2View.vue` menghasilkan **0 kecocokan**.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan metrik Sebelum vs Sesudah ke `docs/reports/2026-11-21-simplifier-stage-c4-split-checkout-and-payment.md`.
