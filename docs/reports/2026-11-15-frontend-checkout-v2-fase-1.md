# Laporan Peran Frontend: Halaman Checkout V2 (`/v2/checkout`) — Fase 1

- **Tanggal:** 2026-11-15
- **Peran:** `role-frontend`
- **Status:** Selesai & Terverifikasi Build

## 1. Ringkasan Pekerjaan

Membangun **Checkout V2 (`/v2/checkout`) — Fase 1** dengan tata letak ramping dan hemat ruang vertikal ala *Fore Coffee / GrabFood*, membuang elemen berulang serta halusinasi poin/dompet internal, dan menghubungkan seluruh alur checkout dari halaman V2 ke `/v2/checkout`.

## 2. Perubahan yang Dilakukan

1. **`frontend/src/views/CheckoutV2View.vue`** *(Baru)*
   - Header sticky bersih + switcher `Pesan Antar | Ambil Mandiri`.
   - Kartu Penerima & Alamat yang tersinkron ke `useGuestProfileStore()`, dengan tombol **Ubah** (BottomSheet Data Penerima) dan **Pin Peta** (`V2AddressMapSheet` tanpa membuka peta lebar di halaman utama).
   - Pilihan layanan antar sejajar 2 kolom (`Kurir Kafe` Rp 5.000 vs `GoSend` Rp 12.000) + 1-baris Waktu Pemenuhan (BottomSheet jadwal).
   - Ringkasan Pesanan (`useCartStore()`) dengan stepper inline, tombol `Ubah` (`/v2/menu/:slug?editCartItemId=...`), dan `Hapus`.
   - **Smart Cross-Sell Upsell:** Merekomendasikan pastry saat keranjang berisi minuman, atau minuman *best seller* saat keranjang hanya berisi pastry, dan menyembunyikan item yang sudah ada di keranjang.
   - 1-baris Kupon Promo & 1-baris Metode Pembayaran (`QRIS / GoPay`, `Transfer Bank`, `Tunai / COD`) lewat BottomSheet, rincian pembayaran (`tabular-nums`), dan sticky bottom bar bersih (`Total Tagihan` + `Pesan Sekarang`).

2. **`frontend/src/router/index.ts` & Views V2**
   - Mendaftarkan `/v2/checkout` (`checkout-v2`).
   - Mengarahkan `handleCheckout()` di `HomeV2View.vue`, `MenuV2View.vue`, `OrdersV2View.vue`, dan `PromoV2View.vue` ke `/v2/checkout`.

## 3. Verifikasi & Bukti

- **Command:** `npm --prefix frontend run build` (`vue-tsc -b && vite build`)
- **Hasil (`task-8283`):**
  - Exit code: `0`
  - `✓ 2316 modules transformed.`
  - `✓ built in 14.11s`
  - `dist/assets/CheckoutV2View-ClC7Rzz-.js` (`31.84 kB`).
