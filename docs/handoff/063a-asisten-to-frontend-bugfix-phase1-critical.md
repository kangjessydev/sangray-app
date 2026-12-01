# Brief Handoff: Bug-Fix Fase 1 (Maks 2 Bug Kritis: #1 Validasi Grup Wajib Habis & #2 Safe `BigInt`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** KRITIS (kerjakan HANYA 2 bug di bawah ini; bug lain dikerjakan di fase berikutnya)

## Ruang Lingkup (Hanya Bug #1 & Bug #2)

### Bug #1: Grup Wajib (`minSelections >= 1`) yang Semua Opsinya Habis Tetap Lolos Masuk Keranjang
- **File:** `frontend/src/views/ProductDetailV2View.vue` (baris ~262–279, `missingRequiredGroups`)
- **Perbaikan:**
  - Pada `missingRequiredGroups`, hapus kondisi `if (availCount < group.minSelections) return false;` yang justru meloloskan grup wajib saat opsinya habis.
  - Jika `group.minSelections >= 1` dan `availCount < group.minSelections` (atau pilihan valid kurang dari `minSelections`), grup tersebut **wajib dianggap belum terpenuhi (`return true`)**, sehingga `isSelectionValid` bernilai `false` dan tombol Tambah ke Keranjang terkunci aman dengan pesan jelas (mis. *"Opsi wajib sedang habis"* / *"Lengkapi pilihan wajib"*).

### Bug #2: Konversi `BigInt(...)` Rawan Crash (`RangeError` / `SyntaxError`)
- **File:** `frontend/src/views/ProductDetailV2View.vue` (baris ~359–373) & `frontend/src/views/MenuV2View.vue` (baris ~439–441)
- **Perbaikan:**
  - Buat helper kecil `toSafeBigInt(val: unknown): bigint => BigInt(Math.round(Number(val) || 0))` di masing-masing file (atau impor bersama).
  - Ganti seluruh pemanggilan `BigInt(...)` langsung pada harga (`prod.price`, `opt.price`, `variantAdjustmentNumber`, `unitPrice`, `basePrice`) dengan `toSafeBigInt(...)` agar tidak pernah melempar error pada angka float, string kosong, atau `undefined`.

## Batasan
- **HANYA perbaiki Bug #1 dan Bug #2** pada `ProductDetailV2View.vue` & `MenuV2View.vue`.
- Jangan sentuh bug #3–#10 maupun `src/`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
