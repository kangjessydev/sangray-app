# Brief Handoff: Fase B — Form Tambah & Edit Produk Admin V2 (`AdminProductFormV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (lanjutan dari Fase A `049-asisten-to-frontend-admin-menu-v2-phase-a.md`)

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/AdminProductFormV2View.vue` (Baru)
Buat halaman form Tambah & Edit Produk bergaya Sangray V2 (`#F3F7F4`, kartu `rounded-3xl`, inner `#F7FAF8`, `max-w-md mx-auto`, `tabular-nums`, ikon Lucide tanpa emoji) yang terhubung ke `v2CatalogStorage.ts`:

- **Sticky Top Bar:**
  - Tombol Kembali ke `/v2/admin/menu`, judul `"Tambah Menu"` atau `"Edit Menu"`, pill status (`Tampil` / `Sembunyi`), serta tombol Hapus `<Trash2 />` di mode Edit (dengan BottomSheet `vaul-vue` konfirmasi hapus).
- **Card 1 — Foto & Info Dasar:**
  - Preview foto produk (`aspect-[16/11] rounded-2xl`), input URL gambar, dan tombol unggah gambar lokal (`accept="image/*"`, `FileReader` data-URI maks 5 MB).
  - Nama Produk (`name`, wajib), Slug (`slug`, auto-generate via `slugifyV2` saat nama diketik bila belum diedit manual, plus tombol edit/kunci), Kategori (`categoryId` dari `loadV2Categories()`), Deskripsi (`description`), Urutan Tampil (`sortOrder`).
  - Accordion/section ringkas **"Metadata Kartu User (Opsional)"**: `badge`, `tag`, `prepTime`, `nutritionNote`, `isBestSeller`.
- **Card 2 — Harga, Stok & Pre-Order:**
  - Harga Jual (`price`, wajib `>= 0`) & Harga Coret (`originalPrice`, opsional) dengan badge otomatis **`Hemat X%`** bila `originalPrice > price`.
  - Switch `Tersedia Sekarang` (`isAvailable`) & Switch `Tampilkan di Katalog Publik` (`isActive`).
  - Switch `Mode Pre-Order` (`isPreorder`): menampilkan input `preorderLeadDays` & `preorderNote` secara kondisional saat aktif.
- **Card 3 — Varian & Grup Addon (Kontekstual Minuman vs Pastry):**
  - Banner kontekstual berdasarkan kategori:
    - Untuk kategori **Minuman / Paket**: tombol 1-klik **"Gunakan Preset Minuman Sangray"** (mengisi varian `Iced` & `Hot` + 4 grup standar: `Takaran Gula Aren`, `Tingkat Es Batu`, `Pilihan Susu`, `Tambahan Topping`).
    - Untuk kategori **Pastry & Bakes**: info bahwa menu pastry tidak wajib memiliki varian/addon minuman, plus tombol **"Kosongkan Varian & Opsi"** bila masih ada sisa opsi.
  - CRUD **Varian** (`name`, `priceAdjustment` bertanda `+/-`, `isAvailable`).
  - CRUD **Grup Addon** (`name`, `minSelections` / rule Wajib-Opsional, `maxSelections` / tunggal-multi, `isActive`) beserta **Opsi Addon** di dalamnya (`name`, `price` `0 = Gratis`, `description` opsional, `isAvailable`).
- **Sticky Bottom Save Bar:**
  - Tombol penuh **`Simpan Menu`** (`bg-[#0F3822] text-white rounded-full`), validasi field wajib & angka valid, simpan via `upsertV2Product`, toast sukses, lalu kembali ke `/v2/admin/menu`.

### 2. `frontend/src/router/index.ts`
- Perbarui route `/v2/admin/products/new` (`admin-v2-product-new`) dan `/v2/admin/products/:id/edit` (`admin-v2-product-edit`) agar memakai `AdminProductFormV2View.vue` (menggantikan `AdminProductFormView.vue` V1).

## Batasan
- Jangan sentuh `src/` (backend), `AdminProductFormView.vue` (biarkan V1 untuk rute `/admin/*`), maupun `MenuV2View.vue`/`ProductDetailV2View.vue` (Fase C).

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
