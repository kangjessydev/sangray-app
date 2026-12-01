# Laporan Tahap C4 — Dekomposisi *God-Views* `CheckoutV2View.vue` & `PaymentV2View.vue`

- **Peran:** `role-simplifier`
- **Tanggal:** 2026-11-21
- **Dasar Tugas:** [086-asisten-to-simplifier-stage-c4-split-checkout-and-payment.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/086-asisten-to-simplifier-stage-c4-split-checkout-and-payment.md)
- **Jenis Perubahan:** *Behavior-Preserving Refactor* (0 perubahan aturan bisnis, kontrak API, atau skema DB)

---

## 1. Ringkasan Eksekusi

Menutup rangkaian Tahap C, dua *God-View* Customer Transaksi terbesar ([CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue) dan [PaymentV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue)) telah didekomposisi menjadi orchestrator ringkas yang mendelegasikan modal/sheet dan blok UI besar ke sub-komponen domain:

1. **Checkout (`frontend/src/components/v2/checkout/` — 8 komponen baru):**
   - **5 Bottom Sheet berbasis `<V2BottomSheet>`:**
     - [CheckoutReceiverSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutReceiverSheet.vue) (`136` baris) — Form Data Penerima & Alamat + validasi lokal.
     - [CheckoutScheduleSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutScheduleSheet.vue) (`91` baris) — Pilihan Kirim Langsung / Jadwalkan Waktu & slot jam.
     - [CheckoutPromoSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutPromoSheet.vue) (`123` baris) — Input kode promo + daftar voucher aktif + status minimal belanja.
     - [CheckoutPaymentSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutPaymentSheet.vue) (`114` baris) — Pemilih QRIS / Transfer Bank / Tunai COD + badge promo per kanal.
     - [CheckoutExitIntentSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutExitIntentSheet.vue) (`100` baris) — Migrasi penuh Exit-Intent Modal manual `fixed inset-0` (dan penghapusan listener `Escape` manual `handleExitModalKeydown`) ke `<V2BottomSheet>`.
   - **3 Section Domain Utama:**
     - [CheckoutFulfillmentSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutFulfillmentSection.vue) (`305` baris) — Switcher Pesan Antar/Ambil Mandiri, kartu penerima/alamat, pilihan Kurir Kafe vs GoSend, dan baris waktu pemenuhan.
     - [CheckoutCartUpsellSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutCartUpsellSection.vue) (`217` baris) — Ringkasan item keranjang dengan inline stepper + katalog & rekomendasi Smart Cross-Sell Upsell.
     - [CheckoutPaymentSummarySection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutPaymentSummarySection.vue) (`208` baris) — Baris Kupon Promo, Metode Pembayaran, pecahan tunai COD, dan Rincian Pembayaran.

2. **Payment (`frontend/src/components/v2/payment/` — 3 komponen baru):**
   - [PaymentQrisCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/payment/PaymentQrisCard.vue) (`218` baris) — Tampilan QRIS (gambar kustom atau matriks SVG 25×25), konversi & unduh PNG/SVG, serta akordion petunjuk QRIS.
   - [PaymentBankTransferCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/payment/PaymentBankTransferCard.vue) (`229` baris) — Banner unggah ulang bukti, kartu rekening tujuan + salin nomor, akordion petunjuk transfer, serta upload/preview/validasi file bukti transfer (maks. 5 MB).
   - [PaymentExpiredCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/payment/PaymentExpiredCard.vue) (`75` baris) — Kartu status waktu habis, ringkasan tagihan/metode, CTA Pesan Ulang, dan tautan WhatsApp Kasir.

---

## 2. Tabel Metrik Sebelum vs Sesudah

### A. Ukuran File & Kepatuhan Konvensi

| Metrik | Sebelum | Sesudah | Perubahan | Target Handoff 086 |
|---|---:|---:|---:|---|
| `CheckoutV2View.vue` | `1.872` baris | **`939` baris** | `-933` baris (`-49,8%`) | `<= 800–950` baris (Tercapai) |
| `PaymentV2View.vue` | `1.040` baris | **`627` baris** | `-413` baris (`-39,7%`) | `<= 550–650` baris (Tercapai) |
| Import `vaul-vue` / `<DrawerRoot>` mentah di kedua view | `4` drawer (`CheckoutV2View.vue`) | **`0`** | `-4` (`-100%`) | `0` (Tercapai) |
| Modal manual `fixed inset-0` di kedua view | `1` modal (`Exit-Intent`) | **`0`** | `-1` (`-100%`) | `0` (Tercapai) |
| Sub-komponen domain baru (`checkout/` + `payment/`) | `0` file | `11` file (`1.816` baris total, rata-rata `165` baris/file) | `+11` file terfokus | Modular & terbaca |

### B. Hasil Build Produksi (`vue-tsc -b && vite build`)

| Chunk Vite | Sebelum | Sesudah | Catatan |
|---|---:|---:|---|
| `CheckoutV2View-*.js` | `52.20 kB` (gzip `13.64 kB`) | `58.60 kB` (gzip `15.63 kB`) | Termasuk wrapper standar `<V2BottomSheet>` & boundary props/emit 8 sub-komponen |
| `PaymentV2View-*.js` | `28.39 kB` (gzip `8.98 kB`) | `29.97 kB` (gzip `9.58 kB`) | Tetap ringan (<30 kB raw / <10 kB gzip) |
| `index-*.js` (main entry) | `229.51 kB` (gzip `79.62 kB`) | `229.51 kB` (gzip `79.63 kB`) | Stabil, tidak ada kebocoran ke main entry |
| Status TypeScript & Vite Build | Exit code `0` (`14.37s`) | **Exit code `0` (`14.20s`)** | 0 error TS, 0 warning chunk `> 500 kB` |

---

## 3. Bukti Verifikasi

1. **Line count (`wc -l`):**
   ```text
   939 frontend/src/views/CheckoutV2View.vue
   627 frontend/src/views/PaymentV2View.vue
   ```
2. **Audit zero raw `vaul-vue` / `DrawerRoot` / manual `fixed inset-0`:**
   ```bash
   grep -n "vaul-vue\|DrawerRoot\|fixed inset-0" frontend/src/views/CheckoutV2View.vue frontend/src/views/PaymentV2View.vue
   # Output: 0 matches
   ```
3. **Production build (`cd frontend && npm run build`):**
   ```text
   > vue-tsc -b && vite build
   ✓ 2402 modules transformed.
   ✓ built in 14.20s
   Command exited with code 0.
   ```
4. **Disiplin CHANGELOG:**
   - [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) diperbarui pada `[Unreleased]` sub-bagian `Dihapus & Alasan` dan `Diubah`.

---

## 4. Checklist SOP & Batas Wewenang
- [x] *Behavior-preserving refactor*: evaluasi promo (`v2PromoStorage.ts`), jadwal/ongkir operasional (`v2OperationalStorage.ts`), exit-intent countdown & `sessionStorage`, upload bukti bayar, serta sinkronisasi `localStorage` tetap 100% identik.
- [x] Seluruh modal/sheet `CheckoutV2View.vue` (termasuk Exit-Intent) memakai `<V2BottomSheet>` (`vaul-vue`).
- [x] `vue-tsc -b && vite build` lulus dengan exit code `0`.
- [x] `CHANGELOG.md` dan laporan metrik diperbarui.
