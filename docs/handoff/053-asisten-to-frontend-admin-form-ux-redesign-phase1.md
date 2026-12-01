# Brief Handoff: Fase 1 — Redesign Form Menu Admin V2 (Media Uploader WebP, 1-Kolom Kontekstual, & BottomSheet Varian/Addon)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (perbaikan UX & responsivitas mobile sesuai diskusi & persetujuan user)

## Ruang Lingkup Perubahan (Fase 1)

### 1. Helper Auto-Compress & Convert ke WebP (`frontend/src/utils/imageWebp.ts`, Baru)
- Buat helper `compressImageToWebpDataUrl(file: File, options?: { maxWidth?: number; quality?: number }): Promise<{ dataUrl: string; sizeKb: number }>`:
  - Membaca file gambar (`File` / `createImageBitmap` atau `Image` + `FileReader`), resize proporsional bila lebar > `1000px` (`maxWidth = 1000`), lalu render ke `<canvas>` dan ekspor ke **`image/webp`** dengan kualitas `0.82` (fallback ke `image/jpeg` hanya jika browser sangat lama tidak mendukung `webp`).
  - Mengembalikan data URL WebP yang jauh lebih ringan (~80–150 KB) agar cepat dan hemat `localStorage`.

### 2. Redesign Total `frontend/src/views/AdminProductFormV2View.vue`
Gunakan gaya Sangray V2 (`#F3F7F4`, kartu `rounded-3xl`, inner `#F7FAF8`, `max-w-md mx-auto`, input nyaman di HP `h-11 rounded-2xl`, `tabular-nums`, ikon Lucide tanpa emoji, fokus 1-kolom vertikal agar tidak sempit di layar mobile):

1. **Media Uploader WebP (Di Dalam Bingkai Foto — Tanpa Tombol Meluber):**
   - Hilangkan baris `[input URL] [Tombol Unggah]` yang berdesakan sampai keluar kartu.
   - Saat foto kosong: tampilkan area *tap-to-upload* (`aspect-[16/11] rounded-2xl border-2 border-dashed border-gray-200 bg-[#F7FAF8]`) yang bisa diketuk langsung untuk memilih foto (otomatis compress + convert WebP, tampilkan info ukuran hasil WebP ringkas).
   - Saat foto ada: tampilkan preview penuh `aspect-[16/11] rounded-2xl` dengan **2 tombol kecil melayang rapi di dalam sudut bingkai** (`Ganti Foto` dan `Hapus`), tidak keluar kartu.
   - Di bawah bingkai foto: tombol teks/toggle kecil **"Atau tempel link gambar (URL)"** yang membuka input URL `w-full` bersih bila dibutuhkan.

2. **Pengelompokan Kontekstual 1-Kolom Penuh (Hapus Kotak "Metadata Kartu User"):**
   - **Kartu 1 — Foto & Identitas Menu:**
     - Media Uploader WebP.
     - Nama Produk (`w-full`).
     - Slug (`w-full`, ringkas dengan tombol kunci/edit).
     - Kategori (`w-full`, **tanpa** input angka `Urutan` di sebelahnya).
     - Deskripsi (`textarea`, `w-full`).
     - Nutrisi / Komposisi Bahan (`w-full`, opsional).
     - Sorotan / Label: `Badge` & `Tag Singkat` (`grid-cols-1 sm:grid-cols-2 gap-3`).
   - **Kartu 2 — Harga, Waktu Saji & Ketersediaan:**
     - Harga Jual (`w-full`, `inputmode="numeric"`).
     - Harga Coret / Sebelum Diskon (`w-full`, `inputmode="numeric"`, + badge otomatis `Hemat X%` bila `originalPrice > price`).
     - Estimasi Waktu Saji (`prepTime`, mis. `10–15 mnt`, `w-full`).
     - Switch `Tersedia Sekarang` (`isAvailable`), Switch `Tampilkan di Katalog Publik` (`isActive`), Switch `Mode Pre-Order` (`isPreorder` → membuka `preorderLeadDays` & `preorderNote` `w-full`).
   - **Kartu 3 — Ulasan Pelanggan (Opsional):**
     - `Rating` & `Total Ulasan` (`grid-cols-1 sm:grid-cols-2 gap-3`, keterangan bahwa bila kosong otomatis sembunyi di sisi user).
   - **Kartu 4 — Varian & Grup Addon (Kartu Ringkas + Editor BottomSheet `vaul-vue`):**
     - Di halaman utama form, **jangan** menumpuk form input bersarang yang panjang.
     - Tampilkan banner kontekstual (tombol preset `"Gunakan Preset Minuman Sangray"` untuk Minuman/Paket, atau `"Kosongkan Varian & Opsi"` untuk Pastry).
     - **Daftar Varian:** tampil sebagai daftar kartu ringkas (`Nama Varian • +Rp X / Gratis • Tersedia`) + tombol **`+ Tambah Varian`**. Mengetuk kartu varian atau `+ Tambah Varian` membuka **BottomSheet Editor Varian (`vaul-vue`)** (1 kolom lega: Nama Varian, Selisih Harga `inputmode="numeric"`, Pemilih Ikon, Switch Tersedia, tombol Hapus & Simpan).
     - **Daftar Grup Addon:** tampil sebagai daftar kartu ringkas (`Nama Grup • Tab/Radio/Checkbox • Wajib/Opsional • N opsi`) + tombol **`+ Tambah Grup Opsi`**. Mengetuk kartu grup atau `+ Tambah Grup Opsi` membuka **BottomSheet Editor Grup & Opsi Addon (`vaul-vue`, `max-h-[88vh]`, header sticky, body scrollable 1 kolom lega, footer CTA sticky `Simpan Grup`)**:
       - Di dalam BottomSheet: Nama Grup, Tipe Tampilan (`Tab`, `Radio / Toggle`, `Checkbox`), Aturan Wajib (`minSelections >= 1`) & Maksimal Pilih, serta daftar Opsi Addon (tiap opsi tersusun rapi 1 kolom lega: Nama, Harga `0 = Gratis`, Deskripsi Singkat, Badge Opsi, Ikon Tab bila `Tab`, Switch Tersedia, Hapus Opsi) + tombol `+ Tambah Opsi` & `Hapus Grup`.

## Batasan
- Hanya buat `frontend/src/utils/imageWebp.ts` dan perbarui `frontend/src/views/AdminProductFormV2View.vue`.
- Pertahankan `sortOrder` di data saat simpan (default `existing.sortOrder ?? 0`, nanti diatur lewat drag-and-drop di Fase 2 `AdminMenuV2View.vue`).
- Jangan sentuh `src/` (backend) maupun file User/Kurir.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
