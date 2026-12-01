# Laporan Pekerjaan: Perbaikan Reaktivitas Bottom Nav, Pembersihan Header, dan Fitur Grid/List KDS Admin

**Tanggal:** 2026-11-13  
**Peran:** `role-frontend`  
**Topik:** Reaktivitas Auth Pinia, Pemindahan Logout ke Bottom Nav, Redesain Kontrol Filter Status, dan Dual View Mode (List vs 2-Kolom Grid KDS)

---

## 1. Masalah yang Ditemukan & Akar Masalah (Root Cause)
1. **Bottom Nav Hilang Saat Logout Lalu Login Kembali:**
   - **Penyebab:** Pada `BottomNav.vue`, pengecekan token dilakukan melalui `localStorage.getItem('sangray_admin_token')` di dalam `computed()`. Karena operasi `localStorage` tidak memicu reaktivitas Vue, saat user logout lalu login kembali, status `isAdminLoggedIn` tidak terevaluasi ulang secara reaktif. Akibatnya, `shouldShowNav` bernilai `false` di rute `/admin` dan Bottom Nav menghilang tanpa refresh halaman manual.
   - **Solusi:** Dibuatkan Pinia store terpusat `src/stores/auth.ts` (`useAuthStore`) dengan state `token`, `user`, dan `isAuthenticated` yang 100% reaktif.

2. **Redundansi Kontrol & UI Padat di Layar Admin (Gambar 1):**
   - Di header atas terdapat tombol `Kurir` dan `Logout`, sementara di bawahnya terdapat tab internal duplikat `Pesanan Masuk` dan `Stok Menu`.
   - **Solusi:** Tombol `Kurir` dan `Keluar` (Logout) dipindahkan ke Bottom Navigation Admin. Tab internal dihapus total sehingga ruang kerja layar lebih lega dan bersih.

3. **Inkonsistensi Kontrol Status Pesanan & Ketiadaan Mode Grid (Gambar 2):**
   - Sebelumnya, filter status pesanan berupa deretan tombol horizontal panjang yang memakan ruang.
   - Belum ada opsi tampilan Grid untuk barista/kasir yang membutuhkan ringkasan pesanan cepat (KDS - Kitchen Display System).
   - **Solusi:** Baris kontrol diselaraskan identik dengan `HomeView.vue`: Search Bar di kiri, tombol toggle Grid/List di tengah, tombol Filter Status modal di kanan, dan tombol Refresh data. Ditambahkan mode 2-kolom grid compact dengan tombol aksi langsung.

---

## 2. Rincian Berkas yang Dibuat & Diperbarui
1. `frontend/src/stores/auth.ts` (Baru):
   - Pinia store mengelola `token`, `user`, `isAuthenticated`, `setAuth()`, `setUser()`, dan `logout()`.
2. `frontend/src/components/BottomNav.vue`:
   - Terikat langsung ke `authStore.isAuthenticated`.
   - Menu Admin kini memiliki 4 item ergonomis: `Pesanan`, `Stok Menu`, `Kurir`, dan `Keluar`.
3. `frontend/src/views/AdminView.vue`:
   - Header dibersihkan: hanya menyisakan judul operasional dan tombol `👁️ Toko` (preview publik).
   - Tab internal duplikat dihapus.
   - Baris kontrol pesanan diselaraskan: Searchbar fleksibel + Toggle Grid/List + Button Filter Status + Tombol Refresh.
   - Modal Filter Status menggunakan `<AppModal>` (`reka-ui`) dengan badge counter pesanan per status.
   - Dual mode rendering: **Mode List** (detail lengkap) & **Mode Grid** (2 kolom KDS compact dengan tombol aksi cepat satu sentuh: Terima, Racik ☕, Siap ✅, Selesai).
4. `frontend/src/views/CourierView.vue`:
   - Dimigrasikan untuk menggunakan `useAuthStore` untuk otentikasi.
5. `CHANGELOG.md`:
   - Bagian `[Unreleased]` dan `Dihapus & Alasan` diperbarui sesuai protokol.

---

## 4. Perbaikan Ergonomi & Touch Hit Target (Review User)
- **Akar Masalah Tombol Susah Diklik:**
  - Sebelumnya di baris filter dimasukkan 3 tombol sekaligus (`[Grid/List] [Filter] [Refresh]`). Pada layar smartphone selebar 360px-390px, 3 tombol yang berdekatan membuat area sentuh (hit target) menjadi terlalu rapat dan sempit, sehingga ketukan jari sering meleset atau tidak terbaca dengan baik.
  - Selain itu, keberadaan 3 tombol memakan ruang searchbar secara berlebihan (teks terpotong menjadi "Cari nomor pesanan, n...").
- **Tindakan Perbaikan:**
  - Menghapus tombol refresh dari baris kontrol dan memindahkannya ke header atas di samping tombol `👁️ Toko`.
  - Baris kontrol kini 100% identik dan konsisten dengan halaman utama pembeli: Hanya 2 tombol berukuran `h-10 w-10` dengan jarak sentuh yang lega dan nyaman.
  - Menerapkan `touch-manipulation`, `select-none`, serta `pointer-events-none` pada SVG ikon agar event klik langsung ditangkap oleh elemen tombol tanpa interupsi.

- **Frontend Build (`npm run build`):**
  - `vue-tsc -b && vite build` sukses dalam 9.18 detik (0 error TypeScript & Vue template).
  - Aset terdistribusi: `dist/assets/index-BvB48fz2.js` (425.33 kB) & `dist/assets/index-DGyKG8MH.css` (51.04 kB).
- **Backend Tests (`npm test`):**
  - 30/30 tes lulus 100% tanpa regresi (Catalog, Orders, Payments, Pricing).
