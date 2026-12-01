# Brief Handoff: Tambah Dummy Order Admin untuk 3 Metode Bayar & Semua Skenario Status Pembayaran

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-17
- **Status:** `open`
- **Prioritas:** Tinggi (dibutuhkan user untuk menguji kartu orderan & verifikasi pembayaran di Admin)

## Ruang Lingkup Perubahan

### 1. `frontend/src/utils/adminOrderHelpers.ts` (`DEMO_ADMIN_ORDERS`)
Lengkapi `DEMO_ADMIN_ORDERS` agar mencakup 3 metode pembayaran (`cash`, `gopay_qris`, `bank_transfer`) serta seluruh skenario yang diminta user:
1. **COD (`cash`) - Pesanan Baru (`placed`):** `ord-demo-1004` (sudah ada, pertahankan).
2. **QRIS (`gopay_qris`) - Belum Bayar (`awaiting_payment`, tanpa bukti):** tambahkan `ord-demo-1006` (`paymentStatus: 'unpaid'`, `status: 'awaiting_payment'`, tanpa `paymentProofUrl`).
3. **Transfer Bank (`bank_transfer`) - Belum Bayar & Belum Upload Bukti (`awaiting_payment`, tanpa bukti):** tambahkan `ord-demo-1008` (`paymentStatus: 'unpaid'`, `status: 'awaiting_payment'`, tanpa `paymentProofUrl`).
4. **Transfer Bank (`bank_transfer`) - Sudah Upload Bukti Dummy (`awaiting_payment`, ada `paymentProofUrl: DEMO_TRANSFER_PROOF_SVG`):** `ord-demo-1005` (sudah ada, pertahankan dan pastikan `customerNote` / `statusHistories` mencerminkan pelanggan sudah mengirim bukti transfer).
5. **QRIS (`gopay_qris`) - Lunas (`placed`, `paymentStatus: 'paid'`):** `ord-demo-1007` (sudah ada, pertahankan).
6. **Gagal Karena Habis Waktu (`cancelled`):** tambahkan `ord-demo-1002` (`paymentMethodCodeSnapshot: 'gopay_qris'`, `paymentStatus: 'unpaid'`, `status: 'cancelled'`, `cancelReason: 'Batas waktu pembayaran habis (Expired otomatis)'`).
7. **Selesai (`completed`):** `ord-demo-1001` (sudah ada, pertahankan).

### 2. `frontend/src/views/AdminOrdersV2View.vue`
- Pada kartu order aktif berstatus `awaiting_payment` (strip pembayaran `BELUM BAYAR • ...`), jika `getOrderProofUrl(order)` tersedia (bukti transfer sudah diunggah), tampilkan indikator ringkas (mis. pill/badge `Bukti Ada` di sebelah kanan atau keterangan `Bukti Terunggah`) agar admin bisa langsung membedakan mana pesanan transfer bank yang sudah upload bukti dan mana yang belum sebelum membuka BottomSheet `Verifikasi Pembayaran`.

## Batasan
- Hanya ubah `frontend/src/utils/adminOrderHelpers.ts` dan `frontend/src/views/AdminOrdersV2View.vue`.
- Jangan sentuh `src/` (backend) maupun `CourierV2View.vue`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
