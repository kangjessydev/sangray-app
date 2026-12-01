# Brief Handoff: Ringkas Metode Pengiriman ke BottomSheet & Hapus Menu Shortcut di `AdminAccountV2View.vue`

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-20
- **Status:** `open`
- **Prioritas:** Normal (permintaan langsung user)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminAccountV2View.vue`)
1. **Ringkas 3 Baris Switch Pengiriman menjadi 1 Baris + BottomSheet:**
   - Pada Kartu Operasional Toko & Pengiriman (`ADMIN`), ganti 3 baris switch (`Kurir Kafe`, `GoSend / Instant`, `Pickup / Ambil Sendiri`) menjadi **1 baris ringkas `"Metode Pengiriman"`** (ikon `<Truck />` / `<Bike />`, subteks ringkasan metode yang aktif, mis. `Kurir Kafe, GoSend, Pickup` atau `Belum ada metode aktif`, + `<ChevronRight />`).
   - Saat baris tersebut diketuk, buka **BottomSheet `Metode Pengiriman` (`vaul-vue`)** yang berisi 3 switch tersebut (`Kurir Kafe`, `GoSend / Instant`, `Pickup / Ambil Sendiri`) dan langsung menyimpan ke `saveDeliveryOperations()` (atau tombol simpan/tutup yang bersih).
2. **Hapus Kartu `Akses Cepat` (Shortcut) di Paling Bawah:**
   - Hapus seluruh kartu `Akses Cepat` (link Beranda Admin, Orderan, Kelola Menu, Mode Kurir, Tampilan Pelanggan, Daftar Tugas Antar) beserta icon/computed yang tidak lagi terpakai, sehingga di paling bawah hanya tersisa tombol **`Keluar dari Sesi`**.

## Batasan
- Hanya ubah `frontend/src/views/AdminAccountV2View.vue`.
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
