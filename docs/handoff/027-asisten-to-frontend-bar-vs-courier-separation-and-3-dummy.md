# Brief: Pemisahan Tegas Peran Bar/Kitchen vs Kurir & Penyederhanaan 3 Data Dummy

- **Untuk:** role-frontend   **Dari:** role-asisten   **Tanggal:** 2026-11-17
- **Disetujui user:** ya

## Tujuan
Menghilangkan bias peran kurir dari halaman Bar/Kitchen (`AdminOrdersV2View.vue` & `AdminOrderDetailV2View.vue`) agar kasir/barista hanya fokus sampai penyerahan pesanan, serta menyederhanakan `DEMO_ADMIN_ORDERS` menjadi 3 pesanan aktif dengan variasi status bayar & layanan berbeda (+ 1 riwayat).

## Konteks
- Hasil audit peran oleh `/role-asisten` dan disetujui user pada 2026-11-17.
- Tetap **Frontend-only + data dummy** (tidak mengubah backend `src/` maupun `CourierV2View.vue`).

## Yang diminta
1. **`frontend/src/utils/adminOrderHelpers.ts` (Sederhanakan `DEMO_ADMIN_ORDERS`):**
   - Simpan **3 kartu aktif** di `DEMO_ADMIN_ORDERS`:
     1. `ord-demo-1004` — `placed` (`Pesanan Baru`), `COD` (`unpaid`), `Kurir Kafe` (`cafe_courier`), lengkap dengan catatan per-item & catatan transaksi.
     2. `ord-demo-1005` — `awaiting_payment` (`Menunggu Bayar`), `Transfer Bank` (`unpaid`), `Pickup`.
     3. `ord-demo-1007` — `placed` (`Pesanan Baru`), `QRIS` (`paid`), `GoSend` (`gosend_estimate`), dengan `> 2` item (termasuk variasi addon & `note` item) untuk menguji smooth expand.
   - Simpan **1 kartu riwayat** (`ord-demo-1001`, `completed`).
2. **`frontend/src/views/AdminOrdersV2View.vue` (Hapus Bias Kurir):**
   - Hapus BottomSheet `Selesaikan Pengantaran (Titip Satpam)` yang sebelumnya muncul untuk `delivering` (itu wilayah Kurir di `/v2/kurir`).
   - Pada `getPrimaryActionConfig` & `handlePrimaryOrderAction`:
     - `awaiting_payment` → `Cek Mutasi / Konfirmasi` (buka BottomSheet Verifikasi Pembayaran).
     - `placed` → `Terima & Racik →` (buka BottomSheet Terima Pesanan + estimasi waktu siap).
     - `confirmed` → `Mulai Racik →` (1-tap ke `preparing`).
     - `preparing` → `Selesai Diracik (Siap)` (1-tap ke `ready`).
     - `ready`:
       - Jika **`Pickup`**: `Serahkan ke Pelanggan` (buka BottomSheet Serahkan Pesanan Pickup → `completed`).
       - Jika **`GoSend`** (`deliveryType === 'gosend_estimate'`): `Serahkan ke Driver GoSend` (konfirmasi/1-tap → `delivering` atau `completed` — serah terima ke driver eksternal).
       - Jika **`Kurir Kafe`**: **TIDAK ada tombol `Mulai Antar →`**; tampilkan tombol/info netral **`Menunggu Kurir Kafe`** (yang bisa mengarahkan ke `/v2/kurir` jika diklik, atau info status menunggu kurir).
     - `delivering`: untuk `GoSend` tampilkan `Tandai Selesai` (opsional jika driver sudah jalan), sedangkan untuk `Kurir Kafe` tampilkan badge/tombol `Sedang Diantar Kurir` (mengarah ke `/v2/kurir`).
3. **`frontend/src/views/AdminOrderDetailV2View.vue`:**
   - Selaraskan Sticky Bottom Bar agar tidak memunculkan aksi kurir (`Mulai Antar` / `Selesaikan Pengantaran`) untuk order `Kurir Kafe` yang sudah `ready`/`delivering` — cukup tampilkan info/pintasan `Pantau di Tab Kurir` (`/v2/kurir`), sementara `Pickup` dan `GoSend` tetap bisa diselesaikan dari kasir/bar.

## Di luar cakupan
- Tidak mengubah `src/` (backend) maupun `CourierV2View.vue`.

## Kriteria selesai
1. `DEMO_ADMIN_ORDERS` berisi 3 order aktif (`COD + Kurir Kafe`, `Belum Bayar + Pickup`, `Lunas QRIS + GoSend`) + 1 order riwayat.
2. Tidak ada lagi tombol/BottomSheet pengantaran kurir (`Mulai Antar`, `Titip Satpam`) di halaman Orderan Bar/Kitchen.
3. `npm --prefix frontend run build` (`vue-tsc -b && vite build`) keluar dengan exit code `0`.

## Pertanyaan terbuka
- Tidak ada.
