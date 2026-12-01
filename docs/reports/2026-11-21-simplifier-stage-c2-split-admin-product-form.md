# Laporan Tahap C2 — Dekomposisi *God-View* `AdminProductFormV2View.vue`

- **Tanggal:** 2026-11-21
- **Peran:** `role-simplifier`
- **Dasar Tugas:** [084-asisten-to-simplifier-stage-c2-split-admin-product-form.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/084-asisten-to-simplifier-stage-c2-split-admin-product-form.md)
- **Jenis Perubahan:** *Behavior-Preserving Refactor* (tanpa perubahan fitur, aturan bisnis, atau tampilan visual)

---

## 1. Ringkasan Eksekusi

Berhasil memecah *God-View* [AdminProductFormV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminProductFormV2View.vue) dari **3.086 baris** menjadi orchestrator ringkas **782 baris** (**-74,7%**), menyatukan 4 BottomSheet preset + input custom yang copy-paste (`Estimasi Waktu Saji`, `Badge Sorotan`, `Tag Singkat`, dan `Badge Opsi` nested) ke 1 komponen generik [ProductPresetPickerSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductPresetPickerSheet.vue), serta memigrasikan **100% (8/8)** drawer `vaul-vue` mentah ke wrapper standar `<V2BottomSheet>`.

---

## 2. Metrik Sebelum vs Sesudah

### A. Ukuran File & Bundle

| Metrik | Sebelum (Baseline) | Sesudah (Tahap C2) | Delta |
|---|---:|---:|---:|
| Baris `AdminProductFormV2View.vue` | `3.086` baris | `782` baris | **`-2.304` baris (-74,7%)** |
| Import `vaul-vue` / `<DrawerRoot*>` mentah di Form Produk | `8` blok inline | `0` blok inline (`100%` `<V2BottomSheet>`) | **`-8` blok (-100%)** |
| Sheet Preset+Custom Duplikat | `4` implementasi terpisah (~500+ baris + 12 state/handler) | `1` komponen generik (`ProductPresetPickerSheet.vue`, `282` baris) | **`-3` duplikasi sheet** |
| Ukuran Chunk `AdminProductFormV2View-*.js` | `91.08 kB` (gzip `18.23 kB`) | `88.80 kB` (gzip `20.57 kB`) | **`-2.28 kB` (-2,5% raw)** |
| Ukuran Main Entry `index-*.js` | `229.22 kB` (gzip `79.55 kB`) | `229.22 kB` (gzip `79.53 kB`) | Stabil (`-0.02 kB` gzip) |
| Status Build (`vue-tsc -b && vite build`) | Exit code `0` | Exit code `0` | Hijau |

### B. Rincian File Hasil Dekomposisi (`frontend/src/components/v2/admin/product-form/`)

| File | Baris | Tanggung Jawab |
|---|---:|---|
| [AdminProductFormV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminProductFormV2View.vue) | `782` | Orchestrator state form, validasi & `upsertV2Product`, sticky bar, serta sheet Kategori & Hapus berbasis `<V2BottomSheet>` |
| [ProductAddonGroupSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductAddonGroupSheet.vue) | `722` | Editor grup addon, aturan pilih, relasi `visibleVariantIds`, akordion opsi, & nested `<ProductPresetPickerSheet>` |
| [ProductIdentitySection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductIdentitySection.vue) | `396` | Kartu 1: Uploader foto WebP, URL opsional, Nama, Slug lock/auto, trigger Kategori/Badge/Tag, Nutrisi + preset, Deskripsi |
| [ProductPresetPickerSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductPresetPickerSheet.vue) | `282` | Sheet pemilih preset + input custom generik berbasis `<V2BottomSheet>` (layout `pills` & `radio-list`, dukung `nested`) |
| [ProductPricingScheduleSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductPricingScheduleSection.vue) | `244` | Kartu 2: Harga jual, diskon/harga coret, trigger Waktu Saji, switch ketersediaan/aktif/Pre-Order + lead time & catatan |
| [ProductVariantEditorSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductVariantEditorSheet.vue) | `234` | Sheet editor varian (nama, selisih harga bertanda, ikon varian, switch ketersediaan, hapus/simpan) berbasis `<V2BottomSheet>` |
| [ProductCustomizationsSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductCustomizationsSection.vue) | `213` | Kartu 4: Banner kontekstual Pastry vs Preset Minuman Sangray, daftar kartu ringkas Varian & Grup Opsi Addon |
| [ProductReviewSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductReviewSection.vue) | `200` | Kartu 3: Rating bintang interaktif, slider skala `0.0–5.0` (51 ticks) + scoped thumb CSS, & Total Ulasan |
| [productFormHelpers.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/productFormHelpers.ts) | `113` | Konstanta preset & ikon, formatter angka ribuan (`formatThousands`/`parseDigits`), formatter ulasan, & helper ringkasan |

---

## 3. Bukti Verifikasi

1. **Line Count (`wc -l`):**
   - `AdminProductFormV2View.vue`: `782` baris (sebelumnya `3.086` baris).
   - 8 modul baru di `frontend/src/components/v2/admin/product-form/` tercatat rapi dengan total `2.404` baris.
2. **Audit Zero Raw `vaul-vue`:**
   - Perintah: `grep -rn "vaul-vue\|DrawerRoot" frontend/src/views/AdminProductFormV2View.vue frontend/src/components/v2/admin/product-form/`
   - Hasil: `ZERO raw vaul-vue/DrawerRoot imports found`.
3. **TypeScript & Production Build:**
   - Perintah: `cd frontend && npm run build` (`vue-tsc -b && vite build`)
   - Hasil: **Exit code `0`**, `2350 modules transformed`, `AdminProductFormV2View-GJNszulP.js 88.80 kB │ gzip: 20.57 kB`, selesai dalam `14.64s`.
4. **Checklist SOP & Perilaku:**
   - [x] Schema Mirroring 100% kolom `V2CatalogProduct` tetap utuh.
   - [x] Upload foto WebP (`compressImageToWebpDataUrl`), validasi harga/diskon/PO/varian/addon, dan reset `visibleVariantIds` saat varian dihapus tetap identik.
   - [x] A11y (`aria-label`, `aria-pressed`, `aria-expanded`, `role="switch"`, `:focus-visible`, `DrawerTitle`/`DrawerDescription` lewat `<V2BottomSheet>`) dan `tabular-nums` tetap terjaga.
   - [x] `CHANGELOG.md` diperbarui (`Dihapus & Alasan` + `Diubah`).

---

## 4. Log Penyimpangan
Tidak ada penyimpangan dari ruang lingkup Handoff 084.
