# Brief Handoff: Fase 2 — Perombakan Urutan Form, Slider Bintang Rating, Toggle Diskon, Preset Nutrisi, BottomSheet Badge/Tag/Opsi, & Relasi Varian (`AdminProductFormV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 2 dari 3 fase yang disetujui user berdasarkan inspeksi `role-inspektur`)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminProductFormV2View.vue`)

1. **Top Bar Bersih:**
   - Hapus tombol/badge `• Tampil` dari header top bar (baris ~888–903), sisakan tombol Kembali, Judul (`Tambah Menu` / `Edit Menu`), dan tombol Hapus `<Trash2 />` di mode Edit.

2. **Susun Ulang Urutan Field Mengikuti Urutan Tampil `ProductDetailV2View.vue`:**
   - **Kartu 1 — Foto & Tampilan Produk:**
     1. **Media Uploader WebP** (+ toggle URL).
     2. **Badge Sorotan** (`badge`): ubah menjadi tombol selector yang membuka **BottomSheet Pilih Badge Sorotan** (`Kosongkan / Tidak Tampil`, `BEST SELLER`, `BARISTA PICK`, `WARM OVEN`, `FAVORIT`, `BARU`, + `Isi Sendiri (Custom)`), serta switch `Tandai sebagai Best Seller`.
     3. **Tag Singkat** (`tag`): ubah menjadi tombol selector yang membuka **BottomSheet Pilih Tag Singkat** (`Kosongkan / Tidak Tampil`, `Dingin / Hangat`, `Siap Minum • Botol Kaca`, `Aroma Daun Pandan Asli`, `Pilihan Oatmilk Tersedia`, `0 Kalori • Tanpa Gula`, `Bisa Dihangatkan`, `Favorit Teman Kopi`, + `Isi Sendiri (Custom)`).
     4. **Kategori** (BottomSheet).
     5. **Nama Menu**.
     6. **Nutrisi / Komposisi Bahan** (`nutritionNote`): tambahkan **chip preset cepat** yang dapat diketuk di bawah input (mis. `185 kkal • 100% Gula Aren`, `240 kkal • French Butter`, `0 kkal • Tanpa Gula`) supaya admin punya bayangan saat field kosong.
     7. **Deskripsi** (`description`): naikkan tinggi textarea menjadi **`rows="4"`** (lebih lega).
   - **Kartu 2 — Harga, Diskon, Estimasi & Ketersediaan:**
     1. **Harga Jual** (`22.000`).
     2. **Toggle ON/OFF "Aktifkan Harga Diskon / Coret"**:
        - Default `false` untuk produk baru; saat Edit otomatis `true` bila `existing.originalPrice && existing.originalPrice > 0`.
        - Input **Harga Coret** (`26.000`) hanya tampil bila toggle ON; saat OFF, simpan `originalPrice: null`. Saat ON, validasi agar nilai `> price`.
     3. **Estimasi Waktu Saji** (BottomSheet).
     4. Switch `Tersedia Sekarang`, `Tampilkan di Katalog Publik`, & `Mode Pre-Order`.
   - **Kartu 3 — Rating & Ulasan (Opsional):**
     1. **Rating Bintang + Range Slider (`0.0` – `5.0`, `step="0.1"`):**
        - Ganti BottomSheet angka rating dengan tampilan **5 bintang SVG proporsional** memakai teknik **2 layer bintang (`overflow-hidden` dengan `style="width: ...%"`, DILARANG memakai `<clipPath id>` di dalam `v-for`)**, ditambah `<input type="range" min="0" max="5" step="0.1" />` yang halus dan label `★ 4.9` (atau `Tidak Tampil` saat `0.0`).
        - Saat `0.0`, simpan `rating: null`.
     2. **Total Ulasan** (input angka murni + auto-format `1.4rb ulasan` / `14jt ulasan`).
   - **Kartu 4 — Varian & Grup Addon (+ Relasi `visibleVariantIds`):**
     - Di kartu ringkas Grup Addon, tampilkan info relasi varian bila dibatasi (mis. `Hanya: Iced`).
     - Di `deleteVariantFromSheet()` dan saat mengosongkan varian: bersihkan ID varian yang terhapus dari semua `addonGroups[].visibleVariantIds` (jika menjadi `[]`, ubah ke `null` / Semua Varian + info toast singkat). Di `handleSubmit()`, lakukan sanitasi defensif terhadap ID varian yang masih ada.
     - **Di dalam BottomSheet Editor Grup & Opsi Addon (`isGroupSheetOpen`):**
       - Bila `variants.length > 0`, tambahkan bagian **"Tampil untuk Varian"** (`Semua Varian` vs `Pilih Varian Tertentu` dengan pill centang per varian -> mengisi `visibleVariantIds`).
       - Ubah container kartu tiap Opsi Addon menjadi **`bg-white`** agar input **`bg-[#F7FAF8]`** di dalamnya seragam dengan style input form utama; ubah `Deskripsi Singkat` opsi menjadi `<textarea rows="2">`.
       - Ubah input `Badge Opsi` di dalam kartu opsi menjadi tombol selector yang membuka **`DrawerRootNested`** (import dari `vaul-vue`, dengan `z-[60]` pada `DrawerOverlay` dan `DrawerContent` agar tidak bentrok focus/z-index) berisi preset: `Kosongkan / Tidak Ada`, `Favorit`, `Rekomendasi`, `Best Seller`, `Hemat`, `Baru`, + `Custom`.
   - **Kartu 5 (Paling Bawah, Opsional) — Pengaturan URL / Slug:** pindahkan `Slug URL` ke kartu ringkas di paling bawah.

## Batasan
- Hanya ubah `frontend/src/views/AdminProductFormV2View.vue` pada Fase 2 ini.
- Jangan sentuh `ProductDetailV2View.vue` & `MenuV2View.vue` (Fase 3) maupun `src/`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
