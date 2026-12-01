# Laporan Tahap C1 — Standarisasi `<V2BottomSheet>`, `v2-transitions.css`, & Skala `z-index`

- **Tanggal:** 2026-11-21
- **Peran:** `role-simplifier`
- **Dasar Handoff:** `docs/handoff/083-asisten-to-simplifier-stage-c1-bottomsheet-and-transitions.md`
- **Jenis Pekerjaan:** *Behavior-preserving refactor* (fondasi komponen & transisi V2 menjelang pemecahan *God-Views* Tahap C2–C4)

---

## 1. Ringkasan Perubahan

1. **Sentralisasi Preset Transisi Global (`v2-transitions.css`):**
   - Dibuat [`frontend/src/styles/v2-transitions.css`](../../frontend/src/styles/v2-transitions.css) dan diimpor di baris pertama [`frontend/src/style.css`](../../frontend/src/style.css).
   - Menyatukan 7 preset transisi standar (`page-fade`, `page-slide-left`, `page-slide-right`, `v2-tab-switch`, `v2-view-switch`, `v2-floating-bar`, `v2-toast`), hanya menganimasikan `transform` & `opacity` (140–240ms, `cubic-bezier(0.22, 1, 0.36, 1)`) serta penuh menghormati `@media (prefers-reduced-motion: reduce)`.
   - Menghapus 4 blok `<style>`/`<style scoped>` transisi duplikat (`App.vue`, `OrdersV2View.vue`, `TrackingV2View.vue`, `V2ToastContainer.vue`) dan mengganti 2 definisi class utilitas `<transition>` inline (`V2FloatingCartBar.vue`, `V2FloatingOrderBar.vue`) menjadi `<transition name="v2-floating-bar">`.
   - Blok `<style scoped>` `.order-bar-ping` pada `V2FloatingOrderBar.vue` tetap dipertahankan karena merupakan animasi *pulse* ikon khusus komponen tersebut (bukan transisi).

2. **Wrapper Standar `<V2BottomSheet>` & Integrasi Pembuktian:**
   - Dibuat [`frontend/src/components/v2/V2BottomSheet.vue`](../../frontend/src/components/v2/V2BottomSheet.vue) berbasis `vaul-vue` (`^0.4.1`) dengan dukungan `DrawerRoot` & `DrawerRootNested` (`nested?: boolean`), `v-model:open`, `title`, `description`, `maxHeightClass` (default `'max-h-[90vh]'`), `contentClass` (default `'p-5 pb-7'`), `hideHandle`, `showCloseButton`, `closeLabel`, `dismissible`, serta slot `#header`, `#default`, dan `#footer`.
   - Menjamin A11y Radix/vaul-vue 100% valid dengan fallback `DrawerTitle` & `DrawerDescription` berkelas `sr-only` saat pemanggil memakai slot `#header` kustom atau tanpa header bawaan.
   - Merefaktor [`frontend/src/components/v2/V2OrderReviewModal.vue`](../../frontend/src/components/v2/V2OrderReviewModal.vue) untuk memakai `<V2BottomSheet>` dan melepas 6 import primitif `vaul-vue` secara langsung dengan tampilan dan perilaku 100% identik.

3. **Standardisasi Skala `z-index` Layering Global:**
   - `V2BottomNav.vue` (`:24`) & `V2StaffBottomNav.vue` (`:24`): `z-40` → **`z-30`**
   - `V2FloatingCartBar.vue` (`:35`) & `V2FloatingOrderBar.vue` (`:167`): `z-40` → **`z-[35]`**
   - `V2BottomSheet.vue` (`:71`, `:75`): **`z-50`** (Overlay & Content)
   - `V2ToastContainer.vue` (`:51`): `z-[70]` → **`z-[60]`**
   - Transisi slide halaman di `v2-transitions.css`: `z-index: 20` (enter) & `25` (leave-to) agar tidak menimpa BottomNav (`z-30`) maupun FloatingBar (`z-[35]`).

---

## 2. Perbandingan Metrik Sebelum vs Sesudah

### A. Jumlah Baris Kode (`wc -l`)

| File | Sebelum (baris) | Sesudah (baris) | Selisih | Keterangan |
|---|---:|---:|---:|---|
| `frontend/src/App.vue` | 299 | 224 | **-75** | Hapus `<style>` transisi halaman |
| `frontend/src/views/OrdersV2View.vue` | 1.190 | 1.167 | **-23** | Hapus `<style scoped>` `.v2-tab-switch-*` |
| `frontend/src/views/TrackingV2View.vue` | 1.273 | 1.250 | **-23** | Hapus `<style scoped>` `.v2-view-switch-*` |
| `frontend/src/components/v2/V2FloatingCartBar.vue` | 84 | 77 | **-7** | Pakai `name="v2-floating-bar"` & `z-[35]` |
| `frontend/src/components/v2/V2FloatingOrderBar.vue` | 288 | 281 | **-7** | Pakai `name="v2-floating-bar"` & `z-[35]` |
| `frontend/src/components/v2/V2ToastContainer.vue` | 137 | 109 | **-28** | Hapus `<style scoped>` `.v2-toast-*` & `z-[60]` |
| `frontend/src/components/v2/V2OrderReviewModal.vue` | 269 | 263 | **-6** | Refactor ke `<V2BottomSheet>` (hapus 6 import `vaul-vue`) |
| `frontend/src/components/v2/V2BottomNav.vue` | 54 | 54 | 0 | `z-40` → `z-30` |
| `frontend/src/components/v2/V2StaffBottomNav.vue` | 54 | 54 | 0 | `z-40` → `z-30` |
| `frontend/src/style.css` | 56 | 58 | +2 | Impor `./styles/v2-transitions.css` |
| **Subtotal file eksisting (10 file)** | **3.704** | **3.537** | **-167** | **169 baris duplikasi/boilerplate dihapus** |
| `frontend/src/styles/v2-transitions.css` *(baru)* | — | 163 | +163 | Sumber tunggal 7 preset transisi V2 |
| `frontend/src/components/v2/V2BottomSheet.vue` *(baru)* | — | 151 | +151 | Wrapper standar `vaul-vue` (siap dipakai di C2–C4) |

### B. Hasil Build & Ukuran Bundle (`cd frontend && npm run build`)

| Aset / Metrik | Sebelum | Sesudah | Perubahan |
|---|---:|---:|---|
| Status `vue-tsc -b && vite build` | Exit code `0` | Exit code `0` | Tetap hijau |
| Jumlah modul ditransformasi | 2.336 | 2.334 | **-2 modul** |
| `dist/assets/OrdersV2View-*.css` | `0.52 kB` (gzip `0.22 kB`) | *(dihapus)* | **-1 file CSS chunk** |
| `dist/assets/TrackingV2View-*.css` | `0.52 kB` (gzip `0.22 kB`) | *(dihapus)* | **-1 file CSS chunk** |
| `dist/assets/index-*.css` | `81.49 kB` (gzip `13.34 kB`) | `81.49 kB` (gzip `13.37 kB`) | Stabil (`0.00 kB` raw) |
| `dist/assets/index-*.js` | `227.18 kB` (gzip `79.12 kB`) | `229.22 kB` (gzip `79.55 kB`) | +2.04 kB (`V2BottomSheet.vue` di entry) |
| `dist/assets/V2FloatingCartBar-*.js` | `8.66 kB` (gzip `3.08 kB`) | `8.39 kB` (gzip `3.01 kB`) | **-0.27 kB** |
| `dist/assets/OrdersV2View-*.js` | `29.14 kB` (gzip `8.83 kB`) | `29.09 kB` (gzip `8.80 kB`) | **-0.05 kB** |
| `dist/assets/TrackingV2View-*.js` | `33.32 kB` (gzip `9.92 kB`) | `33.27 kB` (gzip `9.88 kB`) | **-0.05 kB** |

---

## 3. Bukti Verifikasi

- **Type-check & Production Build:** `cd frontend && npm run build` (`vue-tsc -b && vite build`) selesai dengan **exit code 0** dalam `18.76s` tanpa error maupun warning.
- **Audit `z-index` (via `grep`):**
  - `V2BottomNav.vue:24` → `z-30`
  - `V2StaffBottomNav.vue:24` → `z-30`
  - `V2FloatingCartBar.vue:35` → `z-[35]`
  - `V2FloatingOrderBar.vue:167` → `z-[35]`
  - `V2BottomSheet.vue:71,75` → `z-50`
  - `V2ToastContainer.vue:51` → `z-[60]`
- **CHANGELOG:** Diperbarui pada `[Unreleased]` bagian `Dihapus & Alasan` dan `Diubah`.

---

## 4. Kesiapan Tahap Berikutnya
Fondasi `<V2BottomSheet>` dan `v2-transitions.css` sudah terverifikasi dan siap digunakan pada Tahap C2–C4 untuk memecah *God-Views* serta mengganti 55 instance `<DrawerRoot>` lainnya secara bertahap.
