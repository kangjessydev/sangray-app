# Laporan Peran Frontend: Halaman Checkout V2 (`/v2/checkout`) — Fase 2

- **Tanggal:** 2026-11-15
- **Peran:** `role-frontend`
- **Status:** Selesai & Terverifikasi Build

## 1. Ringkasan Pekerjaan

Fase 2 menghubungkan **Checkout V2 (`/v2/checkout`)** pada `frontend/src/views/CheckoutV2View.vue` ke API backend transaksi Sangray yang sama dengan V1 (`POST /promotions/validate` dan `POST /checkout`) serta mengarahkan hasil pesanan langsung ke `/v2/invoice`.

## 2. Perubahan yang Dilakukan

1. **`frontend/src/views/CheckoutV2View.vue`**
   - Mengintegrasikan validasi kupon promo ke `POST /promotions/validate` (dengan fallback lokal saat offline untuk kode preview).
   - Mengintegrasikan submit order ke `POST /checkout` dengan header `Idempotency-Key`, payload lengkap (`customerName`, `customerPhone`, `orderType`, `deliveryTimingType`, `deliverySlotStart`/`End`, `deliveryAddress`, `latitude`, `longitude`, `deliveryType`, `paymentMethodCode`, `promoCode`, `items`).
   - Menambahkan state `submitting` (`Memproses...` + disable tombol untuk mencegah double-submit) dan penanganan pesan error.
   - Mengosongkan `useCartStore()` setelah sukses dan langsung menavigasi ke `/v2/invoice?code=<orderNumber>&t=<rawAccessToken>`.

2. **`CHANGELOG.md`**
   - Mencatat penyelesaian Fase 2 Checkout V2 di bagian `[Unreleased] -> ### Ditambahkan`.

## 3. Verifikasi & Bukti

- **Command:** `npm --prefix frontend run build` (`vue-tsc -b && vite build`)
- **Hasil (`task-8310`):**
  - Exit code: `0`
  - `✓ 2316 modules transformed.`
  - `✓ built in 14.10s`
  - `dist/assets/CheckoutV2View-DMCeCXiF.js` (`33.60 kB`).
