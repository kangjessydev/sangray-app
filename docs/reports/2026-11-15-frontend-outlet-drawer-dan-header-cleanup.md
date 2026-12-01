# Laporan Kerja: Bottom Sheet Pemilih Outlet (`V2OutletDrawer`) & Penghapusan Search Header

**Tanggal:** 2026-11-15  
**Peran:** role-frontend (diarahkan oleh role-asisten)  
**Topik:** Pembuatan Bottom Sheet Outlet Soreang & Pembersihan Tombol Search Redundan di `V2Header`  
**Status:** Selesai & Terverifikasi (Build Code 0)

---

## 1. Ringkasan Eksekusi

1. **Pembuatan Bottom Sheet Pemilih Outlet ([V2OutletDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2OutletDrawer.vue)):**
   - Dibangun berbasis `vaul-vue` dengan gestur *swipe-to-dismiss*, dukungan tombol Back HP (`popstate` History API), dan `env(safe-area-inset-bottom)`.
   - Menggunakan tata letak vertikal 3 baris (*anti-sempit*) untuk kartu outlet aktif:
     - **Baris 1:** Nama resmi **Sangray Kopi & Culture**, sub-label **Outlet Soreang**, dan badge **Aktif ✓**.
     - **Baris 2:** Alamat penuh **Jl. Sukaramai No. 111, Cingcin, Soreang, Kabupaten Bandung** dengan ikon `MapPin`.
     - **Baris 3:** Jam operasional **16.00 – 22.00 WIB** dan tombol **Buka Maps** menuju Google Maps.
   - Menyertakan baris info halus *"Cabang Bandung Raya lainnya segera hadir..."* di bawah kartu utama.

2. **Pembersihan & Integrasi Header ([V2Header.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2Header.vue) & [PromoV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoV2View.vue)):**
   - Menghapus tombol *Search* redundan di `V2Header.vue` (dan listener `@search` di `PromoV2View.vue`) sehingga header hanya berfokus pada pemilih outlet dan tombol notifikasi.
   - Menghubungkan tombol **`Sangray • Soreang ⌄`** pada `V2Header.vue` ke `<V2OutletDrawer />` dan memperbarui label jam default menjadi `Buka • 16.00 – 22.00`.

---

## 2. Bukti Verifikasi Mutu

- **TypeScript & Vite Production Build Check:**
  ```bash
  npm --prefix frontend run build
  ```
  **Hasil:**
  ```
  ✓ 2296 modules transformed.
  dist/assets/PromoV2View-Bh1QeRh2.js   18.77 kB │ gzip: 6.49 kB
  dist/assets/HomeV2View-H-00t7US.js    19.57 kB │ gzip: 4.82 kB
  dist/assets/MenuV2View-C5QjRT9r.js    29.26 kB │ gzip: 8.61 kB
  ✓ built in 14.86s (Exit Code 0)
  ```
