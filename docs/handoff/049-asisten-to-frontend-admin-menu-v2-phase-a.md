# Brief Handoff: Fase A — Katalog Lokal V2 & Redesign Halaman List Menu Admin V2 (`AdminMenuV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (mengikuti rancangan Manajemen Menu Admin V2, tanpa meniru V1)

## Tujuan Fase A
Membangun sumber data katalog lokal V2 (`localStorage` + seed katalog aktual User V2) dan meredesain `AdminMenuV2View.vue` agar bergaya Sangray V2 (`#F3F7F4`, kartu `rounded-3xl`, ikon Lucide tanpa emoji, `tabular-nums`, BottomSheet `vaul-vue`) dengan fitur List, Filter Kategori & Status, CRUD Kategori, Toggle Cepat Stok, dan Hapus Produk. *(Form Tambah/Edit `AdminProductFormV2View.vue` akan dikerjakan pada Fase B setelah Fase A selesai).*

## Ruang Lingkup Perubahan

### 1. `frontend/src/utils/v2CatalogStorage.ts` (Baru)
- Buat helper/penyimpanan katalog frontend-only berbasis `localStorage` (`sangray_v2_catalog_categories` & `sangray_v2_catalog_products`) dengan tipe TypeScript yang bersih dan selaras dengan `database-schema.md` + `src/database/schema.ts` + metadata User V2:
  - **Kategori awal** (sesuai `MenuV2View.vue`): `Signature`, `Espresso & Klasik`, `Non-Coffee`, `Pastry & Bakes`, `Paket`.
  - **Seed Produk awal** diambil dari produk aktual di `MenuV2View.vue` & `ProductDetailV2View.vue` (`Artisan Cold Brew Aceh Gayo` Rp 28.000, `Kopi Susu Aren Sangray` Rp 22.000, `Cafe Latte Velvety` Rp 24.000, `Artisan Matcha Uji Latte` Rp 27.000, `Americano Gayo Mandheling` Rp 20.000, `Butter Croissant Renyah` Rp 18.000, `Pain Au Chocolat Noir` Rp 22.000, dll. beserta `originalPrice`, `imagePath`, `description`, `isPreorder`, `preorderLeadDays`, `preorderNote`, `badge`, `tag`, `prepTime`, `nutritionNote`, `variants`, dan `addonGroups`).
  - **Aturan Minuman vs Pastry:** produk Minuman memiliki varian (`Iced`, `Hot`) & grup addon (`Takaran Gula Aren`, `Tingkat Es Batu`, `Pilihan Susu`, `Tambahan Topping`), sedangkan produk Pastry (`PASTRY & BAKES`) memiliki `variants: []` dan `addonGroups: []`.
  - Sediakan fungsi CRUD bersih: `loadV2Categories()`, `saveV2Categories()`, `loadV2Products()`, `saveV2Products()`, `getV2ProductById(id)`, `upsertV2Product(product)`, `deleteV2Product(id)`, `toggleV2ProductAvailability(id, isAvailable)`.

### 2. `frontend/src/views/AdminMenuV2View.vue` (Redesign Total V2 — Frontend-Only Mode)
- Putus panggilan API `/admin/catalog/*` sementara (gunakan `v2CatalogStorage.ts` dengan komentar `// [FRONTEND-ONLY MODE]`).
- **Sticky Header:**
  - Judul `Kelola Menu` + subteks `X tersedia • Y habis`.
  - Tombol ikon/pill **`Kategori`** (membuka BottomSheet Kelola Kategori: lihat jumlah menu per kategori, tambah kategori baru, edit nama kategori, hapus kategori dengan perlindungan/pesan jelas).
  - Tombol utama **`+ Tambah`** (`bg-[#0F3822] text-white rounded-full`) menuju `/v2/admin/products/new`.
- **Kartu KPI 3-Kolom** (di atas canvas `#F3F7F4`): `Total Menu` | `Tersedia` | `Habis` (`tabular-nums`, senada dengan KPI di `AdminOrdersV2View.vue`).
- **Filter 2-Lapis + Search:**
  - Baris 1: Segmented pill status stok (`Semua`, `Tersedia`, `Habis`).
  - Baris 2: Horizontal scrollable category pills (`Semua` + daftar kategori dari `v2CatalogStorage`).
  - Baris 3: Search bar `rounded-2xl` (cari nama/deskripsi/kategori).
- **Kartu Produk V2 (`rounded-3xl bg-white border border-gray-200/80 p-3.5 shadow-2xs`):**
  - Thumbnail `w-16 h-16 rounded-2xl` dengan overlay `Habis` jika `!isAvailable` & badge `PO` jika `isPreorder`.
  - Nama produk, chip kategori + ringkasan varian/addon (mis. `2 Varian • 4 Grup Opsi` atau `Tanpa Varian`), badge `Sembunyi` jika `!isActive`, harga jual (`tabular-nums font-black text-[#0F3822]`) + harga coret `originalPrice` (`line-through text-gray-400`) bila ada.
  - Aksi di kartu:
    - Switch cepat `Tersedia / Habis` (langsung update ke `v2CatalogStorage` + toast).
    - Tombol **Edit** (ikon `<Pencil />`, menuju `/v2/admin/products/${prod.id}/edit`).
    - Tombol **Hapus** (ikon `<Trash2 />`, membuka **BottomSheet Konfirmasi Hapus** yang menampilkan nama produk sebelum benar-benar menghapus dari `v2CatalogStorage`).

## Batasan
- Jangan sentuh `src/` (backend), `AdminProductFormView.vue` (V1), maupun halaman User V2 (`MenuV2View.vue`, `ProductDetailV2View.vue`) pada Fase A ini.
- Gunakan `vaul-vue` (`DrawerRoot` / `DrawerPortal` / `DrawerOverlay` / `DrawerContent`) dan ikon Lucide tanpa emoji.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
