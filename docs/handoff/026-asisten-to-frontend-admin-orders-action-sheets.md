# Brief: BottomSheet Konfirmasi Aksi Kritis pada Kartu Orderan V2

- **Untuk:** role-frontend   **Dari:** role-asisten   **Tanggal:** 2026-11-17
- **Disetujui user:** ya

## Tujuan
Menambahkan `vaul-vue` BottomSheet konfirmasi pada tombol aksi yang berisiko finansial atau menutup transaksi secara permanen di `AdminOrdersV2View.vue` (`/v2/admin/pesanan`), sementara aksi dapur berisiko rendah tetap 1-tap.

## Konteks
- Hasil analisa `/role-asisten` merujuk pola UX GoBiz & GrabMerchant yang disetujui user pada 2026-11-17.
- Tetap **Frontend-only + data dummy** (`DEMO_ADMIN_ORDERS` di `frontend/src/utils/adminOrderHelpers.ts`).

## Yang diminta
1. **`frontend/src/views/AdminOrdersV2View.vue` — Konfirmasi via `vaul-vue` BottomSheet untuk 4 Aksi:**
   - **A. `awaiting_payment` (`Cek Mutasi / Konfirmasi`):**
     - Buka BottomSheet `Verifikasi Pembayaran`: tampilkan `#orderNumber`, nama pelanggan, metode pembayaran (`Transfer Bank` / `QRIS`), nominal tagihan (`tabular-nums`), area info/preview bukti transfer dummy (atau status "Belum ada file bukti unggahan"), tombol utama **`Ya, Dana Sudah Masuk (Lunas)`** (mengubah `paymentStatus = 'paid'` & `status = 'placed'`), serta tombol sekunder **`Tolak / Batalkan Order`** (dengan input alasan singkat).
   - **B. `placed` (`Terima & Racik →`):**
     - Buka BottomSheet `Terima Pesanan`: tampilkan ringkasan jumlah item & nama pelanggan, pilihan cepat **Estimasi Waktu Siap** (`10 mnt`, `15 mnt`, `20 mnt`, `30 mnt`) bergaya chip `rounded-full`, tombol utama **`Terima & Mulai Racik`** (memindahkan status ke `preparing` + menyimpan estimasi di `prepEstimateMinutes`), dan tombol sekunder **`Tolak / Stok Habis`** (membatalkan order ke `cancelled` dengan alasan).
   - **C. `ready` untuk `pickup` (`Serahkan ke Pelanggan`):**
     - Buka BottomSheet `Serahkan Pesanan Pickup`: tampilkan `#orderNumber`, nama pelanggan, status pembayaran (`LUNAS` atau pengingat tagih bila `unpaid`), dan tombol **`Konfirmasi Sudah Diserahkan`** (memindahkan ke `completed`, `paymentStatus = 'paid'`, serta mencatat `completionNote`).
   - **D. `delivering` (`Selesai`):**
     - Buka BottomSheet `Selesaikan Pengantaran`: pilihan chip cepat penerima (`Diterima pemesan langsung`, `Titip ke satpam/resepsionis`, `Titip keluarga/rekan`) + input catatan penerima, dan **wajib centang konfirmasi terima uang tunai `Rp X`** apabila metode bayar `cash` (`COD`) sebelum tombol **`Konfirmasi Selesai`** aktif.
2. **Aksi yang Tetap 1-Tap:**
   - `confirmed` (`Mulai Racik →`), `preparing` (`Selesai Diracik (Siap)`), dan `ready` untuk `delivery` (`Mulai Antar →`) tetap langsung 1-tap agar alur bar/dapur tidak melambat.

## Di luar cakupan
- Tidak mengubah backend (`src/`), database, maupun `CourierV2View.vue`.

## Kriteria selesai
1. Ke-4 aksi kritis (`Cek Mutasi / Konfirmasi`, `Terima & Racik →`, `Serahkan ke Pelanggan`, dan `Selesai`) membuka `vaul-vue` BottomSheet masing-masing dengan validasi & umpan balik `useToastStore()`, sedangkan 3 aksi dapur lainnya tetap 1-tap.
2. `npm --prefix frontend run build` (`vue-tsc -b && vite build`) keluar dengan exit code `0`.

## Pertanyaan terbuka
- Tidak ada.
