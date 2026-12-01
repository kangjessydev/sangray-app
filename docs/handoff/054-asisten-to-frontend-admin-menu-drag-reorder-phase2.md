# Brief Handoff: Fase 2 — Mode "Atur Urutan" Drag-and-Drop Menu Admin V2 (`vue-draggable-plus`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (lanjutan dari Fase 1 `053-asisten-to-frontend-admin-form-ux-redesign-phase1.md`)

## Ruang Lingkup Perubahan (Fase 2)

### 1. Instalasi Dependensi (`frontend/package.json`)
- Pasang **`vue-draggable-plus`** (versi terverifikasi registry: `0.6.1`) di `frontend`:
  `npm --prefix frontend install vue-draggable-plus`

### 2. Mode "Atur Urutan" di `frontend/src/views/AdminMenuV2View.vue`
- Tambahkan tombol **`Atur Urutan`** (ikon `<ArrowUpDown />` / `<GripVertical />`) di area header atau bar kontrol `AdminMenuV2View.vue`.
- **Saat Mode Atur Urutan aktif (`isReorderMode === true`):**
  - Tampilkan seluruh daftar menu urut `sortOrder` (abaikan sementara filter kategori/status & search agar pengurutan posisi global konsisten), lengkap dengan banner informasi ringkas: *"Di HP tahan sebentar lalu geser kartu; di laptop langsung klik & seret"* serta tombol **`Batal`** dan **`Simpan Urutan`** (`bg-[#0F3822] text-white rounded-full`).
  - Bungkus daftar kartu dengan `<VueDraggable>` dari `vue-draggable-plus` dengan konfigurasi responsif HP & Desktop:
    - `:animation="180"`
    - `:delay="200"`
    - `:delay-on-touch-only="true"` *(tahan 200ms di layar sentuh agar tidak bentrok dengan scroll, instan saat pakai mouse di laptop)*
    - `:touch-start-threshold="5"`
    - `chosen-class` / `ghost-class` yang halus agar terasa responsif saat diangkat/digeser.
  - Pada tampilan kartu saat `isReorderMode`:
    - Tampilkan **ikon grip (`<GripVertical />`)** + nomor urut (`#1`, `#2`, ... `tabular-nums`) di sisi kiri kartu.
    - Tambahkan tombol akses cepat `↑` / `↓` (`ArrowUp` / `ArrowDown`) kecil di kanan untuk presisi/aksesibilitas.
    - Sembunyikan sementara toggle stok, tombol Edit, dan tombol Hapus agar tidak terpencet saat menggeser.
  - Saat klik **`Simpan Urutan`**:
    - Tetapkan ulang `sortOrder = idx + 1` pada seluruh produk, simpan ke `v2CatalogStorage.ts` via `saveV2Products()`, tampilkan toast `"Urutan menu berhasil disimpan"`, dan tutup `isReorderMode`.

### 3. Pastikan `MenuV2View.vue` & `AdminMenuV2View.vue` Mengurutkan Berdasarkan `sortOrder`
- Pastikan `AdminMenuV2View.vue` mengurutkan produk berdasarkan `sortOrder` ascending (sama seperti `MenuV2View.vue`), sehingga urutan baru langsung sinkron antara Admin dan User V2!

## Batasan
- Jangan sentuh `src/` (backend) maupun `AdminProductFormV2View.vue`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
