# Brief Handoff: Fase 2 — Redesign Halaman Akun V2 Berbasis Peran (`AdminAccountV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-20
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 2 dari 3 fase sentralisasi Pengaturan ke Halaman Akun V2)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminAccountV2View.vue`)

Redesign total `AdminAccountV2View.vue` dengan bahasa desain Sangray V2 (`#F3F7F4`, kartu `rounded-3xl`, inner `#F7FAF8`, `max-w-md mx-auto`, `tabular-nums`, ikon Lucide tanpa emoji, tanpa `<select>` & tanpa `<input type="number">`, BottomSheet `vaul-vue`):

1. **Mode Pengujian Frontend-Only & Deteksi Peran:**
   - **Jangan** memblokir/melempar keluar user dari `/v2/admin/account` bila `!authStore.isAuthenticated` (`// [FRONTEND-ONLY MODE]`). Gunakan data dari `authStore.user` dengan fallback profil demo lokal (`sangray_v2_staff_profile`).
   - Tambahkan **Segmented Control Pratinjau Peran** (`Admin / Kasir` | `Kurir Kafe`) di bagian atas (pola `bg-[#E5ECE7] p-1 rounded-full` + kapsul putih aktif) agar user bisa langsung menguji kedua tampilan peran (`activeRole: 'ADMIN' | 'COURIER'`, default mengikuti `authStore.user?.role === 'COURIER' ? 'COURIER' : 'ADMIN'`).

2. **Bagian 1 — Kartu Profil Pribadi (Semua Peran):**
   - Avatar inisial, Nama Lengkap, Email / No. HP, Badge Peran (`Admin & Dapur` vs `Kurir Kafe`), dan tombol **Ubah Profil** (membuka BottomSheet edit Nama, No. HP, Email pribadi, tersimpan ke `sangray_v2_staff_profile`).

3. **Bagian 2A — Khusus Peran `ADMIN` (`activeRole === 'ADMIN'`):**
   - **Kartu Operasional Toko & Pengiriman:**
     - **Buka / Tutup Toko** (switch langsung + bila dimatikan membuka input/sheet alasan tutup sementara `storeOps.closedNote`, tersimpan via `saveStoreOperations`).
     - **Jam Buka Mingguan** (baris klik dengan ringkasan hari buka & jam, membuka BottomSheet jadwal 7 hari lengkap dengan switch Buka/Libur & pilih jam + tombol "Samakan jam hari buka").
     - **Metode Pengiriman & Ketersediaan Kurir:**
       - Switch **Kurir Kafe** (`isCafeCourierOnline`), **GoSend / Instant** (`isGoSendEnabled`), dan **Pickup / Ambil Sendiri** (`isPickupEnabled`).
       - Baris klik **Batas Jarak & Slot Antar Kurir** (ringkasan mis. `Maks 3 km • 3 slot aktif`), membuka BottomSheet dengan **Custom Range Slider** (`#0F3822` / `#E5ECE7`, `1–20 km`) dan **Wrapping Chip Flow** (`#E5ECE7` ↔ `#0F3822` + `<Check />`) untuk memilih slot estimasi antar (`instant`, `11:00 - 13:00`, `13:00 - 15:00`, `15:00 - 17:00`, `17:00 - 19:00`).
   - **Kartu Informasi Bisnis & Pembayaran:**
     - **Profil Outlet** (ringkasan Nama Toko, Alamat, WA Kasir → klik membuka BottomSheet edit `saveBusinessProfile`).
     - **Metode Pembayaran** (ringkasan status `QRIS`, `Transfer Bank`, `COD` → klik membuka BottomSheet edit `savePaymentSettings`: switch masing-masing metode, upload gambar QRIS dengan `compressImageToWebpDataUrl` dari `@/utils/imageWebp`, serta edit Nama Bank, No. Rekening, Atas Nama).

4. **Bagian 2B — Khusus Peran `COURIER` (`activeRole === 'COURIER'`):**
   - **Kartu Status Tugas Kurir:**
     - Switch **Status Siap Antar (Online / Offline)** (`deliveryOps.isCafeCourierOnline`, tersinkron ke `saveDeliveryOperations`).
     - Kotak info **Read-Only** (`bg-[#F7FAF8]`): menampilkan Nama Outlet, Alamat Pengambilan (`businessProfile.outletAddress`), serta Batas Jarak Maksimal aktif (`courierMaxDistanceKm km`) & Slot aktif (hanya baca, tanpa izin edit).
   - *(Informasi bisnis, rekening/QRIS, buka/tutup toko, dan jam buka toko **disembunyikan** untuk peran Kurir).*

5. **Bagian 3 — Notifikasi & Suara Perangkat (Semua Peran, Pindahan dari Kontrol Kurir yang Dulu Di-hide):**
   - Switch **Push Notifikasi Browser** (cek `Notification.permission` bila tersedia; meminta izin `Notification.requestPermission()` saat diaktifkan atau simpan preferensi `pushEnabled`).
   - Switch **Suara Dering Pesanan / Tugas** (`adminSoundEnabled` untuk `ADMIN`, `courierSoundEnabled` untuk `COURIER`).
   - Tombol **Tes Bunyi Notifikasi** (`playNotificationBeep()` dari `v2OperationalStorage.ts`).

6. **Bagian 4 — Akses Cepat & Keluar:**
   - Akses Cepat adaptif peran (Admin: Beranda Admin `/v2/admin`, Orderan `/v2/admin/orders`, Kelola Menu `/v2/admin/menu`, Mode Kurir `/v2/kurir`, Tampilan Pelanggan `/v2`; Kurir: Daftar Tugas Antar `/v2/kurir`).
   - Tombol **Keluar dari Sesi** + BottomSheet konfirmasi logout (`authStore.logout()`).

## Batasan
- Hanya ubah `frontend/src/views/AdminAccountV2View.vue`.
- Jangan sentuh `AdminOrdersV2View.vue`, `CourierV2View.vue`, `PaymentV2View.vue` (Fase 3), maupun `src/`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
