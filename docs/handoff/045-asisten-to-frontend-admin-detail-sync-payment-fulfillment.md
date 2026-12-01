# Brief Handoff: Sinkronkan Alur Pembayaran & Pengiriman di Detail Pesanan Admin (`AdminOrderDetailV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (menyamakan 100% perilaku pembayaran & pengiriman antara `AdminOrdersV2View.vue` dan `AdminOrderDetailV2View.vue`)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminOrderDetailV2View.vue`)

1. **Verifikasi Pembayaran & Preview Bukti Transfer (`awaiting_payment` / non-COD unpaid):**
   - Ambil `paymentProofUrl` dari `order.paymentProofUrl` maupun fallback `localStorage` (`sangray_v2_payment_proofs`) dengan logika yang sama seperti `AdminOrdersV2View.vue`.
   - Pada Kartu Rincian Tagihan: bila `paymentProofUrl` tersedia (atau status `awaiting_payment`), tampilkan ringkasan status bukti transfer (thumbnail kecil / tombol lihat bukti yang dapat diperbesar via lightbox modal, atau keterangan belum ada unggahan bukti).
   - Pada BottomSheet `Konfirmasi Pembayaran Lunas` (`isPaymentConfirmSheetOpen`):
     - Tampilkan info pelanggan, metode bayar, nominal tagihan (`tabular-nums`), dan kotak **Bukti Transfer / Mutasi** (thumbnail bukti dengan tap-to-enlarge ke lightbox jika ada, atau panduan cek mutasi rekening / riwayat QRIS jika belum ada).
     - Sediakan 2 aksi: **"Ya, Dana Sudah Masuk (Lunas)"** (ubah `paymentStatus = 'paid'` dan jika `status === 'awaiting_payment'` lanjut ke `'placed'`) dan **"Tolak / Batalkan Order"** (arahkan ke sheet pembatalan / batalkan order).

2. **Banner Status `cancelled` / Expired & `completed`:**
   - Jika `order.status === 'cancelled'`, tampilkan banner alasan pembatalan (`order.cancelReason || 'Dibatalkan oleh sistem / kasir'`) di bagian atas (di bawah kartu Nomor Pesanan) agar kondisi order gagal/expired langsung terlihat jelas.

3. **Sinkronkan Sticky Bottom Action Bar dengan 3 Metode Pengiriman + Alur Dapur:**
   - **`placed`:** samakan menjadi **"Terima & Racik →"** (buka BottomSheet konfirmasi atau langsung ke `preparing` dengan catatan riwayat yang rapi; jika memakai modal konfirmasi, cukup ringkas atau langsung konfirmasi ke `preparing` agar konsisten dengan `AdminOrdersV2View.vue`, tetap pertahankan dukungan `confirmed` jika data API menggunakannya).
   - **`Kurir Kafe` (`isCafeCourierOrder && (ready || delivering)`):** ubah tombol `Pantau di Tab Kurir` yang melempar ke `/v2/kurir` menjadi **indikator pasif non-navigasi** (*Menunggu Kurir Kafe* / *Sedang Diantar Kurir*) seperti di `AdminOrdersV2View.vue`.
   - **`GoSend` (`isGoSendOrder`):**
     - Saat `ready`: tombol **"Serahkan ke Driver GoSend"** membuka BottomSheet konfirmasi GoSend (info order, alamat, input opsional `Catatan / Info Driver GoSend`) → ubah ke `delivering` (dan simpan `order.gosendDriverNote`).
     - Saat `delivering`: tombol **"Tandai Selesai"** membuka BottomSheet konfirmasi penyelesaian GoSend → ubah ke `completed` (`completionNote`).
   - **`Pickup` (`order.orderType !== 'delivery' && ready`):**
     - Tombol **"Serahkan ke Pelanggan"** membuka BottomSheet konfirmasi serah terima Pickup (peringatan bila belum lunas) → ubah ke `completed` (`paymentStatus = 'paid'`, `completionNote = 'Diserahkan langsung ke pelanggan'`).

## Batasan
- Hanya ubah `frontend/src/views/AdminOrderDetailV2View.vue`.
- Jangan sentuh `src/` (backend) maupun `CourierV2View.vue`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
