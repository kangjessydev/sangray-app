# Brief Handoff: Langkah 1 — Lengkapi `displayType`, Ikon, Badge Opsi, & Rating/Ulasan di Katalog & Form Admin V2

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (Langkah 1 sebelum sinkronisasi ke User V2 di Langkah 2)

## Acuan Kontrak
Baca `docs/contract/v2-catalog-syntax-contract.md` sebelum mengedit.

## Ruang Lingkup Perubahan

### 1. `frontend/src/utils/v2CatalogStorage.ts`
- Perbarui tipe TypeScript sesuai `docs/contract/v2-catalog-syntax-contract.md`:
  - `V2Product`: tambahkan `rating?: string | null` dan `reviewCount?: string | null`.
  - `V2ProductVariant`: tambahkan `icon?: 'snowflake' | 'flame' | 'coffee' | 'sparkles' | null`.
  - `V2AddonGroup`: tambahkan `displayType?: 'tab' | 'radio' | 'checkbox'`.
  - `V2AddonOption`: tambahkan `badge?: string | null` dan `icon?: 'snowflake' | 'flame' | 'coffee' | 'sparkles' | null` (selain `description?: string | null` yang sudah ada).
- Perbarui seed produk awal (`DEFAULT_V2_PRODUCTS`) agar:
  - Memuat `rating` & `reviewCount` sesuai data aktual di `ProductDetailV2View.vue`.
  - Varian `Iced` memakai `icon: 'snowflake'` dan `Hot` memakai `icon: 'flame'`.
  - Grup addon memiliki `displayType` yang tepat (`Takaran Gula Aren`: `'radio'`, `Tingkat Es Batu`: `'radio'`, `Pilihan Susu`: `'radio'`, `Tambahan Topping`: `'checkbox'`) serta `badge` yang sesuai (mis. `'Favorit'` / `'Rekomendasi'` pada opsi unggulan).

### 2. `frontend/src/views/AdminProductFormV2View.vue`
- **Metadata Kartu User (Card 1 Accordion):**
  - Tambahkan input **`Rating`** (placeholder `4.9`) dan **`Total Ulasan`** (placeholder `1.4rb ulasan`), disertai catatan singkat bahwa field ini opsional dan tidak akan tampil di sisi user jika dikosongkan.
- **Varian (Card 3):**
  - Tambahkan pemilih ikon opsional (`Tanpa Ikon`, `Dingin/Es`, `Panas/Api`, `Kopi`, `Bintang/Spesial`) per varian.
- **Grup Addon (Card 3):**
  - Tambahkan pemilih **`Tipe Tampilan`** (`Tab`, `Radio / Toggle`, `Checkbox`) per grup addon.
    - Bila admin memilih `Tab` atau `Radio`, otomatis pastikan `maxSelections = 1` (bila sebelumnya > 1).
    - Bila admin memilih `Checkbox`, otomatis pastikan `maxSelections >= 2` (default jumlah opsi atau `3`).
  - Pada tiap **Opsi Addon** di dalam grup:
    - Tambahkan input opsional **`Badge Opsi`** (mis. `Favorit`, `Rekomendasi`).
    - Tampilkan pemilih **`Ikon Tab`** saat `group.displayType === 'tab'`.
    - Pertahankan input **`Deskripsi Singkat`** (relevan untuk `radio` / `checkbox`).
  - Perbarui fungsi **"Gunakan Preset Minuman Sangray"** agar mengisi `displayType`, `icon` varian, dan `badge` opsi default.

## Batasan
- Hanya ubah `frontend/src/utils/v2CatalogStorage.ts` dan `frontend/src/views/AdminProductFormV2View.vue`.
- Jangan sentuh `src/` (backend), `MenuV2View.vue`, maupun `ProductDetailV2View.vue` (itu Langkah 2).

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
