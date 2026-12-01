# Handoff 014: role-asisten → role-frontend

- **Dari:** role-asisten   **Untuk:** role-frontend
- **Tanggal:** 2026-11-13
- **Status:** done
- **Prioritas:** tinggi

## Masalah / kebutuhan
Pemisahan navigasi bawah (Bottom Navigation Bar) antara antarmuka Pelanggan Publik dan Sesi Admin Kafe:
1. Hapus menu "Admin" dari BottomNav publik (hanya menyisakan Menu dan Lacak Pesanan).
2. Tampilkan AdminBottomNav (Opsi A: Pesanan, Katalog, Kurir) khusus saat admin login di rute `/admin` dan `/courier`.
3. Tambahkan tombol "Lihat Toko (Pelanggan)" di header admin.

## Bukti
1. Kesepakatan user pada 2026-11-13.
2. File `frontend/src/components/BottomNav.vue` baris 11 masih mengekspos link `/admin` ke publik.

## Tindakan yang disarankan
1. Perbarui `BottomNav.vue` agar memisahkan BottomNav Pelanggan (`/`, `/track`) dan BottomNav Admin (`/admin`, `/courier`).
2. Perbarui `AdminView.vue` dengan tombol preview toko pelanggan di header.
3. Pastikan `npm run build` dan `npm test` lulus 100%.

## Di luar cakupan
- Tidak mengubah skema database dan endpoint backend.

## Kriteria selesai
1. Pelanggan di halaman depan tidak melihat tombol Admin di bottom nav.
2. Admin yang login memiliki bottom nav 3 tab (Pesanan, Katalog, Kurir).
3. Tombol preview pelanggan di header admin mengarahkan ke `/`.
4. Build frontend lulus tanpa error.

## Disetujui user
ya (2026-11-13)
