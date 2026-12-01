# Handoff 010: asisten → backend (Fase 7: Modul Payments & Instruksi Pembayaran)

- **Dari:** role-asisten   **Untuk:** role-backend
- **Tanggal:** 2026-11-12
- **Status:** done
- **Prioritas:** tinggi

## Tujuan
Membangun modul pembayaran (*Payments Module*): menyediakan instruksi pembayaran publik (Transfer Bank Pribadi & GoPay/QRIS Merchant), pelacakan status pembayaran pesanan, serta antarmuka administrasi bagi kasir/admin untuk mengonfirmasi penerimaan dana secara manual.

## Ketentuan Bisnis & Arsitektur (ADR-007)
1. **Instruksi Pembayaran Publik (`GET /api/v1/payments/instructions/:orderNumber?token=...`):**
   - Terproteksi token akses pesanan tamu (`accessTokenHash`).
   - Jika metode pesanan `bank_transfer`: Mengembalikan detail nama bank, nomor rekening, nama pemilik rekening, nominal tepat, dan panduan transfer.
   - Jika metode pesanan `gopay_qris`: Mengembalikan informasi QRIS merchant, nominal transfer, dan panduan pembayaran.
   - Jika metode pesanan `cash`: Menampilkan informasi pembayaran tunai saat barang diterima / di kasir.
2. **Pengaturan Rekening & QRIS Dinamis:**
   - Disimpan di tabel `app_settings` (dengan fallback nilai default yang bisa diubah admin).
   - Endpoint Admin `GET & PUT /api/v1/admin/payments/settings` (diproteksi `AdminAuthGuard`).
3. **Konfirmasi Pembayaran Manual Admin (`POST /api/v1/admin/payments/:orderId/confirm`):**
   - Kasir/Admin memeriksa mutasi bank / notifikasi GoPay di HP.
   - Mengubah `orders.payment_status` menjadi `'paid'` dan `orders.status` menjadi `'confirmed'`.
   - Membuat/memperbarui entri pada tabel `payments` dengan `status = 'paid'`, `paidAt = now()`, dan `transactionReference`.
   - Mencatat jejak audit ke tabel `order_status_histories`.

## Kriteria Selesai
- `npm run lint` dan `npm test` sukses tanpa error.
- Pengujian otomatis mencakup instruksi pembayaran, proteksi token, dan konfirmasi manual admin.
