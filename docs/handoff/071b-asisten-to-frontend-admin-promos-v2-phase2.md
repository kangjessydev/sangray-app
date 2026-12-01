# Brief Handoff: Fase 2 — Halaman Kelola Promo Admin V2 (`AdminPromosV2View.vue`) & Tautan di Akun/Beranda Admin

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-20
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 2 dari 4 fase pembangunan Sistem Promo & Diskon V2)

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/AdminPromosV2View.vue` (Baru)
Buat halaman kelola promo V2 bergaya Sangray V2 (`#F3F7F4`, kartu `rounded-3xl`, inner `#F7FAF8`, `max-w-md mx-auto`, `tabular-nums`, ikon Lucide tanpa emoji, tanpa `<select>` & `<input type="number">`, BottomSheet `vaul-vue`) yang terhubung ke `v2PromoStorage.ts`:
- **Sticky Header:** tombol Kembali (`router.back()` / fallback `/v2/admin/account`), judul `Promo & Diskon`, dan tombol **`+ Tambah`** (`bg-[#0F3822] text-white rounded-full`).
- **Filter Chip (`Wrapping Chip Flow`) & Search:** `Semua`, `Voucher`, `Metode Bayar`, `Ongkir`, `Exit-Intent`, plus search bar.
- **Daftar Kartu Promo (`rounded-3xl`):**
  - Kode promo (`font-mono font-black`), judul, deskripsi, badge jenis promo, badge `Boleh Digabung` vs `Eksklusif`, rincian nilai potongan & min. belanja, switch cepat Aktif/Nonaktif (`toggleV2PromoActive`), tombol **Edit**, dan tombol **Hapus** (BottomSheet konfirmasi `vaul-vue`).
- **BottomSheet Tambah / Edit Promo (`vaul-vue`):**
  - **Jenis Promo** (Wrapping Chip / Segmented: `Voucher`, `Metode Bayar`, `Ongkir`, `Exit-Intent`).
  - Kode Promo, Judul, Deskripsi.
  - **Tipe Potongan** (`Segmented Control`: `Nominal Rp` | `Persen %`), Nilai Potongan (format ribuan bila `fixed`), Maks Potongan (bila `percentage`), Min. Belanja (format ribuan), **Aturan Gabung** (`Segmented Control`: `Boleh Digabung` | `Eksklusif`).
  - Field kondisional: target metode bayar (`QRIS`, `Transfer Bank`, `COD` via chip), target pengiriman (`Semua Antar`, `Kurir Kafe`, `GoSend` via chip), atau durasi countdown `Exit-Intent` (`3 mnt`, `5 mnt`, `10 mnt` via chip).
  - **Simulasi *Worth It vs Nombok* (Live):** input `Estimasi Margin (%)` (default `45`) dan `Contoh Belanja (Rp)` (default `50.000`, format ribuan) yang memanggil `simulatePromoMargin(...)` secara langsung dan menampilkan kartu status: **`Aman`** (hijau), **`Margin Tipis`** (amber), atau **`Berisiko Nombok`** (rose) beserta daftar promo lain yang ikut tergabung jika stackable.

### 2. `frontend/src/router/index.ts` & `frontend/src/App.vue`
- Daftarkan route `/v2/admin/promos` (`name: 'admin-promos-v2'`) menuju `AdminPromosV2View.vue`, dan sembunyikan bottom nav di halaman ini (`isV2SubPage` / atau sesuai sub-halaman admin seperti detail produk).

### 3. `frontend/src/views/AdminAccountV2View.vue` & `frontend/src/views/AdminV2View.vue`
- Di `AdminAccountV2View.vue` (khusus peran `ADMIN`, di Kartu Informasi Bisnis & Pembayaran): tambahkan 1 baris menu **`Promo & Diskon`** (menampilkan jumlah promo aktif, menuju `/v2/admin/promos`).
- Di `AdminV2View.vue`: arahkan item `Promo & Voucher` ke `/v2/admin/promos` (menggantikan modal V1 bila masih mengarah ke modal V1).

## Batasan
- Jangan sentuh `CheckoutV2View.vue` (Fase 3 & 4) maupun `src/` (backend).

## Verifikasi
- Pastikan tidak ada `<select` maupun `type="number"` di `AdminPromosV2View.vue`.
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
