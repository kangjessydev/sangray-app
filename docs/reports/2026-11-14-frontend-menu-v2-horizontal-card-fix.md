# Laporan Eksekusi: Perbaikan Layout Kartu Produk & Polishing Halaman /v2/menu

- **Tanggal**: 2026-11-14
- **Peran**: Asisten Tim (`role-asisten` / `role-frontend`)
- **Status**: Selesai & Terverifikasi Penuh

---

## 1. Ringkasan Tugas
Menyelesaikan perbaikan layout kartu produk dan elemen visual pada rute eksperimental `/v2/menu` (halaman katalog feed lengkap) agar 100% presisi sesuai desain acuan Google Stitch, menyelesaikan kendala *layout blowout* (gambar membesar tak terkontrol), serta melakukan standardisasi class CSS ke spesifikasi Tailwind CSS resmi.

---

## 2. Rincian Perbaikan Bertahap (Phase-Gated)

### Fase 1: Perbaikan Rasio & Dimensi Kontainer Thumbnail Produk
- **Akar Masalah**: Penggunaan class non-standar `w-22 h-22` di Tailwind CSS menyebabkan nilai `width` dan `height` tidak diterapkan, sehingga gambar Unsplash meregang memenuhi lebar layar alami dan menggepengkan teks deskripsi ke samping.
- **Tindakan**:
  - Mengubah seluruh 10 kontainer kartu produk di [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue) menjadi:
    ```html
    <div class="relative w-24 h-24 rounded-xl overflow-hidden bg-gray-100 shrink-0 aspect-square">
    ```
  - Menetapkan dimensi bujur sangkar 1:1 presisi (96×96 px) dengan `aspect-square` dan `shrink-0`.

### Fase 2: Polishing Tipografi, Tag Rasa, dan Tombol Plus
- **Penyelarasan Vertikal Kolom Teks**: Menambahkan padding vertikal `py-0.5` pada kontainer kolom teks (`flex-1 min-w-0 flex flex-col justify-between py-0.5`) sehingga judul dan deskripsi di bagian atas serta harga dan tombol aksi di bagian bawah terdistribusi merata setinggi thumbnail 96 px.
- **Kerapian Lencana (Badge)**: Menggeser posisi lencana `BEST SELLER`, `BARISTA PICK`, dan `WARM OVEN` ke `top-1.5 left-1.5` agar tidak menyentuh lengkungan sudut radius kontainer.
- **Kontras Ikon Plus**: Mengganti class ikon `<Plus class="h-4 w-4 text-white stroke-[2.5]" />` untuk memastikan ikon `+` putih solid kontras tajam di atas latar belakang lingkaran hijau tua `#0F3822`.

### Fase 3: Standardisasi Chip Filter & Kebersihan Kode
- **Normalisasi Class Tailwind**: Memperbaiki 4 chip filter cepat dari class non-standar `h-7.5` menjadi `h-7 px-3 rounded-full` pada:
  - Chip *Kadar Manis*
  - Chip aktif *🔥 Terlaris*
  - Chip *Harga < 30rb*
  - Chip *❄️ Dingin*
- **Audit Kode Mati / Non-Standard**: Memastikan tidak ada lagi class arbitrer seperti `w-22`, `h-22`, `h-7.5`, atau `px-4.5`.

### Fase 4: Polishing Banner Kupon Harian Sesuai Desain Asli Stitch
- **Ornamen Watermark Lingkaran Konsentris**: Menambahkan 2 layer lengkungan lingkaran konsentris bertingkat (`w-44 h-44` dan `w-60 h-60` bergradasi `border-emerald-400/15` dan `bg-emerald-400/[0.04]`) di belakang tombol Klaim.
- **Tipografi & Aksen Warna**:
  - Teks kode kupon `SANGRAYRASA` diubah menjadi warna krem emas hangat (`text-[#F6D8A8]`) dengan label `"Kode kupon:"` hijau muda pudar (`text-emerald-100/70`).
  - Lencana "SPESIAL HARI INI" menggunakan *frosted glass* halus (`bg-white/10`) dengan teks krem senada.
  - Tombol aksi "Klaim" diperbarui menjadi warna aprikot cerah segar (`bg-[#FFB25A]`), berukuran `h-8 px-4 rounded-full` dengan bobot `font-semibold`.

### Fase 5: Normalisasi Chip Filter Cepat & Tab Kategori
- **Line Art Icons & Anti-Emoji**:
  - Mengganti emoji sistem `🔥` dengan ikon garis vektor `Flame` monokrom (`stroke-[2] text-[#3B2012]`).
  - Mengganti emoji sistem `❄️` dengan ikon garis vektor `Snowflake` monokrom (`stroke-[2] text-gray-700`).
- **Palet Warna & Borderless Chips**:
  - Chip *Terlaris* menggunakan latar krem aprikot lembut (`bg-[#FCE0CB]`) dan tipografi cokelat gelap tegas tanpa border kontras.
  - Chip *Kadar Manis* dan *Harga < 30rb* menggunakan latar abu-abu kehijauan lembut (`bg-[#E5ECE7]`) yang menyatu dengan latar belakang halaman.
- **Tab Kategori Outline Minimalis**:
  - Mengganti ikon bintang solid kuning pada tab *Signature* menjadi bintang garis/outline bronze tipis (`Star stroke-[1.8] text-[#9E6E27]`).
  - Menyesuaikan bobot tipografi seluruh tab kategori ke `font-semibold` yang lebih proporsional.

### Fase 6: Komponen Bottom Sheet Filter & Preferensi Menu (V2MenuFilterDrawer)
- **Komponen Mandiri Baru**: [V2MenuFilterDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2MenuFilterDrawer.vue) dibuat sesuai referensi Google Stitch.
- **Struktur & Interaktivitas**:
  - *Header Sheet*: Drag handle lonjong, judul "Filter & Preferensi Menu", subtitle deskriptif, dan tombol tutup silang bulat.
  - *Kategori Menu*: Multi-select chips (*Signature Kopi, Espresso Klasik, dsb.*) dengan indikator counter terpilih.
  - *Suhu Sajian*: Segmented pill switcher (*Semua, Dingin Iced, Hangat Hot*).
  - *Preferensi Rasa & Diet*: Multi-select chips dengan aksen latar warm peach pastel (`#FCE0CB`) dan ikon ceklis `✓`.
  - *Rentang Harga*: Preset chips cepat (`< 25rb`, `25rb - 35rb`, `> 35rb`) terpadu dengan slider bar geser kustom.
  - *Urutkan Berdasarkan*: Radio grid 2-kolom (*Paling Populer, Rating Tertinggi, Harga Termurah, Menu Terbaru*).
  - *Footer Actions*: Tombol Reset dan tombol utama Terapkan Filter warna hijau tua `#0F3822`.
- **Integrasi**: Terhubung ke tombol filter `SlidersHorizontal` di [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue).

### Fase 7: Fitur View Mode Switcher (List vs 2-Column Grid)
- **Implementasi Opsi 1**: Menambahkan tombol toggle mini segmented `[ ☰ List | ⊞ Grid ]` di baris judul section pertama.
- **Pembersihan Badge Counter**: Menghapus lencana `3 Menu` agar judul bagian menu (*Signature & Rekomendasi Barista*) dapat tampil utuh dalam 1 baris lega tanpa terdorong atau patah baris (*no text wrap*).
- **Dukungan Dual-View**:
  - *Mode List*: Menampilkan kartu horizontal 1:1 (96×96 px) dengan deskripsi 2-baris dan tombol tambah di kanan.
  - *Mode Grid*: Menampilkan kartu vertikal 2-kolom (1:1 foto penuh di atas) persis seperti pada halaman Beranda `/v2`.
- **Refactoring & Efisiensi Bundle**:
  - Mengonsolidasikan data menu ke dalam struktur reaktif terpusat `menuSections`.
  - Mengurangi ukuran bundel JavaScript halaman `MenuV2View` dari 37.55 kB menjadi 26.53 kB.

---

## 3. Bukti Verifikasi

1. **Frontend Type-Check & Build**:
   ```bash
   npm --prefix frontend run build
   ```
   *Hasil*: **0 error, exit code 0** (2282 modul di-transformasi, bundel produksi berhasil dibuat).

2. **Backend Regression Test Suite**:
   ```bash
   npm test
   ```
   *Hasil*: **63/63 lulus (100% pass)** tanpa regresi pada modul Banners, Catalog, Operations, Orders, Payments, Preorder, Pricing, dan Promotions.

---

## 4. Status Rute & Komponen
- Halaman `/v2` (Beranda) dan `/v2/menu` (Katalog Penuh) berjalan mulus di server dev port 5173.
- Rute produksi `/` ([HomeView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue)) tetap murni dan tidak terdampak.
