# Laporan Audit Frontend V2 (Audit-Only)

**Tanggal:** 2026-11-15  
**Peran:** role-asisten / role-inspektur (Mode Audit Saja — Tanpa Mengubah Kode)  
**Cakupan:** Seluruh halaman & komponen `/v2` (`HomeV2View.vue`, `MenuV2View.vue`, `ProductDetailV2View.vue`, `PromoV2View.vue`, dan folder `components/v2/`)  
**Status:** Audit Selesai (Ditemukan beberapa inkonsistensi & duplikasi yang perlu dirapikan)

---

## Ringkasan Eksekutif

Secara tata letak visual (*layout*), seluruh halaman V2 sudah mobile-first (`max-w-md mx-auto`) dan tidak meluber ke samping (*horizontal overflow*) di layar ponsel standar. Namun, ditemukan **duplikasi komponen header**, **inkonsistensi penamaan & identitas user/kupon antar halaman**, **state keranjang yang terpecah**, serta **beberapa tombol/filter yang masih bersifat placeholder**.

---

## 1. Audit Kesiapan & Ergonomi Mobile

| Aspek | Status | Bukti (`file:baris`) & Keterangan |
| :--- | :--- | :--- |
| **Container & Overflow** | Aman | Semua view V2 (`HomeV2View.vue:55`, `MenuV2View.vue:233`, `ProductDetailV2View.vue:317`, `PromoV2View.vue:251`) dibungkus `max-w-md mx-auto`. |
| **Padding Bawah (vs Floating Cart)** | Perlu Perhatian | `HomeV2View.vue:55` dan `MenuV2View.vue:233` memakai `pb-36` (144px), sedangkan `PromoV2View.vue:251` hanya memakai `pb-28` (112px). Saat `V2FloatingCartBar` aktif di `/v2/promo`, konten paling bawah (Accordion S&K) berisiko tertutup bar keranjang. |
| **iOS Safe Area** | Belum Ada | `V2BottomNav.vue:16` dan sticky bar `ProductDetailV2View.vue:787` belum memakai `pb-[env(safe-area-inset-bottom)]`, sehingga pada iPhone berponi/tanpa tombol Home, navigasi bawah terlalu mepet ke gesture bar. |
| **Ukuran Target Sentuh** | Beberapa Kecil | Beberapa tombol interaktif berukuran < 32px: toggle List/Grid `h-6 w-6` (`MenuV2View.vue:401,410`), tombol `+` kartu produk `h-7 w-7` (`HomeV2View.vue:333`, `MenuV2View.vue:469`), tombol `Pesan` `h-7` (`PromoV2View.vue:568`). |
| **Aksesibilitas Keyboard** | Baik | Kartu produk di `HomeV2View.vue:298`, `MenuV2View.vue:424`, dan `PromoV2View.vue:528` sudah memakai `tabindex="0"`, `role="link"`, `@keydown.enter`, dan `focus-visible:ring-2`. |
| **Performa Animasi (`transition-all`)** | Perlu Optimasi | Ditemukan penggunaan `transition-all` di beberapa tombol/kartu (`HomeV2View.vue:153,236`, `MenuV2View.vue:250,313`, `PromoV2View.vue:417,533`) yang sebaiknya dispesifikkan (`transition-colors` / `transition-transform`). |

---

## 2. Audit Duplikasi Komponen (Membuat Ulang Komponen yang Sudah Ada)

1. **Header Outlet Tidak Memakai `<V2Header />` di Halaman Promo:**
   - `HomeV2View.vue:57` dan `MenuV2View.vue:235` sudah menggunakan komponen bersama `<V2Header />` (`frontend/src/components/v2/V2Header.vue`).
   - **Duplikasi:** `PromoV2View.vue:253-293` membuat ulang HTML header secara manual dengan tampilan yang berbeda:
     - `V2Header.vue:16,20`: Posisi `relative` (tidak sticky), tanpa border bawah, ikon outlet memakai `<Coffee />`.
     - `PromoV2View.vue:253,256`: Posisi `sticky top-0`, memiliki `border-b border-[#DFE7E1] shadow-2xs`, ikon outlet memakai `<Store />`.

---

## 3. Audit Inkonsistensi Penamaan, Data & Navigasi Antar Halaman

1. **Nama User, Tier Member & Satuan Poin Berbeda di 2 Tempat:**
   - `HomeV2View.vue:72-83`: Nama **"Adit Pratama"** (`AP`), **"Gold Member"**, satuan poin **"350 Beans"**.
   - `V2ProfileQuickDrawer.vue:120-140` (diakses dari `ProductDetailV2View.vue:351`): Nama **"Rian Ramadhan"** (`RR`), **"SANGRAY GOLD MEMBER"**, email `rian.ramadhan@sangray.id`, satuan poin **"1.250 POIN NGOPI"**.
2. **Jumlah Kupon Tidak Konsisten & Tautan Menuju V1:**
   - `HomeV2View.vue:134`: Tombol `"Lihat Semua (4)"` belum punya aksi klik (`@click`) ke `/v2/promo`.
   - `PromoV2View.vue:303` vs `409`: Header menampilkan `"4 Kupon Aktif"`, bagian voucher menampilkan `"2 Tersedia"`.
   - `V2ProfileQuickDrawer.vue:36`: Menu *"Voucher & Diskon Saya"* (`2 KUPON`) mengarah ke rute V1 `/promo/spesial-kopi-kisahku`, bukan ke `/v2/promo`.
3. **Tab `Akun` di BottomNav Mengarah ke `/admin`:**
   - `V2BottomNav.vue:67`: Mengetuk tab **"Akun"** langsung memindahkan pengguna ke halaman dashboard admin (`/admin`), berbeda fungsi dengan ikon `User` di topbar detail produk yang membuka drawer profil pelanggan (`V2ProfileQuickDrawer.vue`).
4. **State Keranjang Belanja (`Cart`) Terpecah 3 Versi:**
   - `HomeV2View.vue:27-47`: State lokal dummy (`cartCount = ref(1)`), tidak terhubung ke `useCartStore`.
   - `MenuV2View.vue:215-225`: State lokal dummy (`cartCount = ref(2)`), tidak terhubung ke `useCartStore`.
   - `ProductDetailV2View.vue` & `PromoV2View.vue`: Sudah memakai Pinia `useCartStore`, namun `PromoV2View.vue:192-194` menginisialisasi `isCartBarVisible = ref(false)` sehingga item yang sudah ditambah dari halaman detail tidak otomatis tampil saat pindah ke `/v2/promo`.
5. **Penamaan Kombo Sarapan Berbeda antara Beranda & Promo:**
   - `HomeV2View.vue:206`: Banner memakai nama *"Paket Kombo Kopi & Croissant"* (`Rp 34.000`).
   - `PromoV2View.vue:168`: Kartu memakai nama *"Kombo Sarapan Soreang"* (`Rp 34.000`).

---

## 4. Audit Interaktivitas yang Masih Dummy / Belum Terhubung

- **Pencarian & Filter di `MenuV2View.vue`:**
  - `searchQuery` (`MenuV2View.vue:195`) belum memfilter `displayedSections`.
  - Chip *Kadar Manis*, *Harga < 30rb*, dan *Dingin* (`MenuV2View.vue:268-303`) belum memiliki handler klik.
  - Tombol *Terapkan* pada `V2MenuFilterDrawer.vue` hanya menyimpan stub kosong di `MenuV2View.vue:184-189`.
- **Pencarian & Filter di `PromoV2View.vue`:**
  - Pil kategori (`Semua Promo`, `Diskon Minuman`, `Paket Kombo`, `Gratis Ongkir` di `PromoV2View.vue:328`) belum memfilter daftar kartu promo di bawahnya.
  - `handleSearchPromo` (`PromoV2View.vue:35`) hanya menampilkan `alert(...)`.
- **Tombol Header Tanpa Aksi:**
  - Pemilih outlet (`Sangray • Soreang ⌄`) dan tombol lonceng notifikasi di `V2Header.vue:23,45` dan `PromoV2View.vue:259,285` belum memiliki aksi klik, begitu juga tombol `Search` di `V2Header.vue` saat dipanggil di `HomeV2View.vue` dan `MenuV2View.vue` (karena event `@search` tidak di-handle di parent).
