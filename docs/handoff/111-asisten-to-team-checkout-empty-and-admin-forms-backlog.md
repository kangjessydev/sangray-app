# Handoff 111: Backlog Tercatat (Menunggu Diskusi Selesai Sebelum Eksekusi)

- **Dari:** `role-asisten`   **Untuk:** `role-backend` & `role-frontend`
- **Tanggal:** 2026-11-27
- **Status:** `done` *(Tahap P1, P2, & P3 selesai dan terverifikasi pada 2026-11-27)*
- **Prioritas:** tinggi

## Item 1 — Perbaikan Checkout Saat DB Kosong / Metode Belum Dibuat (Disetujui User)
1. **Backend (`src/modules/pricing/pricing.service.ts:242`):**
   - Ganti pesan teknis `"Metode pengiriman 'cafe_courier' tidak ditemukan"` dengan pesan ramah pelanggan tanpa kode DB mentah.
   - Jika `preferredDeliveryType` tidak ada di DB tetapi masih ada metode aktif lain, otomatis gunakan metode aktif pertama.
2. **Frontend (`CheckoutView.vue`, `CheckoutFulfillmentSection.vue`, `CheckoutPaymentSheet.vue`):**
   - Ambil metode pengiriman aktif dari `GET /api/v1/shipping-methods` sejak awal Checkout.
   - Hapus seluruh kartu fallback hardcoded (`Kurir Kafe Rp 5.000`, `Estimasi GoSend Rp 12.000`, & metode bayar fallback palsu).
   - Hanya aktifkan tab **Pesan Antar** / **Ambil Sendiri** sesuai metode aktif di DB; bila 0 metode aktif, tampilkan empty state jujur & nonaktifkan tombol submit.

## Item 2 — Penyelarasan Formulir BottomSheet Admin (Hasil Audit 2026-11-27)
- Menunggu konfirmasi user dari [2026-11-27-inspektur-admin-bottomsheet-forms-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-27-inspektur-admin-bottomsheet-forms-audit.md):
  - Rombak 3 sheet yang melenceng (`ShippingMethodFormSheet`, `PaymentMethodFormSheet`, `AccountBroadcastNotificationsSheet`) ke gaya kanonis Sangray (`rounded-2xl bg-[#F7FAF8]`, switch pil, pill/radio card, sticky `#footer`, 0 jargon teknis `BIGINT`/`Archetype`/`firstSeenAt`).
  - Hapus input angka `Urutan Tampil` dari form (otomatis urut sesuai waktu dibuat).
  - Ganti checkbox native pada centang notifikasi di `AdminPromoFormSheet` & `AdminBannerFormSheet` menjadi switch pil Sangray.

## Disetujui user
Item 1: ya (dicatat dulu) | Item 2: menunggu diskusi user
