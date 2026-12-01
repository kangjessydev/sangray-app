# Brief Handoff: Langkah 2 — Sinkronisasi Dinamis `MenuV2View` & `ProductDetailV2View` dengan `v2CatalogStorage`

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (Langkah 2 — menghubungkan perubahan Admin Menu V2 ke User V2)

## Acuan Kontrak
- `docs/contract/v2-catalog-syntax-contract.md`
- `frontend/src/utils/v2CatalogStorage.ts`

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/MenuV2View.vue`
- **Sumber Data Dinamis (`v2CatalogStorage.ts`):**
  - Ganti daftar menu hardcoded dengan pembacaan dari `loadV2Categories()` dan `loadV2Products()` (tampilkan hanya produk dengan `isActive !== false`, urut berdasarkan `sortOrder`).
  - Tampilkan status `Habis` (`!isAvailable`), badge `PO H-X` (`isPreorder`), `badge`, `tag` (sembunyikan jika kosong), harga jual, dan harga coret `originalPrice` (`v-if="originalPrice && originalPrice > price"`).
- **Filter Taksonomi Berbasis Varian & Addon Aktual:**
  - Hapus pengecualian hardcode `sec.category === 'pastry'` pada filter `Dingin`.
  - Bangun filter chip dinamis (taksonomi) dari varian & opsi addon yang benar-benar ada di produk aktif (mis. `Dingin` / `Iced`, `Panas` / `Hot`, `Oatmilk`, dll.) sehingga filtering benar-benar mengecek apakah produk memiliki varian/opsi addon yang cocok dan tersedia (`isAvailable !== false`).
- **Tombol `+` Tambah Cepat:**
  - Jika produk memiliki varian atau grup addon aktif (`variants.length > 0 || activeAddonGroups.length > 0`), arahkan ke `/v2/menu/${slug}` agar user memilih opsi terlebih dahulu; jika tidak punya varian & addon (seperti Pastry tanpa opsi), langsung tambahkan ke `cartStore`.

### 2. `frontend/src/views/ProductDetailV2View.vue`
- **Sumber Data Dinamis (`v2CatalogStorage.ts`):**
  - Muat produk berdasarkan `route.params.slug` dari `loadV2Products()` (filter `isActive !== false`).
- **Sembunyikan Jika Kosong (`v-if` — Hide If Empty):**
  - Pasang `v-if` yang ketat pada: `rating` (+ `reviewCount`), `prepTime`, `badge`, `tag`, `nutritionNote`, `description`, dan `originalPrice` (diskon). Bila admin mengosongkannya, elemen tersebut **tidak dirender**.
- **Render Varian & Grup Addon 100% Dinamis:**
  - **Varian (`variants`):** hanya tampil jika `variants.length > 0`. Render tombol pilihan dengan ikon dari `variant.icon` (`Snowflake`, `Flame`, `Coffee`, `Sparkles`), `priceAdjustment`, dan status `!variant.isAvailable`.
  - **Grup Addon (`addonGroups` dengan `isActive !== false`):** render dinamis sesuai `group.displayType`:
    - `'tab'`: pill/tab berikon (`option.icon`), label, `option.badge` (jika ada), harga (`+Rp...` atau `Gratis`).
    - `'radio'`: daftar pilih tunggal dengan indikator radio, `option.description` (jika ada), `option.badge` (jika ada), dan harga.
    - `'checkbox'`: daftar centang multi-pilih (hormati batas `group.maxSelections`), `option.description` (jika ada), `option.badge` (jika ada), dan harga.
  - Tampilkan badge **`WAJIB`** (`minSelections >= 1`) vs **`OPSIONAL`** (`minSelections === 0`) dan validasi pemenuhan grup wajib sebelum tombol `Tambah ke Keranjang` bisa disubmit.
  - Saat `Tambah ke Keranjang`, hitung `unitPrice = basePrice + variantAdjustment + sum(selectedAddons.price)` dan simpan `selectedAddons` lengkap dengan `groupName: group.name` agar terbaca rapi sampai ke Checkout & Admin.

## Batasan
- Hanya ubah `frontend/src/views/MenuV2View.vue` dan `frontend/src/views/ProductDetailV2View.vue`.
- Jangan sentuh `src/` (backend) maupun file Admin/Kurir.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
