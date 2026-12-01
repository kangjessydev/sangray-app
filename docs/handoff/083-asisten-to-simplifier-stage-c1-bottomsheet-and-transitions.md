---
id: 083-asisten-to-simplifier-stage-c1-bottomsheet-and-transitions
from: role-asisten
to: role-simplifier
status: open
date: 2026-11-21
---

# Handoff 083: Tahap C1 — Standarisasi `<V2BottomSheet>`, `v2-transitions.css`, & Skala `z-index`

## Konteks
Berdasarkan Audit Tahap A4 (`docs/reports/2026-11-21-inspektur-stage-a4-infra-v1-bundle.md`), terdapat 56 instance `<DrawerRoot>` (`vaul-vue`) berulang, definisi transisi CSS yang terpecah di banyak file, serta potensi tabrakan `z-40` antara BottomNav, FloatingBar, dan DrawerOverlay.
Pada Tahap C1 ini, kita bangun fondasi UI & transisi standar sebelum memecah *God-Views* di Tahap C2–C4 (*behavior-preserving refactor*).

## Ruang Lingkup Tahap C1

### 1. Buat `frontend/src/styles/v2-transitions.css` & Impor di `frontend/src/style.css`
- Satukan seluruh preset transisi standar V2 (hanya animasi `transform` & `opacity`, timing 140–240ms, `cubic-bezier(0.22, 1, 0.36, 1)`, penuh menghormati `@media (prefers-reduced-motion: reduce)`):
  - `page-fade`, `page-slide-left`, `page-slide-right`
  - `v2-tab-switch`, `v2-view-switch`
  - `v2-floating-bar` (slide-up + fade halus)
  - `v2-toast`
- Hapus `<style>` transisi duplikat dan pakai preset global ini di:
  - `frontend/src/App.vue`
  - `frontend/src/views/OrdersV2View.vue`
  - `frontend/src/views/TrackingV2View.vue`
  - `frontend/src/components/v2/V2FloatingCartBar.vue`
  - `frontend/src/components/v2/V2FloatingOrderBar.vue`
  - `frontend/src/components/v2/V2ToastContainer.vue`

### 2. Buat `frontend/src/components/v2/V2BottomSheet.vue`
- Wrapper standar tunggal berbasis `vaul-vue` (`DrawerRoot` / `DrawerRootNested`, `DrawerPortal`, `DrawerOverlay`, `DrawerContent`, `DrawerTitle`, `DrawerDescription`).
- Props fleksibel & bersih:
  - `open: boolean` (`v-model:open` via `emit('update:open', boolean)`)
  - `title?: string`, `description?: string` (tetap render `DrawerTitle`/`DrawerDescription` dengan `sr-only` fallback bila tidak memakai header bawaan agar A11y Radix/vaul-vue 100% valid)
  - `nested?: boolean` (memilih `DrawerRootNested` bila `true`)
  - `maxHeightClass?: string` (default `'max-h-[90vh]'`)
  - `contentClass?: string`
  - `hideHandle?: boolean`
  - `showCloseButton?: boolean`
- Slots: `#header`, `#default`, `#footer`.
- Z-index default: `z-50` untuk `DrawerOverlay` dan `DrawerContent` (di atas nav & floating bar).
- **Integrasi Pembuktian:** Refactor `frontend/src/components/v2/V2OrderReviewModal.vue` agar memakai `<V2BottomSheet>` (memastikan perilaku & visual 100% identik).

### 3. Rapikan Skala `z-index` Layering Global
Tetapkan hirarki konsisten agar tidak ada lagi tabrakan `z-40`:
- `V2BottomNav.vue` & `V2StaffBottomNav.vue`: `z-30`
- `V2FloatingCartBar.vue` & `V2FloatingOrderBar.vue`: `z-[35]`
- `V2BottomSheet.vue` (Overlay & Content): `z-50`
- `V2ToastContainer.vue`: `z-[60]`

## Verifikasi & Laporan Metrik (Wajib `/role-simplifier`)
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Laporkan perbandingan baris/ukuran **Sebelum vs Sesudah** pada file yang disederhanakan.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-simplifier-stage-c1-bottomsheet-and-transitions.md`.
