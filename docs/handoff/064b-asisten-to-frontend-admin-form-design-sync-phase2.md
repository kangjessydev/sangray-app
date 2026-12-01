# Brief Handoff: Design-Sync Fase 2 — Segmented Control & Radio Card pada BottomSheet (`AdminProductFormV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 2 / Terakhir dari penyelarasan gaya UI User V2 -> Form Admin V2)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminProductFormV2View.vue`)

### 1. Segmented Control (Persis `Suhu Sajian` User V2)
Gunakan pola container `rounded-full bg-[#E5ECE7] p-1 grid` dengan tombol aktif **`bg-white text-[#0F3822] font-bold shadow-2xs rounded-full`** dan tombol tidak aktif `text-gray-700 font-semibold rounded-full`:
- Pada **BottomSheet Grup Addon (`isGroupSheetOpen`)**:
  - **Tipe Tampilan** (`Tab` | `Radio` | `Checkbox`) → Segmented Control 3 segmen (`grid-cols-3`).
  - **Aturan Pilih** (`Wajib` | `Opsional`) → Segmented Control 2 segmen (`grid-cols-2`).
  - **Tampil untuk Varian** (`Semua Varian` | `Varian Tertentu`) → Segmented Control 2 segmen (`grid-cols-2`), dan ketika `Varian Tertentu` aktif, pilihan variannya memakai **Wrapping Chip Flow** (`bg-[#E5ECE7]` ↔ `bg-[#0F3822] text-white` + `<Check />`).

### 2. Radio Card (Persis `Urutkan Berdasarkan` User V2)
Gunakan pola **Radio Card** (`rounded-full` atau `rounded-2xl`, tidak terpilih: `bg-white border border-gray-200 text-gray-800`, terpilih: `bg-[#EAF2EC]/75 border border-[#0F3822] text-[#0F3822] font-bold`, dilengkapi indikator lingkaran radio di sebelah kanan — `border-gray-300` saat nonaktif, dan lingkaran hijau `#0F3822` dengan titik tengah putih saat aktif):
- Terapkan pada seluruh **BottomSheet pilihan**:
  - `isPrepTimeSheetOpen` (**Estimasi Waktu Saji**)
  - `isBadgeSheetOpen` (**Badge Sorotan**)
  - `isTagSheetOpen` (**Tag Singkat**)
  - `isOptionBadgeSheetOpen` (**Badge Opsi** di `DrawerRootNested`)
- Pada **Ikon Varian** & **Ikon Tab Opsi**, gunakan **Wrapping Chip Flow** (`bg-[#E5ECE7]` ↔ `bg-[#0F3822] text-white` + ikon Lucide).

## Batasan
- Hanya ubah `frontend/src/views/AdminProductFormV2View.vue`.
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
