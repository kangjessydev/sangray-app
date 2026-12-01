# Brief Handoff: BottomSheet Konfirmasi GoSend & Dummy 3 Metode Pengiriman Siap Uji

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-17
- **Status:** `open`
- **Prioritas:** Tinggi (dibutuhkan user untuk menguji alur 3 metode pengiriman berbeda di Admin & Kurir)

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/AdminOrdersV2View.vue` (BottomSheet Konfirmasi GoSend)
- Tambahkan BottomSheet konfirmasi khusus **GoSend** (konsisten gaya V2 dengan BottomSheet `Pickup` & `Terima Pesanan`, ikon Lucide tanpa emoji, dukungan tombol `Escape` / backdrop):
  - **Saat status `ready` dan klik `"Serahkan ke Driver GoSend"`:**
    - Jangan langsung mengubah status dalam 1 klik; buka BottomSheet konfirmasi yang menampilkan `#orderNumber`, nama pelanggan, alamat antar (`parseDeliveryAddress`), serta input opsional `Catatan / Info Driver GoSend` (mis. nama driver / plat / link resi, boleh dikosongkan).
    - Saat tombol **"Ya, Serahkan ke Driver"** ditekan, ubah `order.status = 'delivering'` (simpan info driver bila diisi) dan tampilkan toast sukses.
  - **Saat status `delivering` dan klik `"Tandai Selesai"`:**
    - Buka BottomSheet konfirmasi penyelesaian GoSend (konfirmasi bahwa pesanan telah diterima pelanggan) sebelum mengubah `order.status = 'completed'` dan `order.completionNote = 'Diserahkan via GoSend...'`.

### 2. `frontend/src/utils/adminOrderHelpers.ts` (`DEMO_ADMIN_ORDERS`)
- Tambahkan data dummy agar user dapat langsung menguji **3 metode pengiriman berbeda** pada kondisi **Siap (`ready`)** (selain data `placed` & `awaiting_payment` yang sudah ada):
  1. **`ord-demo-1009` (`#SG-20261113-1009`):** `orderType: 'pickup'`, `status: 'ready'`, `paymentStatus: 'paid'` (`gopay_qris`) — untuk tes BottomSheet **Serahkan ke Pelanggan**.
  2. **`ord-demo-1010` (`#SG-20261113-1010`):** `orderType: 'delivery'`, `deliveryType: 'gosend_estimate'`, `status: 'ready'`, `paymentStatus: 'paid'` (`gopay_qris`) — untuk tes BottomSheet **Serahkan ke Driver GoSend** -> **Tandai Selesai**.
  3. **`ord-demo-1011` (`#SG-20261113-1011`):** `orderType: 'delivery'`, `deliveryType: 'cafe_courier'`, `status: 'ready'`, `paymentStatus: 'paid'` (`bank_transfer`) — untuk tes indikator pasif **Menunggu Kurir Kafe** di Admin (dan selaras dengan tab Kurir).

## Batasan
- Hanya ubah `frontend/src/views/AdminOrdersV2View.vue` dan `frontend/src/utils/adminOrderHelpers.ts`.
- Jangan sentuh `src/` (backend) maupun `CourierV2View.vue`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
