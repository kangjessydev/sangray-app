# Brief Handoff: Fase 1 — Pusatkan Storage Pengaturan Toko, Pengiriman, Pembayaran, & Notifikasi (`v2OperationalStorage.ts`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-20
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 1 dari 3 fase sentralisasi Pengaturan ke Halaman Akun V2)

## Tujuan Fase 1
Membuat satu modul penyimpanan terpusat `frontend/src/utils/v2OperationalStorage.ts` agar key `localStorage` yang sebelumnya tersebar (`sangray_store_is_open`, `sangray_store_weekly_schedule`, `sangray_store_closed_note`, `sangray_courier_online`, `sangray_courier_max_distance_km`, `sangray_courier_active_slots`, `sangray_courier_sound_enabled`, dll.) serta pengaturan baru (**Profil Outlet**, **Metode Pengiriman**, **Metode Pembayaran & QRIS**, **Notifikasi**) memiliki tipe TypeScript dan helper baca/tulis yang konsisten.

## Ruang Lingkup Perubahan (`frontend/src/utils/v2OperationalStorage.ts`, Baru)
Buat `frontend/src/utils/v2OperationalStorage.ts` dengan interface & helper load/save yang mempertahankan kompatibilitas key `localStorage` lama:
1. **Operasional Toko (`StoreOperationsSettings`):**
   - `isOpen`: boolean (baca/tulis ke `sangray_store_is_open`, default `true`)
   - `closedNote`: string (baca/tulis ke `sangray_store_closed_note`)
   - `weeklySchedule`: array 7 hari (`day`, `label`, `isOpen`, `openTime`, `closeTime` — baca/tulis ke `sangray_store_weekly_schedule`)
2. **Metode Pengiriman & Kurir (`DeliveryOperationsSettings`):**
   - `isCafeCourierOnline`: boolean (`sangray_courier_online`, default `true`)
   - `courierMaxDistanceKm`: number (`sangray_courier_max_distance_km`, clamp `1..20`, default `3`)
   - `courierActiveSlots`: string[] (`sangray_courier_active_slots`)
   - `isGoSendEnabled`: boolean (default `true`)
   - `isPickupEnabled`: boolean (default `true`)
   *(Simpan pengaturan tambahan di `sangray_v2_delivery_settings` sambil tetap menyinkronkan key `sangray_courier_*` lama agar kompatibel dengan `CheckoutV2View.vue` & `CourierV2View.vue`).*
3. **Profil Bisnis / Outlet (`BusinessProfileSettings`):**
   - `storeName` (default `'Sangray Coffee'`), `outletAddress`, `cashierWhatsapp` (`'6281234567890'`), `tagline` (simpan di `sangray_v2_business_profile`).
4. **Metode Pembayaran (`PaymentChannelSettings`):**
   - `qrisEnabled` (default `true`), `qrisImageUrl` (`string | null`), `bankTransferEnabled` (default `true`), `bankName` (`'Bank BCA'`), `bankAccountNumber` (`'7750-1234-56'`), `bankAccountHolder` (`'Sangray Cafe Indonesia'`), `codEnabled` (default `true`) (simpan di `sangray_v2_payment_settings`).
5. **Notifikasi Perangkat (`NotificationSettings`):**
   - `adminSoundEnabled` (default `true`), `courierSoundEnabled` (`sangray_courier_sound_enabled`, default `true`), `pushEnabled` (default `false`), serta helper kecil `playNotificationBeep()` (Web Audio API beep lembut tanpa butuh file audio eksternal).

## Batasan
- Pada Fase 1 ini **hanya buat `frontend/src/utils/v2OperationalStorage.ts`**.
- Jangan sentuh `AdminAccountV2View.vue` (Fase 2), `AdminOrdersV2View.vue`, `CourierV2View.vue` (Fase 3), maupun `src/`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
