# Brief Handoff: Bug-Fix Fase 2 (Maks 2 Item: #3 Presisi `reviewCountNumber` & #5 Reset Nested Drawer + Akordion Opsi)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 2 — hanya kerjakan 2 item di bawah ini)

## Ruang Lingkup Perubahan

### Item 1 (Bug #3): Presisi `reviewCountNumber` Saat Edit–Simpan
- **`frontend/src/utils/v2CatalogStorage.ts`:**
  - Tambahkan field opsional `reviewCountNumber?: number | null` pada `V2CatalogProduct` (pertahankan `reviewCount?: string | null` untuk label tampilan).
- **`frontend/src/views/AdminProductFormV2View.vue`:**
  - Saat load di mode Edit (`onMounted`): prioritaskan `existing.reviewCountNumber` bila ada (format ke ribuan), dan fallback ke `parseReviewCountLabelToDigits(existing.reviewCount)` untuk data lama.
  - Saat `handleSubmit`: simpan `reviewCountNumber: parsedReviewCountDigits` (atau `null` bila kosong/0) bersama `reviewCount: formattedReviewCountLabel.value`.

### Item 2 (Bug #5 + UX Akordion Opsi): Reset State Nested Drawer & Akordion Kartu Opsi di BottomSheet Grup Addon
- **`frontend/src/views/AdminProductFormV2View.vue`:**
  - **Reset Nested Drawer (`Bug #5`):**
    - Tambahkan `watch(isGroupSheetOpen, (open) => { if (!open) { isOptionBadgeSheetOpen.value = false; editingOptionBadgeIndex.value = null; } })`.
    - Tambahkan `watch(isOptionBadgeSheetOpen, (open) => { if (!open) editingOptionBadgeIndex.value = null; })`.
  - **Akordion Kartu Opsi di Dalam BottomSheet Grup Addon:**
    - Tambahkan state `expandedOptionId` (atau `expandedOptionIds: Record<string, boolean>`) di dalam editor grup addon.
    - Secara default saat membuka edit grup addon yang sudah punya banyak opsi, seluruh kartu opsi tampil **ringkas/tertutup** (menampilkan 1 baris header yang bisa diketuk: Nama Opsi + Harga `Gratis`/`+Rp X` + Badge Opsi bila ada + status Habis bila nonaktif + ikon `<ChevronDown />` berputar).
    - Mengetuk header kartu opsi membuka/menutup (*toggle*) form detail opsi tersebut (`Nama`, `Harga`, `Deskripsi`, `Badge Opsi`, `Ikon`, `Tersedia`, `Hapus Opsi`).
    - Saat klik **`+ Tambah Opsi`**, opsi baru otomatis terbuka (`expandedOptionId = newOption.id`) agar admin bisa langsung mengisinya.

## Batasan
- **HANYA kerjakan 2 item di atas** pada `v2CatalogStorage.ts` dan `AdminProductFormV2View.vue`.
- Jangan sentuh `ProductDetailV2View.vue`, `MenuV2View.vue`, bug #4/#6/#7/#8/#9/#10, maupun `src/`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
