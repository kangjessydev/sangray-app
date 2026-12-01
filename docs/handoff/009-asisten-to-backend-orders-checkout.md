# Handoff 009: asisten → backend (Fase 6: Modul Checkout & Orders Engine)

- **Dari:** role-asisten   **Untuk:** role-backend
- **Tanggal:** 2026-11-12
- **Status:** done
- **Prioritas:** tinggi

## Tujuan
Membangun modul inti transaksi pemesanan (*Checkout & Orders*): pembuatan pesanan tamu (*guest checkout*), verifikasi idempotensi (*Idempotency-Key*), perhitungan subtotal & snapshot harga atomik, pembuatan token pelacakan pesanan (*access token hash*), serta pencatatan status pengiriman dan riwayat status pesanan.

## Ketentuan Bisnis & Arsitektur (Sesuai `prompt.md`, ADR-006, & ADR-007)
1. **Guest Checkout Only:**
   - Tidak ada registrasi/akun pelanggan maupun buku alamat.
   - Pelanggan hanya memasukkan: `customerName`, `customerPhone` (E.164 / standar ID `08...`), `customerNote?`, `orderType` (`pickup` | `delivery`).
   - Jika delivery: wajib menyertakan `deliveryAddress`, `latitude`, `longitude`, dan `deliveryType` (`cafe_courier` | `gosend_estimate`).
2. **Kunci Idempotensi (`Idempotency-Key` Header):**
   - Header `Idempotency-Key` wajib disertakan pada permintaan pembuatan pesanan (`POST /api/v1/checkout`).
   - Mencegah *double-charge* atau pesanan ganda akibat kendala jaringan seluler pembeli.
   - Jika key yang sama dikirim ulang dengan payload yang sama dalam masa berlaku 24 jam, kembalikan respon order yang sudah tersimpan tanpa membuat pesanan baru.
3. **Snapshot Harga & Transaksi Atomik (Zero Data Corruption):**
   - Seluruh harga (`subtotal`, `deliveryFee`, `deliveryDiscount`, `productDiscountTotal`, `totalAmount`, snapshot item, snapshot addon) dihitung di sisi backend dan disimpan sebagai `bigint`.
   - Nama produk, harga dasar, nama varian, penyesuaian harga varian, dan addon disalin sebagai snapshot pada `order_items` dan `order_item_addons`.
   - Transaksi database wajib atomik: jika salah satu gagal, seluruh transaksi di-rollback.
4. **Validasi Metode Pembayaran & Batas COD Rp 50.000 (ADR-007):**
   - Auto-seed 3 metode pembayaran di tabel `payment_methods`: `cash` (COD / Bayar di Kasir), `bank_transfer` (Transfer Rekening Pribadi), `gopay_qris` (GoPay / QRIS Merchant).
   - Aturan Bisnis: Jika `totalAmount > 50.000`, metode pembayaran `cash` DITOLAK oleh sistem (wajib memilih `bank_transfer` atau `gopay_qris`).
5. **Dukungan Kupon Promo / Subsidi Ongkir (ADR-007):**
   - Mendukung kode promo (`promoCode`) yang diverifikasi terhadap tabel `promotions`.
   - Menghitung diskon produk atau subsidi ongkir sesuai `minimum_subtotal` dan `deliveryScope`.
6. **Token Akses Pelacakan Pesanan (*Guest Order Security*):**
   - Hasilkan secure random token 32-byte (hex/base64url).
   - Di database `orders.access_token_hash` simpan hash SHA-256 dari token tersebut.
   - Kembalikan token asli dalam respon checkout bersama URL pelacakan (misal: `/orders/:orderNumber?token=...`).
7. **Phase-Gating Plan:**
   - **Fase 6A:** DTO Zod Checkout & Promosi, Auto-seed `payment_methods`, validasi batas COD Rp 50.000, Repository Order Creation atomik, hashing token pelacakan, dan logika idempotensi.
   - **Fase 6B:** HTTP Controller (`POST /api/v1/checkout`, `GET /api/v1/orders/:orderNumber`), Admin Order Controller (update status), integrasi `AppModule`, dan automated test suite.

## Kriteria Selesai
- `npm run lint` dan `npm run build` sukses 0 error.
- Transaksi pembuatan order berhasil diuji melalui unit & integration test.
- Idempotensi ganda terverifikasi berhasil mengembalikan order yang sama.
