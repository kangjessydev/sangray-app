---
id: 090-asisten-to-frontend-stage-d4-admin-bugfixes-account-orders-polish
from: role-asisten
to: role-frontend
status: open
date: 2026-11-21
---

# Handoff 090: Tahap D4 — Bugfix Admin Audit A3 + Polish Akun & Riwayat (Prioritas 3)

## Konteks
Tahap D4 adalah sub-fase penutup Tahap D yang menutup seluruh sisa temuan Audit A3 di sisi Admin/Staff serta menyelesaikan Prioritas 3 (Sinkronisasi Info Outlet di `AccountV2View.vue` & badge `Hemat Rp X` di `OrdersV2View.vue`).

## Ruang Lingkup Tahap D4

### 1. `frontend/src/views/AdminV2View.vue` & `frontend/src/views/StaffLoginV2View.vue`
- **`AdminV2View.vue`:**
  - Ganti pemanggilan API V1 (`/operations/status`, `/admin/orders`, `/admin/operations/toggle-emergency`) pada mode frontend-only dengan pembacaan & toggle langsung dari storage V2 (`loadStoreOperations`, `saveStoreOperations`, `getStoredUserOrders`, `loadV2Products`, `loadV2Promos`) agar token demo tidak memicu `401 -> auto-logout` dan metrik dashboard mencerminkan data aktual (gunakan `formatRupiah` aman dari `NaN`).
  - Seragamkan istilah: `'Ringkasan Orderan'` / `'Kelola Orderan'` → `'Ringkasan Pesanan'` / `'Kelola Pesanan'`, `'Perlu Diproses'` → `'Perlu Disiapkan'`, `'Order Selesai'` → `'Pesanan Selesai'`.
  - Ganti `transition-all` dengan transisi properti spesifik (`transition-colors` / `transition-transform`).
- **`StaffLoginV2View.vue`:**
  - Seragamkan `'Bar/Dapur'` → `'Dapur'`.

### 2. `frontend/src/utils/v2CatalogStorage.ts` & `frontend/src/views/AdminProductFormV2View.vue` (+ sub-komponen di `components/v2/admin/product-form/`)
- **`v2CatalogStorage.ts`:**
  - Perbaiki deduplikasi `slug` saat **edit** produk (`upsertV2Product`): cek tabrakan `slug` terhadap seluruh produk lain (`p.id !== editingId`), jangan hanya saat *create*!
  - Bungkus penulisan `localStorage.setItem` dengan `safeLocalStorageSetItem` dari `@/utils/v2OperationalStorage` sehingga tidak melempar uncaught `QuotaExceededError` (kembalikan status/error terkontrol).
- **`AdminProductFormV2View.vue` (+ `ProductAddonGroupSheet.vue` / `productFormHelpers.ts`):**
  - Blokir penyimpanan grup addon wajib (`minSelections >= 1`) bila `options.length === 0` (tampilkan pesan validasi jelas!).
  - Tampilkan toast error jujur jika penyimpanan katalog gagal karena `QuotaExceededError`.
  - Seragamkan `'BARISTA PICK'` → `'FAVORIT DAPUR'` (hindari kata `Barista`).

### 3. `frontend/src/views/AdminAccountV2View.vue` (+ sub-komponen di `components/v2/admin/account/`)
- **Validasi Jam & Layanan:**
  - Validasi `startTime < endTime` pada jadwal mingguan yang aktif, jam aktif Kurir Kafe, jam aktif Estimasi GoSend, dan jam sibuk (Peak Hour) — tampilkan toast/error jelas jika jam selesai <= jam mulai.
  - Cegah seluruh metode pembayaran dimatikan sekaligus atau simpan saluran aktif tanpa detail wajib (misal Transfer Bank aktif tanpa nomor rekening, atau QRIS aktif tanpa gambar QRIS).
  - Cegah seluruh metode pengiriman/pengambilan dimatikan sekaligus.
- **Proteksi Role & `QuotaExceededError`:**
  - Sembunyikan/nonaktifkan tab/kontrol *Pratinjau Peran* (`ADMIN` vs `COURIER`) ketika akun login asli adalah `COURIER` (hanya `ADMIN` yang boleh melakukan pratinjau peran!).
  - Tampilkan toast error jujur jika penyimpanan pengaturan / upload QRIS gagal karena `QuotaExceededError` (jangan toast sukses palsu).
  - Seragamkan `'GoSend / Instant'` → `'Estimasi GoSend'`, `'Pickup'` → `'Ambil Sendiri'`.

### 4. `frontend/src/views/AccountV2View.vue` & `frontend/src/views/OrdersV2View.vue` (Prioritas 3)
- **`AccountV2View.vue`:**
  - Baca profil usaha & operasional (Nomor WA CS, Alamat Outlet, Jam Operasional hari ini/mingguan) dari `loadBusinessProfile()` & `loadStoreOperations()` (`v2OperationalStorage.ts`), reaktif pada `focus`/`storage` (hapus WA `6281234567890` & jam `"16.00 – 22.00"` hardcode!).
  - Ganti banner `phaseNotice` + `setTimeout` manual dengan `useToastStore()` (zero leaked timer).
  - Seragamkan seluruh istilah: `'Aktivitas Saya'` → `'Pesanan & Promo'`, `'Pantau seduhan aktif'` → `'Pantau pesanan aktif'`, `'Racikan Kopi Default'` → `'Catatan Pesanan Default'`, `'Halo Barista'` / `'Tanya Barista / CS WhatsApp'` / `'Rekomendasi Barista'` → `'Hubungi CS Sangray'` / `'Rekomendasi Dapur'`.
- **`OrdersV2View.vue`:**
  - Pada kartu riwayat pesanan selesai (`completed`), hitung total penghematan diskon (`productDiscountTotal` + diskon promo bila ada > 0) dan tampilkan badge hijau ringkas **`Hemat Rp X`** di sebelah total harga (ala GoFood Gambar 3).

## Verifikasi Tahap D4
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Grep `Orderan|BARISTA PICK|Bar/Dapur|GoSend / Instant|Aktivitas Saya|Racikan Kopi|Halo Barista|Tanya Barista|seduhan` pada file-file yang disentuh → **0 kecocokan**.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-frontend-stage-d4-admin-account-orders-polish.md`.
