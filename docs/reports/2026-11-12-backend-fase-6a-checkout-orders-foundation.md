# Laporan: Penyelesaian Fase 6A - Fondasi Checkout, Idempotensi, & Transaksi Order Atomik

- **Peran:** role-backend
- **Tanggal:** 2026-11-12
- **Topik:** Pembangunan DTO Checkout Zod, Auto-seed Metode Pembayaran, Validasi Batas COD Rp 50.000 (ADR-007), Token Akses Pelacakan Aman, dan Transaksi Database Atomik

---

## 1. Ringkasan Eksekutif
Fase 6A (Fondasi Modul Orders & Checkout) telah berhasil dibangun dan lulus kompilasi TypeScript (`tsc --noEmit`).

Implementasi pada tahap ini mencakup:
1. **Validasi Skema Checkout Zod (`orders.dto.ts`):**
   - Mendukung pemesanan `pickup` dan `delivery` untuk tamu (*guest checkout*).
   - Validasi ketat nomor telepon Indonesia (`phoneRegex`: `+62` / `62` / `08...`).
   - Validasi kondisional pengiriman: jika `orderType === 'delivery'`, field `deliveryAddress`, koordinat `latitude`/`longitude`, dan `deliveryType` (`cafe_courier` | `gosend_estimate`) wajib diisi.
2. **Auto-seed Metode Pembayaran (`orders.repository.ts`):**
   - Auto-seed 3 metode pembayaran resmi Sangray:
     - `cash`: Tunai / COD (Maks. Rp 50.000)
     - `bank_transfer`: Transfer Bank (Rekening Pribadi)
     - `gopay_qris`: GoPay / QRIS Merchant
3. **Penerapan Batas COD Rp 50.000 (ADR-007):**
   - Jika pelanggan memilih metode `cash` dan `totalAmount > 50.000`, sistem secara otomatis menolak dengan pesan informatif:
     *"Metode pembayaran Tunai / COD hanya berlaku untuk pesanan dengan total maksimal Rp 50.000. Untuk pesanan di atas Rp 50.000, silakan pilih Transfer Bank atau GoPay/QRIS."*
4. **Keamanan Pelacakan Pesanan (*Guest Order Security*):**
   - Menghasilkan token acak aman 32-byte (`rawAccessToken`).
   - Hash SHA-256 disimpan di database (`orders.access_token_hash`).
   - Token mentah dikembalikan kepada pembeli dalam tautan pelacakan `/orders/:orderNumber?token=...`.
5. **Mitigasi Jaringan & Idempotensi Ganda:**
   - Verifikasi tabel `idempotency_keys` (masa berlaku 24 jam) untuk mendeteksi pengiriman ulang request body yang sama persis.
   - Deteksi *conflict* jika `Idempotency-Key` dipakai ulang dengan data payload berbeda.
6. **Transaksi Database Atomik (Zero Data Corruption):**
   - Transaksi tunggal Drizzle ORM yang mengunci dan menyalin snapshot produk, snapshot varian, snapshot addon, kalkulasi ongkir & kupon promo, entri deliveries, riwayat status awal (`placed`), serta rekaman kunci idempotensi.

---

## 2. Berkas yang Dibuat
1. [`src/modules/orders/orders.dto.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts) (88 baris)
2. [`src/modules/orders/orders.repository.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts) (393 baris)

---

## 3. Bukti Verifikasi
```text
$ npx tsc --noEmit
(Exit Code 0 — Typecheck lulus 100%)
```

---

## 4. Tahap Selanjutnya (Fase 6B)
- Membangun `src/modules/orders/orders.controller.ts` (Endpoint `POST /api/v1/checkout`, `GET /api/v1/orders/:orderNumber` dengan verifikasi token hash, dan endpoint Admin untuk update status pesanan).
- Membangun `src/modules/orders/orders.module.ts` dan mendaftarkannya ke `AppModule`.
- Menulis pengujian otomatis `src/modules/orders/orders.spec.ts` (menguji checkout sukses, penolakan COD di atas 50rb, dan pengulangan Idempotency Key).
