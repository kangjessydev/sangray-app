# Brief Handoff: Akordion Metode Pengiriman & Tarif Jam Sibuk (*Peak Hour*) GoSend

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-20
- **Status:** `open`
- **Prioritas:** Tinggi (disetujui user sebelum masuk fase Promo & Diskon)

## Ruang Lingkup Perubahan

### 1. `frontend/src/utils/v2OperationalStorage.ts`
- Perluas `DeliveryOperationsSettings` dan `DEFAULT_DELIVERY_OPERATIONS` dengan pengaturan tarif jam sibuk GoSend:
  - `gosendPeakEnabled`: `boolean` (default `false`)
  - `gosendPeakStartTime`: `string` (default `'16:00'`)
  - `gosendPeakEndTime`: `string` (default `'19:00'`)
  - `gosendPeakFee`: `number` (default `18000`)
- Tambahkan helper `getActiveGoSendFee(settings: DeliveryOperationsSettings, now?: Date): { fee: number; isPeak: boolean }` yang memeriksa `gosendPeakEnabled && isTimeWithinOperationalWindow(gosendPeakStartTime, gosendPeakEndTime, now)` untuk mengembalikan tarif jam sibuk atau tarif normal.

### 2. `frontend/src/views/AdminAccountV2View.vue`
- Pada **BottomSheet Metode Pengiriman** (`isDeliveryMethodsSheetOpen`):
  - Ubah 3 kartu metode (`Kurir Kafe`, `GoSend / Instant`, `Pickup / Ambil Sendiri`) menjadi **akordion lipat/buka** (`expandedDeliveryMethod: 'courier' | 'gosend' | 'pickup' | null`, default `null` / tertutup ringkas saat BottomSheet dibuka).
  - Header kartu menampilkan ikon, nama metode, ringkasan status & tarif/jam (mis. `Aktif • 09:00–19:00 • Rp 5.000`), switch ON/OFF (`@click.stop`), dan `<ChevronDown />` berputar.
  - Mengetuk header kartu membuka/menutup isi pengaturannya secara smooth (`grid-rows-[0fr]` ↔ `grid-rows-[1fr]`, `duration-200`).
  - Di dalam akordion **GoSend / Instant**, tambahkan toggle **Tarif Jam Sibuk (*Peak Hour*)** beserta input jam (`gosendPeakStartTime` – `gosendPeakEndTime`) dan **Tarif Jam Sibuk (`Rp`)** (format ribuan tanpa spinner).

### 3. `frontend/src/views/CheckoutV2View.vue`
- Gunakan `getActiveGoSendFee(deliveryOps)` untuk menghitung ongkir GoSend (`deliveryFee`) dan menampilkan keterangan halus (mis. badge/teks kecil `Tarif jam sibuk`) bila jam transaksi sedang masuk rentang *Peak Hour* GoSend.

## Batasan
- Hanya ubah `v2OperationalStorage.ts`, `AdminAccountV2View.vue`, dan `CheckoutV2View.vue`.
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
