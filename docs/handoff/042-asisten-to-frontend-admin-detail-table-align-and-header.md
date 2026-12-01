# Brief Handoff: Sejajarkan Kolom Opsi Seperti Tabel & Pindahkan Nomor Order + Tanggal ke Pembungkus Baru di Bawah Topbar

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (permintaan langsung user dari screenshot)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminOrderDetailV2View.vue`)

### 1. Sejajarkan Opsi/Addon di Kotak `#F7FAF8` Seperti Jarak Tabel
- Ganti `flex items-baseline justify-between` (yang membuat label di ujung kiri dan nilai di ujung kanan) menjadi **`grid grid-cols-[90px_1fr] gap-x-3 gap-y-1.5 items-baseline text-xs`** (jarak rapi seperti tabel, tanpa gaya garis tabel):
  - Kolom 1 (`90px`): label opsi (`text-gray-500`) — dapat diberi titik dua atau bersih tanpa titik dua, rata kiri.
  - Kolom 2 (`1fr`): nilai opsi (`font-bold text-[#0F3822] text-left`) — sehingga seluruh nilai (`Es`, `Normal`, `Dipisah`, dll.) **sejajar lurus secara vertikal** dan dekat dengan labelnya, tidak terlempar ke ujung kanan.

### 2. Rapikan Topbar & Buat Pembungkus Nomor Pesanan + Tanggal di Bawah Topbar
- **Topbar (`<header>`):**
  - **Hapus** badge status `Pesanan Masuk` dari topbar.
  - **Pindahkan** nomor pesanan (`#SG-...`) dan tanggal keluar dari topbar, sehingga topbar menjadi bersih: tombol Kembali di kiri, judul **`Detail Pesanan`** (sejajar rapi, tidak terpotong), serta tombol Print dan Refresh di kanan.
- **Pembungkus Baru di Bawah Topbar (Tepat di Atas Kartu Profil Pemesan):**
  - Tambahkan kartu/pembungkus putih ringkas (`rounded-2xl bg-white border border-gray-200/80 px-4 py-3 shadow-2xs`) tepat di atas Kartu 1 (Profil Pemesan) yang **hanya** berisi:
    - **Nomor Pesanan** (mis. `#SG-20261113-1004`): tampil utuh tanpa terpotong, ukuran mirip judul `KITCHEN CHECKLIST` (`text-xs` / `text-[13px]`), **tidak kapital (`normal-case`)**, ketebalan **`font-bold text-gray-900 tabular-nums`**.
    - **Tanggal** di bawahnya (mis. `18 Nov 2026, 11:55 WIB` atau format tanggal yang sudah ada): ukuran lebih kecil (`text-[11px]`) dan ketebalan lebih tipis (`font-normal text-gray-500 mt-0.5`).

## Batasan
- Hanya ubah `frontend/src/views/AdminOrderDetailV2View.vue`.
- Jangan sentuh `src/` (backend) maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
