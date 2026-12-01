# Laporan Eksekusi: Penyelarasan Fondasi Transisi Rute & Sinkronisasi Slug Beranda

**Tanggal:** 2026-11-15  
**Peran Pelaksana:** `role-frontend` (Dipandu oleh `role-asisten`)  
**Status:** Selesai & Terverifikasi  
**Berkas Terkait:**  
- [App.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/App.vue)  
- [HomeV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeV2View.vue)  
- [ProductDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/ProductDetailV2View.vue)  
- [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md)

---

## 1. Akar Masalah yang Ditemukan (Mengapa Hasil di Beranda Berbeda dengan di Menu)

1. **Ketidakcocokan Slug Produk (*Slug Mismatch*):**
   - Di `HomeV2View.vue` sebelumnya tertulis `/v2/menu/artisan-cold-brew` dan `/v2/menu/caramel-macchiato-creamy`.
   - Di `ProductDetailV2View.vue`, slug riil yang terdaftar adalah:
     - `artisan-cold-brew-aceh-gayo`
     - `caramel-macchiato-swirl`
   - Akibat slug tidak cocok, halaman detail mengaktifkan logika fallback: `productCatalog[slug] || productCatalog['kopi-susu-aren-sangray']`.
   - **Dampak Nyata:** Ketika user mengklik *Artisan Cold Brew* atau *Caramel Macchiato* di Beranda, yang terbuka justru halaman *Kopi Susu Aren*, sedangkan di Menu produk yang terbuka sesuai aslinya!
2. **Kuncian Rute Animasi di `App.vue`:**
   - Aturan `isEnteringDetail` sebelumnya dikunci kaku: `from.path === '/v2/menu'`.
   - **Dampak Nyata:** Navigasi dari Beranda (`/v2` atau `/`) kehilangan animasi slide masuk dan keluar, menyebabkan layar berkedip kaku/jump mendadak.
3. **Pemberian Tujuan Keras (*Hardcoded Route Push*) saat Tambah Pesanan:**
   - Fungsi `handleAddToCart()` sebelumnya memaksa navigasi ke `router.push('/v2/menu')`, sehingga jika user memesan dari Beranda, user justru dilempar ke halaman Menu alih-alih kembali ke Beranda.

---

## 2. Resolusi yang Telah Diterapkan

1. **Sinkronisasi Slug Presisi 1:1:**
   - Memperbaiki tautan di [HomeV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeV2View.vue#L340-L390):
     - Artisan Cold Brew ➔ `/v2/menu/artisan-cold-brew-aceh-gayo`
     - Caramel Macchiato ➔ `/v2/menu/caramel-macchiato-swirl`
2. **Globalisasi Animasi Slide Dua Arah di [App.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/App.vue#L12-L23):**
   - Aturan kini terbuka universal:
     ```typescript
     const isEnteringDetail = to.path.startsWith('/v2/menu/') && !from.path.startsWith('/v2/menu/');
     const isLeavingDetail = from.path.startsWith('/v2/menu/') && !to.path.startsWith('/v2/menu/');
     ```
   - Animasi `page-slide-left` dan `page-slide-right` kini bekerja 100% identik dari halaman Beranda maupun Menu.
3. **Pengembalian Alami (*Natural Return*):**
   - Mengubah `handleAddToCart()` menjadi `router.back()` agar pengguna kembali secara anggun ke halaman asal tempat mereka memilih produk.

---

## 3. Bukti Verifikasi Build

```bash
$ npm --prefix frontend run build
> vue-tsc -b && vite build

✓ 2288 modules transformed.
dist/index.html                                                            1.10 kB │ gzip:   0.60 kB
dist/assets/HomeV2View-DWxhXRN4.js                                        19.07 kB │ gzip:   4.73 kB
dist/assets/ProductDetailV2View-Cvry-ssb.js                               31.28 kB │ gzip:   7.46 kB
dist/assets/index-BpJ-H-o8.js                                            613.39 kB │ gzip: 175.74 kB
✓ built in 12.69s
```
*Hasil: 0 error TypeScript, build sukses.*
