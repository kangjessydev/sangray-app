# Catatan Testing End-to-End (Mulai 2026-11-22)

## #1 — Status Toko Tutup di Admin Tidak Tersinkron ke Sisi User (`V2Header` & Drawer Outlet)
- **Gejala:** Admin mengubah **Status Toko** menjadi *Tutup sementara* (`isOpen = false`), tetapi di sisi Customer (`V2Header` dan drawer *Pilih Outlet Sangray*) masih tampil `Buka • 16.00 – 22.00` dan badge `Aktif` (masih hardcode, belum membaca `loadStoreOperations()` / `GET /operations/settings` & `loadBusinessProfile()`).
- **Status:** Tercatat (belum dieksekusi).

## #2 — Informasi & CRUD Outlet Belum Ada di Sisi Admin (`Pilih Outlet Sangray`)
- **Gejala:** Drawer *Pilih Outlet Sangray* di sisi Customer (`V2Header`) masih hardcode (*Sangray Kopi & Culture — Outlet Soreang*, alamat, jam `16.00 – 22.00 WIB`, link Maps), dan di sisi Admin belum ada fitur manajemen outlet (tambah, edit, hapus outlet / link Maps; saat ini baru ada form edit 1 profil usaha tunggal yang belum tersambung ke `V2Header`).
- **Status:** Tercatat (belum dieksekusi).

## #3 — Jadwal Jam Buka, Hari Buka, & Hari Tutup Belum Tampil Dinamis di Sisi User
- **Gejala:** Admin sudah mengatur *Jam Buka Mingguan* 7 hari (`09:00–22:00`, hari tutup, dll.), tetapi di sisi User (`V2Header` & drawer *Pilih Outlet*) belum menampilkan jadwal hari ini maupun daftar jadwal buka/tutup 7 hari dari pengaturan Admin.
- **Catatan Arah Solusi (untuk dibahas nanti):**
  - Topbar `V2Header`: tampilkan status dinamis hari ini (misal `Buka • 09.00 – 22.00` atau `Tutup • Buka besok 09.00` / alasan tutup sementara).
  - Drawer *Pilih Outlet* (dan `/akun`): tampilkan accordion/ringkasan jadwal 7 hari lengkap (Senin–Minggu, tanda `Tutup` pada hari libur).
- **Status:** Tercatat (belum dieksekusi).

## #4 — Detail Tambahan Profil Outlet Admin (`AccountBusinessProfileSheet`)
- **Gejala:** Form *Profil Outlet* sudah ada di Admin (Nama Toko, Tagline, Alamat Outlet, WhatsApp Kasir), tetapi:
  1. Belum lengkap (belum ada nama cabang/outlet, link/koordinat Google Maps, & multi-outlet CRUD bila diperlukan),
  2. Perubahan di *Profil Outlet* belum tersambung ke `V2Header` & drawer *Pilih Outlet Sangray* di sisi Customer,
  3. Di screenshot mobile, input `WhatsApp Kasir` berada di batas bawah scroll tepat di atas tombol sticky `Simpan Profil Outlet` (perlu sedikit padding bawah ekstra).
- **Status:** Tercatat (belum dieksekusi).

## #5 — Split-Brain Order & Produk (Dashboard Admin `1`, Halaman Pesanan Admin `0`, Tanpa Suara Notif)
- **Gejala:** Setelah user checkout (`#SG-20261122-3057`) sampai Tracking, di Dashboard Admin (`AdminV2View`) tampil **`1` Perlu Disiapkan**, tetapi di halaman Pesanan Admin (`AdminOrdersV2View`) tampil **`0` Tidak ada pesanan** dan tidak berbunyi notifikasi suara.
- **Indikasi Akar Masalah (untuk dicek saat perbaikan):**
  - `AdminMenuV2View` / `AdminProductFormV2View` masih menyimpan produk/kategori ke `localStorage` saja (belum `POST /admin/catalog/...` ke PostgreSQL), sehingga saat `CheckoutV2View` menembak `POST /checkout` ke backend (`localhost:3000/api/v1`), produk tidak ada di DB → fallback ke `localStorage`.
  - Akibatnya `AdminV2View` membaca `localStorage` (`1`), sedangkan `AdminOrdersV2View` membaca `GET /admin/orders` dari PostgreSQL (`0`) sehingga pesanan tidak muncul & polling notifikasi suara tidak terpicu.
- **Status:** Tercatat (belum dieksekusi).

## #6 — Catatan Visual Tambahan dari Screenshot #5
- **Tracking Topbar:** Judul `"Lacak Pesanan"` terpotong menjadi `"Lacak Pesa..."` saat badge `"• Menunggu Verifikasi Kasir"` tampil di kanan.
- **Staff Bottom Nav (`V2StaffBottomNav.vue`):** Label tab ke-2 masih tertulis `"Orderan"` (perlu disamakan ke `"Pesanan"`).
- **Status:** Tercatat (belum dieksekusi).
