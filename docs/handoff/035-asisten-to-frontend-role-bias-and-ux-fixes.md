# Brief Handoff: Perbaikan Pemisahan Peran (Anti-Bias) & UX Orderan vs Kurir

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-17
- **Status:** `open`
- **Prioritas:** Tinggi (tindak lanjut temuan audit `role-inspektur`)

## Latar Belakang
Audit `role-inspektur` menemukan beberapa bias peran dan inkonsistensi UX antara halaman **Orderan (Kasir/Bar/Dapur)** (`AdminOrdersV2View.vue`) dan **Kurir** (`CourierV2View.vue`). User menyetujui perbaikan seluruh temuan utama tersebut.

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/AdminOrdersV2View.vue`
- **Pisahkan `awaiting_payment` dari KPI `"Baru"` (`summaryMetrics`):**
  - Hitung `newCount` hanya untuk `o.status === 'placed'` (pesanan yang benar-benar siap diterima Bar/Dapur).
  - Hitung `awaitingPaymentCount` secara terpisah untuk `o.status === 'awaiting_payment'` (dapat ditampilkan sebagai sub-teks ringkas di bawah `Baru`, mis. `+X blm bayar` jika > 0, sehingga angka utama KPI `Baru` tetap murni `placed` dan sinkron dengan chip filter `"Pesanan Baru"`).
- **Hapus navigasi terselubung ke `/v2/kurir`:**
  - Untuk order `cafe_courier` berstatus `ready` atau `delivering`, jangan panggil `router.push('/v2/kurir')` pada tombol aksi utama kartu orderan. Tampilkan sebagai indikator/pill pasif non-navigasi (mis. *"Menunggu Kurir Kafe"* / *"Sedang Diantar Kurir"*) agar Kasir/Barista tidak terlempar keluar dari konteks kerjanya.
- **Lengkapi modal `"Terima Pesanan"` (`isAcceptOrderSheetOpen`):**
  - Tampilkan `item.note` per item (mis. *Es dipisah*) dan `cleanNote` pelanggan di ringkasan modal sebelum barista menekan terima atau tolak.
- **Tampilkan info kembalian / uang pas COD di kartu aktif:**
  - Manfaatkan hasil `parseOrderNoteAndCod(order.customerNote, order.totalAmount)` pada strip tagihan COD kartu aktif untuk menampilkan ringkasan *Uang Pas* atau *Kembalian Rp ...* bila tersedia.

### 2. `frontend/src/views/CourierV2View.vue`
- **Filter ketat order Kurir Kafe (Anti-bocor GoSend & `awaiting_payment`):**
  - Di `fetchCourierOrders` (dan filter data), pastikan hanya order dengan `o.orderType === 'delivery' && o.deliveryType !== 'gosend' && o.deliveryType !== 'gosend_estimate'` yang diproses untuk Kurir Kafe, serta jangan masukkan `awaiting_payment` ke tugas aktif kurir.
  - Perbarui `DEMO_COURIER_ORDERS` agar tidak menduplikasi order GoSend (`SG-20261113-1007` di `adminOrderHelpers.ts`); gunakan order `cafe_courier` yang valid.
- **Guard `order.paymentStatus === 'paid'` untuk badge `"LUNAS"`:**
  - Ganti `v-else` pada strip pembayaran kartu Kurir menjadi `v-else-if="order.paymentStatus === 'paid'"`, dan sediakan tampilan fallback peringatan (*Belum Terverifikasi Kasir*) apabila non-COD belum `paid`.
- **Keluarkan `preparingOrders` dari counter `activeOrdersCount`:**
  - Badge/counter tab `Aktif (N)` hanya menghitung tugas siap/sedang antar (`readyAndDeliveringOrders.length`), sementara `preparingOrders` tetap dapat ditampilkan sebagai info pasif *"Menunggu Bar"* di bawahnya tanpa menggelembungkan jumlah tugas aktif kurir.
- **Perbaiki bias ikon & konsolidasi helper:**
  - Ganti ikon header Kurir dari `<Coffee />` menjadi `<Bike />`.
  - Gunakan helper terpusat dari `@/utils/adminOrderHelpers` (`getInitials`, `parseDeliveryAddress`, `parseOrderNoteAndCod`, `formatElapsedTime`, `formatDeliveryTiming`, serta `getAdminPaymentMethodText` atau pastikan `gopay_qris` dikenali sebagai `'QRIS'`) untuk menghilangkan duplikasi helper di `CourierV2View.vue`.

## Batasan
- Hanya ubah `frontend/src/views/AdminOrdersV2View.vue` dan `frontend/src/views/CourierV2View.vue` (serta `frontend/src/utils/adminOrderHelpers.ts` hanya jika perlu ekspor tambahan).
- Jangan sentuh `src/` (backend).

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
