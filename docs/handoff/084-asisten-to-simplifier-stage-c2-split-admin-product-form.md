---
id: 084-asisten-to-simplifier-stage-c2-split-admin-product-form
from: role-asisten
to: role-simplifier
status: done
date: 2026-11-21
---

# Handoff 084: Tahap C2 — Pemecahan *God-View* `AdminProductFormV2View.vue` (3.086 Baris)

## Konteks
`frontend/src/views/AdminProductFormV2View.vue` saat ini memiliki **3.086 baris** (4.4x batas ideal `<= 700` baris di `docs/conventions.md:51`), memuat 8 `<DrawerRoot>`/`<DrawerRootNested>` (`vaul-vue`) inline termasuk 4 sheet preset+custom yang diduplikasi (~500 baris).
Pada Tahap C2 ini, lakukan ***behavior-preserving refactor***: pecah `AdminProductFormV2View.vue` menjadi sub-komponen domain yang bersih dan seragam memakai `<V2BottomSheet>` (hasil Tahap C1) tanpa mengubah tampilan maupun perilaku fitur.

## Ruang Lingkup Tahap C2
1. **Audit Baseline File Target:** Catat jumlah baris (`wc -l`) `AdminProductFormV2View.vue` sebelum refactor (`3.086` baris) dan baseline ukuran chunk Vite-nya (`90.49 kB`).
2. **Ekstrak Sub-Komponen Domain ke `frontend/src/components/v2/admin/product-form/`:**
   - **`ProductPresetPickerSheet.vue`:** Satukan 4 sheet pemilih preset + input custom yang copy-paste (kategori, badge, satuan, dsb. — periksa di file aktual) menjadi 1 komponen generik berbasis `<V2BottomSheet>` (mendukung `nested` bila diperlukan).
   - **`ProductVariantEditorSheet.vue`:** Ekstrak sheet editor varian (nama varian, harga jual, harga modal, margin, stok/ketersediaan) berbasis `<V2BottomSheet>`.
   - **`ProductAddonGroupSheet.vue`:** Ekstrak sheet editor grup addon & daftar opsi addon (termasuk nested drawer bila ada) berbasis `<V2BottomSheet>`.
   - **Section/Card Utama** (misal `ProductIdentitySection.vue`, `ProductPricingScheduleSection.vue`, atau `ProductReviewSection.vue` sesuai struktur aktual di `AdminProductFormV2View.vue`) sehingga file utama `AdminProductFormV2View.vue` turun drastis menjadi **orchestrator ringkas** (target **< 900 baris**, idealnya <= 700 baris).
3. **Jaga 100% Perilaku & Type Safety:**
   - Semua `v-model`, props, emits, validasi, upload foto WebP, drag-and-drop (`vue-draggable-plus` bila ada), dan tombol Simpan harus bekerja 100% identik.
   - Jangan menambah fitur baru di tahap ini (fokus murni simplifikasi & dekomposisi).

## Verifikasi & Laporan Metrik (Wajib `/role-simplifier`)
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Laporkan tabel **Sebelum vs Sesudah** (jumlah baris `AdminProductFormV2View.vue`, daftar & baris sub-komponen baru, jumlah baris duplikasi yang dipangkas, dan ukuran chunk hasil build).
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-simplifier-stage-c2-split-admin-product-form.md`.
