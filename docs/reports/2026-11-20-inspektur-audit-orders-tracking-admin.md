# Laporan Audit Konsistensi, Duplikasi & Kesiapan Fitur (Orders, Tracking, Rating, Invoice, Admin Order)

- **Tanggal:** 2026-11-20
- **Peran:** `role-inspektur` (Mode Audit Saja — Tanpa Mengubah Kode)
- **Cakupan Berkas:**
  1. `docs/glossary.md`
  2. `docs/contract/v2-order-syntax-contract.md`
  3. `frontend/src/components/v2/V2BottomNav.vue`
  4. `frontend/src/components/v2/V2FloatingOrderBar.vue`
  5. `frontend/src/components/v2/V2OrderReviewModal.vue`
  6. `frontend/src/views/OrdersV2View.vue`
  7. `frontend/src/views/TrackingV2View.vue`
  8. `frontend/src/views/InvoiceV2View.vue`
  9. `frontend/src/views/AdminOrdersV2View.vue`
  10. `frontend/src/views/AdminOrderDetailV2View.vue`

---

## 1. Bias / Inkonsistensi Istilah & Label Status

### A. Matriks Label Status Pesanan (`order.status`)

| Enum Resmi (`v2-order-syntax-contract.md:12`) | `V2FloatingOrderBar.vue` | `OrdersV2View.vue` | `TrackingV2View.vue` | `AdminOrdersV2View.vue` | `AdminOrderDetailV2View.vue` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `awaiting_payment` | `Menunggu Verifikasi Kasir` (`:93-96`, juga terima `awaiting_verification`) | `getAdminOrderStatusText(order.status)` (`:571`), estimasi `Segera selesaikan pembayaran...` (`:374`), CTA `Bayar Sekarang` (`:730`) | `Menunggu Verifikasi Kasir` (`:244-246`) | Chip filter `Belum Bayar` (`:160`), strip `BELUM BAYAR` (`:974`) | `getAdminOrderStatusText` (`:1009`), badge `BELUM BAYAR` (`:901`) |
| `placed` | `Pesanan Diterima` (`:100-103`) | `getAdminOrderStatusText` (`:571`) | `Pesanan Diterima` (`:250-253`) | `Pesanan Baru` (`:159, :289`) | `getAdminOrderStatusText` (`:1009`) |
| `confirmed` | `Dikonfirmasi Kafe` (`:106-109`) | `getAdminOrderStatusText` (`:571`) | `Dikonfirmasi Kafe` (`:256-259`) | `Diterima` (`:290`), digabung ke chip `Pesanan Baru` (`:203`) | `getAdminOrderStatusText` (`:1009`) |
| `preparing` | `Sedang Diracik` (`:112-115`) | `getAdminOrderStatusText` (`:571`), stepper `Diseduh` (`:389`) | `Sedang Diseduh Barista` (`:262-265`), stepper `Diseduh` (`:307`) | `Diracik` (`:161, :693`) | `getAdminOrderStatusText` (`:1009`) |
| `ready` | `Siap Diantar` / `Siap Diambil` (`:118-121`) | `getAdminOrderStatusText` (`:571`), stepper `Diantar` / `Siap` (`:390`) | `Siap Diambil / Diantar` (`:268-271`), stepper `Diantar` / `Siap` (`:308`) | `Siap Diantar` / `Siap Diambil` (`:291-293`), chip `Siap` (`:162`) | `Siap Diantar` / `Siap Diambil` (`:1093-1095`) |
| `delivering` | `Dalam Pengantaran` (`:124-127`) | `getAdminOrderStatusText` (`:571`) | `Kurir Sedang Mengantar` (`:274-277`) | `Sedang Diantar Kurir` (`:369`, aksi pasif) | `Sedang Diantar Kurir` (`:1106`, aksi pasif) |
| `completed` | `Pesanan Selesai • Beri Ulasan ⭐` (`:130-133`) | `getAdminOrderStatusText` (`:825`) | `Pesanan Selesai` (`:280-283`) | `Selesai` (`:1088`) | `Pesanan Selesai` (`:630`) |
| `cancelled` | — | `getAdminOrderStatusText` (`:825`) | `Pesanan Dibatalkan` (`:286-289`) | `Dibatalkan` (`:1081`) | `Pesanan Dibatalkan` (`:616`) |

### B. Temuan Inkonsistensi Istilah Domain
1. **`Diseduh` vs `Diracik` vs `Diproses`:**
   - Customer stepper (`OrdersV2View.vue:389`, `TrackingV2View.vue:307`) dan status `TrackingV2View.vue:264` memakai **`Diseduh`** (`Sedang Diseduh Barista`).
   - `V2FloatingOrderBar.vue:114` dan seluruh UI Admin (`AdminOrdersV2View.vue:161, 330, 335, 340, 693`, `AdminOrderDetailV2View.vue:1060, 1071`) memakai **`Diracik`** (`Sedang Diracik`, `Mulai Racik`).
   - Tab aktif Admin (`AdminOrdersV2View.vue:722`) dan fallback `TrackingV2View.vue:294` memakai **`Diproses`**.
2. **`Menunggu Pembayaran` vs `Menunggu Verifikasi Kasir`:**
   - `TrackingV2View.vue:246` dan `V2FloatingOrderBar.vue:96` melabeli semua `awaiting_payment` sebagai **`Menunggu Verifikasi Kasir`** (asumsi sudah bayar), sedangkan `OrdersV2View.vue:374, 730` memperlakukan `awaiting_payment` sebagai belum bayar (`Segera selesaikan pembayaran...`, tombol `Bayar Sekarang`).
3. **`Pesanan` vs `Orderan` vs `Order` vs `Transaksi`:**
   - Customer (`V2BottomNav.vue:12`, `OrdersV2View.vue:503`, `TrackingV2View.vue:528`) dan `AdminOrderDetailV2View.vue:537` memakai **`Pesanan`**.
   - `AdminOrdersV2View.vue:654, 777` memakai **`Orderan`** (`Orderan`, `Tidak ada orderan`), sementara `AdminOrdersV2View.vue:1588` & `AdminOrderDetailV2View.vue:1369` memakai **`Nomor Order`**, dan komentar kode `AdminOrdersV2View.vue:955` memakai **`Transaksi`**.
4. **`Struk` vs `Invoice`:**
   - `OrdersV2View.vue:753` dan `TrackingV2View.vue:1094` memakai **`Lihat Struk / Invoice`**, namun di riwayat `OrdersV2View.vue:866` memakai **`Lihat Invoice`**.
   - `InvoiceV2View.vue` mencampur kedua istilah: judul header **`Struk Pembayaran`** (`:370`), label kode **`No. Invoice`** (`:459`), teks WhatsApp **`*Struk Sangray*` + `No. Invoice`** (`:192-193`), dan deskripsi email **`Invoice resmi`** (`:852`).
5. **`GoSend` vs `GoSend Instan` vs `gosend_estimate`:**
   - Kontrak (`v2-order-syntax-contract.md:16`) dan `docs/glossary.md:10` menegaskan enum **`gosend_estimate`** (estimasi, bukan integrasi langsung), tetapi `TrackingV2View.vue:902` menampilkan **`GoSend Instan`**, sedangkan `OrdersV2View.vue:593, 709` menampilkan **`GOSEND`** / **`GoSend`**.
6. **Ketidaksinkronan Data Demo `SNG-88219`:**
   - `OrdersV2View.vue:99-116` (`totalAmount: 40000`, `productDiscountTotal: 5000`), `TrackingV2View.vue:71-85` (`customerName: 'Kang Jessy'`, `totalAmount: 45000`), dan `InvoiceV2View.vue:53-68` (`customerName: 'Rian Ramadhan'`, `totalAmount: 45000`) memiliki payload berbeda untuk `orderNumber` yang sama.
7. **Glosarium Belum Lengkap:**
   - `docs/glossary.md:1-15` belum membakukan padanan istilah UI (`Pesanan` vs `Orderan`, `Struk` vs `Invoice`, `Diseduh` vs `Diracik`, dan label status).

---

## 2. Duplikasi Kode & Logika

1. **Stepper Timeline 4-Langkah & Perbedaan Step `awaiting_payment`:**
   - Logika `getTimelineSteps` & markup stepper diduplikasi di `OrdersV2View.vue:353-393, 604-637` dan `TrackingV2View.vue:242-311, 773-805`.
   - **Inkonsistensi logika:** `OrdersV2View.vue:355-356` memetakan `awaiting_payment` ke **`step: 0`**, sedangkan `TrackingV2View.vue:247` memetakannya ke **`step: 1`**.
2. **Duplikasi Pembacaan `localStorage` Order & Bukti Bayar:**
   - `OrdersV2View.vue:270-293` membaca `sangray_v2_user_orders` + `sangray_v2_pending_payment_${o.orderNumber}` (tanpa `sangray_v2_payment_proofs`).
   - `TrackingV2View.vue:378-434` dan `InvoiceV2View.vue:296-323` menduplikasi pembacaan `sangray_v2_pending_payment_*` + `sangray_v2_payment_proofs` (tanpa `sangray_v2_user_orders`).
   - `AdminOrdersV2View.vue:384-396` dan `AdminOrderDetailV2View.vue:176-188` menduplikasi identik fungsi `getOrderPaymentProofUrl` untuk membaca `sangray_v2_payment_proofs`.
3. **Duplikasi Helper & BottomSheet di Dua View Admin:**
   - `formatCancellationReason` (`AdminOrdersV2View.vue:301-306` vs `AdminOrderDetailV2View.vue:169-174`).
   - `getCompletionNote` / `completionNoteText` (`AdminOrdersV2View.vue:308-317` vs `AdminOrderDetailV2View.vue:157-167`).
   - `handleProofKeydown`, `handleDirectPrint`, `handleDownloadReceipt`, `handleSendEmailReceipt` (`AdminOrdersV2View.vue:402-406, 606-636` vs `AdminOrderDetailV2View.vue:437-441, 464-493`).
   - Seluruh 4 BottomSheet (Cetak Struk, Verifikasi Pembayaran, Serah Terima Pickup, Konfirmasi GoSend) + Lightbox Bukti Transfer diduplikasi penuh di `AdminOrdersV2View.vue:1129-1780` dan `AdminOrderDetailV2View.vue:1145-1617`.
4. **Duplikasi Mapping `V2StoredOrder` untuk Review Modal:**
   - `OrdersV2View.vue:307-320` (`openReviewModal`) dan `TrackingV2View.vue:464-477` (`reviewModalOrder`) sama-sama memetakan ulang objek order ke `V2StoredOrder`.
5. **Duplikasi Formatting Inline Addons, Tanggal, dan Print Struk:**
   - Formatting addons inline diduplikasi di `TrackingV2View.vue:993-998` dan `InvoiceV2View.vue:594-599` (padahal `OrdersV2View.vue:28` sudah memakai `getItemCustomizationText` dari `@/utils/adminOrderHelpers`).
   - `formatDate` ditulis ulang di `TrackingV2View.vue:201-212`, `InvoiceV2View.vue:149-163`, dan `AdminOrderDetailV2View.vue:495-504`.
   - Template cetak `hidden print:block` diduplikasi di `TrackingV2View.vue:1110-1142` dan `InvoiceV2View.vue:974-1010`.

---

## 3. Kesiapan & Keterkaitan dengan Rencana Fitur Baru

### A. ETA (Estimasi Waktu Siap / Tiba)
- **Sudah ada sebagian (statis):**
  - `OrdersV2View.vue:372-383`: `getOrderEstimateText` hanya mengembalikan teks statis `'Estimasi siap dalam 12–15 mnt'`.
  - `TrackingV2View.vue:214-240`: `formatDeliverySchedule` menampilkan slot jadwal jika `deliverySlotStart` ada, atau `'Langsung diantar (20–35 menit)'` jika `deliveryTimingType === 'asap'` (bug minor: tetap tampil `'Langsung diantar...'` meski `orderType === 'pickup'`).
  - `InvoiceV2View.vue:515-517`: badge statis `'Est. 20–35 mnt'` untuk semua tipe order.
  - `AdminOrdersV2View.vue:136-137, 481`: sudah menyimpan `order.prepEstimateMinutes` (`10, 15, 20, 30`) saat menerima order `placed`.
- **Celah Integrasi:** `prepEstimateMinutes` belum dibaca di `OrdersV2View.vue` maupun `TrackingV2View.vue`, dan belum tersedia di `AdminOrderDetailV2View.vue:1053-1062`.

### B. Tombol "Pesan Lagi" (Re-order)
- **Sudah ada penuh di `OrdersV2View.vue:453-486, 869-880`:** fungsi `handleReorder(order)` sudah menambahkan item, varian, addons, catatan, dan `isPreorder` ke `cartStore`.
- **Catatan:** `TrackingV2View.vue:763-770` memiliki tombol bertuliskan `'Pesan Ulang'` pada banner `cancelled`, namun hanya mengarahkan ke `/v2/menu` tanpa mengisi keranjang. Implementasi fitur baru sebaiknya mengekstrak `handleReorder` ke util/store agar tidak duplikat.

### C. Rating Inline di Riwayat
- **Sudah ada via Modal:** `OrdersV2View.vue:813-818, 883-891` sudah menampilkan badge `★ 5.0 • Diulas` dan tombol `'Beri Ulasan ⭐'` yang membuka `V2OrderReviewModal.vue`. `TrackingV2View.vue:821-890` sudah menampilkan kartu ringkasan ulasan (bintang + tags + komentar).
- **Celah:** Di `OrdersV2View.vue` (tab riwayat), belum ada input rating inline langsung di kartu maupun tampilan `tags`/`comment` ulasan yang sudah tersimpan.

### D. Sub-tab / Filter Terjadwal (`scheduled` / `preorder`)
- **Admin:** `AdminOrdersV2View.vue:849-859` sudah menampilkan badge jadwal (`getScheduleBadgeLabel`), tetapi `activeFilterChips` (`:157-163`) hanya memfilter `status`, belum mendukung filter `Terjadwal` / `PO`.
- **Customer:** `OrdersV2View.vue:41-42, 523-550` hanya memiliki tab `Sedang Berjalan` vs `Riwayat Selesai`, belum memiliki sub-tab/filter terjadwal dan belum merender `deliverySlotStart`/`deliverySlotEnd` seperti di `TrackingV2View.vue:214-236`.

### E. Sinkronisasi Flow Admin Detail vs Customer & Kepatuhan Kontrak
1. **Perbedaan Aksi `placed` → `preparing` antar Halaman Admin:** `AdminOrdersV2View.vue:469-484` membuka BottomSheet `Terima Pesanan` (pilih `prepEstimateMinutes` + opsi `Tolak / Stok Habis`), sedangkan `AdminOrderDetailV2View.vue:1053-1062` langsung mengubah status ke `preparing` tanpa input estimasi menit.
2. **Perbedaan Mutasi `paymentStatus` saat GoSend Selesai:** `AdminOrderDetailV2View.vue:399` menetapkan `paymentStatus = 'paid'` saat GoSend `completed`, sedangkan `AdminOrdersV2View.vue:560` tidak mengubah `paymentStatus`.
3. **Pelanggaran / Sisa Legacy terhadap `v2-order-syntax-contract.md`:**
   - `V2FloatingOrderBar.vue:94`: masih menangani `awaiting_verification` (bukan enum resmi `v2-order-syntax-contract.md:12`).
   - `AdminOrdersV2View.vue:1119` & `AdminOrderDetailV2View.vue:619`: fallback `order.cancelReason` (kontrak `:42` melarang `cancelReason`, wajib `cancellationReason`).
   - `AdminOrdersV2View.vue:315` & `AdminOrderDetailV2View.vue:165`: fallback `order.completionNote` (kontrak `:67` menegaskan bukan kolom terpisah).
   - `AdminOrderDetailV2View.vue:148`: membaca `order.value?.discountAmount` (kontrak `:35` memakai `productDiscountTotal`).
   - `TrackingV2View.vue:75` & `InvoiceV2View.vue:58`: menaruh `deliveryTimingType` di root object, bukan di `order.delivery.deliveryTimingType` (kontrak `:47`).
