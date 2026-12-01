# Kontrak Baku Katalog & Opsi Produk V2 (Acuan FE, BE, & DB)

- **Tujuan:** Mencatat seluruh field produk, varian, dan grup addon dinamis V2 (termasuk ekstensi UX yang belum ada di tabel `products` / `product_addon_options` lama) agar selaras saat integrasi Backend & Database.

## 1. Produk (`V2Product` / `products`)
- Field inti DB: `id`, `categoryId`, `name`, `slug`, `description`, `imagePath`, `price`, `originalPrice`, `isAvailable`, `isActive`, `isPreorder`, `preorderLeadDays`, `preorderNote`, `sortOrder`.
- Field UX V2 tambahan (opsional — disembunyikan di User V2 jika kosong/`null`):
  - `badge`: `string | null` (contoh: `'BEST SELLER'`, `'BARISTA PICK'`, `'WARM OVEN'`)
  - `tag`: `string | null` (contoh: `'Dingin / Hangat'`, `'Bisa Dihangatkan'`)
  - `prepTime`: `string | null` (contoh: `'10–15 mnt'`)
  - `nutritionNote`: `string | null` (contoh: `'185 kkal • 100% Gula Aren Murni'`)
  - `rating`: `string | null` (contoh: `'4.9'`)
  - `reviewCount`: `string | null` (contoh: `'1.4rb ulasan'`)
  - `isBestSeller`: `boolean` *(dihitung otomatis oleh Backend/DB dari query penjualan terbanyak — bukan input manual admin)*

## 2. Varian (`V2ProductVariant` / `product_variants`)
- `id`, `name`, `priceAdjustment` (`number`), `isAvailable` (`boolean`).
- Ekstensi UX V2 opsional:
  - `icon`: `'snowflake' | 'flame' | 'coffee' | 'sparkles' | null` (ikon pada tab varian di detail produk).

## 3. Grup Addon (`V2AddonGroup` / `product_addon_groups`)
- Field inti DB: `id`, `name`, `minSelections` (`>= 1` = Wajib, `0` = Opsional), `maxSelections` (`1` = tunggal, `> 1` = multi), `sortOrder`, `isActive`.
- Ekstensi UX V2:
  - `displayType`: `'tab' | 'radio' | 'checkbox'`
    - `'tab'`: pilihan pill/tab berikon (cocok untuk 2–3 opsi ringkas).
    - `'radio'`: daftar pilih tunggal dengan deskripsi singkat.
    - `'checkbox'`: daftar centang multi-pilih (`maxSelections > 1`).
  - `visibleVariantIds`: `string[] | null` (opsional — `null` atau kosong berarti tampil untuk **semua** varian; bila berisi array ID varian, grup addon ini hanya tampil saat salah satu varian tersebut dipilih di sisi user, mis. `Tingkat Es Batu` hanya untuk varian `Iced`).

## 4. Opsi Addon (`V2AddonOption` / `product_addon_options`)
- Field inti DB: `id`, `name`, `price` (`0` = Gratis), `isAvailable`, `sortOrder`.
- Ekstensi UX V2 opsional:
  - `description`: `string | null` (subteks penjelas untuk `radio` / `checkbox`).
  - `badge`: `string | null` (contoh: `'Favorit'`, `'Rekomendasi'`).
  - `icon`: `'snowflake' | 'flame' | 'coffee' | 'sparkles' | null` (untuk grup bertipe `tab`).
