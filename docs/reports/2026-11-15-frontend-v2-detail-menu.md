# Laporan Pembangunan: Sub-Navigasi Halaman Detail Menu V2 (`/v2/menu/:slug`)

**Tanggal**: 15 November 2026  
**Peran**: Frontend & UI Engineer (`role-frontend`) melalui orkestrasi `role-asisten`  
**Status**: Selesai & Terverifikasi (Build lolos 0 error)

---

## 1. Ringkasan Eksekutif
Berdasarkan arahan user dan referensi visual desain mockup Google Stitch, kami telah membangun halaman sub-navigasi mandiri **Detail Menu V2** di rute `/v2/menu/:slug` ([ProductDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/ProductDetailV2View.vue)).

Pada V1 legasi, kustomisasi produk ditampilkan melalui modal / bottom sheet popup. Pada V2, pengalaman pengguna ditingkatkan menjadi halaman sub-navigasi penuh dengan transisi geser kanan (`slide-in-from-right duration-200 ease-out`), header mandiri dengan tombol kembali, tanpa navigasi bawah umum (*Bottom Nav tersembunyi*), dan dilengkapi bilah tindakan tempel bawah (*Sticky Bottom Action Bar*) interaktif.

---

## 2. Rincian Implementasi Berdasarkan Desain Stitch

### A. Sub-Navigation Header Terdedikasi
- **Navigasi Balik**: Tombol panah kiri bulat (`ArrowLeft`) memicu `router.back()`.
- **Judul**: "Detail Menu" dengan tipografi tajam `font-black text-gray-900`.
- **Aksi Cepat Kanan**:
  - Tombol Bagikan (`Share2`): Memanfaatkan `navigator.share()` API bawaan peramban/ponsel.
  - Tombol Favorit (`Heart`): Interaksi simpan favorit dengan feedback warna merah.
  - Tombol Akun (`User`): Akses cepat profil pengguna.

### B. Media Hero & Informasi Produk
- **Hero Image**: Aspek rasio 4:3 dengan overlay lencana *BEST SELLER* di kiri atas, *Rating 4.9 (1.4rb ulasan)*, dan *Estimasi Waktu 15–20 mnt* di kanan bawah.
- **Kategori & Metadata**: Tag kategori `SIGNATURE SOREANG • Espresso Base`, judul produk tebal, harga dasar `Rp 22.000` dengan harga coret `Rp 26.000` dan badge penghematan `Hemat 15%`.
- **Lencana Nutrisi & Bahan**: Menampilkan `🍃 185 kkal • 100% Gula Aren Murni Organik Pasundan`.
- **Deskripsi Rasa**: Deskripsi naratif biji kopi Ciwidey & Gayo berpadu susu Lembang dan gula aren Pasundan.

### C. Matriks 6 Kelompok Kustomisasi (1:1 Stitch Reference)
1. **Pilihan Sajian (WAJIB)**: Segmented pill selector *Dingin (Iced)* & *Hangat (Hot)* dengan ikon `Snowflake` dan `Flame`.
2. **Takaran Gula Aren (WAJIB)**: Radio selection card:
   - *Less Sweet (50%)* — Dilengkapi badge `Rekomendasi Barista` (Gratis).
   - *Normal Sweet (100%)* (Gratis).
   - *Slightly Sweet (25%)* (Gratis).
   - *Tanpa Gula (0%)* (Gratis).
3. **Tingkat Es Batu (WAJIB)**:
   - *Normal Ice* (Gratis).
   - *Less Ice* (Gratis).
   - *No Ice* (+Rp 2.000 dengan penyesuaian susu penuh).
4. **Pilihan Susu (WAJIB)**:
   - *Fresh Milk Lembang* (Gratis).
   - *Oatmilk Barista (Oatside)* (+Rp 6.000) dengan badge `Populer Vegan`.
   - *Almond Milk Silky* (+Rp 7.000).
   - *Low Fat Fresh Milk* (+Rp 3.000).
5. **Tambahan Topping (OPSIONAL - Multi-Select)**:
   - *Extra Espresso Shot* (+Rp 5.000).
   - *Coffee Jelly Kenyal* (+Rp 4.000).
   - *Sea Salt Cream Cloud* (+Rp 6.000).
6. **Catatan untuk Barista**: Textarea ramah pengguna dengan placeholder sugestif dan penghitung batas karakter `0/150`.

### D. Sticky Bottom Action Bar & Dynamic Price Calculation
- **Stepper Kuantitas Pil**: `[ -  1  + ]` dengan batas minimal kuantitas 1.
- **CTA Utama**: Tombol lebar hijau tua `#0F3822` `[ + Tambah Pesanan Rp XX.XXX ]`.
- **Mesin Harga Reaktif**: Menghitung secara waktu-nyata kombinasi `(Harga Dasar + Biaya Es + Biaya Susu + Total Topping Terpilih) × Kuantitas` dengan format rupiah `tabular-nums`.

### E. Integrasi Alur dari `/v2/menu`
- Pada [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue), seluruh item kini memiliki properti `slug`.
- Mengetuk kartu produk (baik di mode **List** maupun mode **Grid**) akan mengarahkan pengguna ke `/v2/menu/:slug`.
- Mengetuk tombol `+` di kartu produk memicu penambahan cepat ke keranjang tanpa memicu navigasi halaman (`@click.stop`).

---

## 3. Bukti Verifikasi & Pengujian
- **Pemeriksaan Tipe TypeScript & Build Bundle**:
  ```bash
  npm --prefix frontend run build
  ```
  - `vue-tsc -b`: Lolos tanpa error (0 error).
  - `vite build`: Berhasil mengompilasi seluruh modul (2287 modules transformed).
  - Output bundle chunk:
    - `ProductDetailV2View-CffwCKYA.js`: **25.61 kB** (gzip: 6.74 kB).
    - `MenuV2View-BPLyzRfV.js`: **26.40 kB** (gzip: 7.75 kB).
- **Isolasi Rute**: Rute produksi `/` dan checkout tidak terganggu sama sekali.

---

## 4. Berkas yang Diubah / Dibuat
1. [ProductDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/ProductDetailV2View.vue) *(Dibuat)*
2. [router/index.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/router/index.ts) *(Rute `/v2/menu/:slug` didaftarkan)*
3. [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue) *(Integrasi slug dan navigasi kartu)*
4. [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) *(Dokumentasi pembaruan)*
