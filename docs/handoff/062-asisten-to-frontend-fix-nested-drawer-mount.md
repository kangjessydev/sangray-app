# Brief Handoff: Perbaiki Layar Blank — Pindahkan `DrawerRootNested` ke Dalam `DrawerRoot` (`AdminProductFormV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** KRITIS (memperbaiki layar blank putih pada `/v2/admin/products/:id/edit` dan `/v2/admin/products/new`)

## Akar Masalah
Pada `frontend/src/views/AdminProductFormV2View.vue`:
- `<DrawerRootNested v-model:open="isOptionBadgeSheetOpen">` (baris 2714–2828) diletakkan **di luar** `<DrawerRoot v-model:open="isGroupSheetOpen">` (yang tutup di baris 2325).
- Di `vaul-vue`, `DrawerRootNested` wajib menjadi child di dalam `<DrawerRoot>` (di dalam `<DrawerContent>`) karena memanggil `inject` context parent drawer; jika berada di luar, komponen crash saat mount dan menyebabkan halaman blank putih.

## Ruang Lingkup Perubahan (`frontend/src/views/AdminProductFormV2View.vue`)
- Pindahkan seluruh blok `<DrawerRootNested v-model:open="isOptionBadgeSheetOpen"> ... </DrawerRootNested>` ke **dalam** `<DrawerContent>` milik `<DrawerRoot v-model:open="isGroupSheetOpen">` (tepat sebelum `</DrawerContent>`).
- Pastikan tidak ada error runtime saat halaman `/v2/admin/products/new` dan `/v2/admin/products/:id/edit` dibuka.

## Batasan
- Hanya ubah `frontend/src/views/AdminProductFormV2View.vue`.
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
