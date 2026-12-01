# Brief Handoff: Fase 3 — Bersihkan Header Orderan & Kurir + Sinkronisasi `PaymentV2View` (`v2OperationalStorage.ts`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-20
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 3 / Terakhir dari sentralisasi Pengaturan ke Halaman Akun V2)

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/AdminOrdersV2View.vue`
- Muat status Buka/Tutup & Jadwal dari `loadStoreOperations()` (`@/utils/v2OperationalStorage`) dan segarkan saat `focus` / `storage` event.
- **Bersihkan Header:** hapus switch toggle `Buka/Tutup Toko` dan BottomSheet `Jam Buka & Info Kafe` (`isStoreSheetOpen`, editor `draftSchedule`) dari `AdminOrdersV2View.vue`.
- Ganti di kanan header dengan **pill indikator status pasif ringkas** (`Toko Buka` hijau atau `Toko Tutup` rose — klik opsional mengarah ke `/v2/admin/account` bila ingin mengubah pengaturan).

### 2. `frontend/src/views/CourierV2View.vue`
- Muat status Kurir Online/Offline, Batas Jarak, Slot Antar, dan preferensi Suara dari `loadDeliveryOperations()` & `loadNotificationSettings()` (`@/utils/v2OperationalStorage`), serta segarkan saat `focus` / `storage` event.
- **Bersihkan Header:** hapus switch `Online/Offline`, BottomSheet `Slot Pengantaran & Jarak` (`isSettingsSheetOpen`), serta blok `v-if="false"` notifikasi & `isNotifSheetOpen` dari `CourierV2View.vue` (karena seluruh pengaturannya sudah pindah ke Halaman Akun).
- Tampilkan di header sebagai **pill indikator status pasif ringkas** (`Online` / `Offline` + info `Maks X km`), dengan notice/tautan ringkas ke `/v2/admin/account` apabila status kurir sedang Offline.

### 3. `frontend/src/views/PaymentV2View.vue`
- Baca konfigurasi pembayaran dari `loadPaymentSettings()` (`@/utils/v2OperationalStorage`):
  - Pada mode **Transfer Bank**: tampilkan `bankName`, `bankAccountNumber`, dan `bankAccountHolder` dari `paymentSettings` (bukan lagi hardcoded).
  - Pada mode **QRIS**: apabila `paymentSettings.qrisImageUrl` tersedia, tampilkan gambar QRIS tersebut (dan tombol `Unduh QRIS` mengunduh gambar tersebut); apabila kosong/`null`, pertahankan QRIS SVG default.
- Baca `cashierWhatsapp` dari `loadBusinessProfile()` untuk tautan WhatsApp bantuan kasir.

## Batasan
- Hanya ubah `AdminOrdersV2View.vue`, `CourierV2View.vue`, dan `PaymentV2View.vue`.
- Jangan sentuh `AdminAccountV2View.vue`, `v2OperationalStorage.ts`, maupun `src/`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
