# Laporan Tahap Q2 — Komponen `NumericField` & `TimePickerField` 24-Jam WIB

- **Peran:** `role-frontend`
- **Tanggal:** 2026-11-27

## Ringkasan Perubahan
1. **Komponen Baru — [NumericField.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/NumericField.vue):**
   - Input angka mobile-first (`type="text" inputmode="numeric"` / `decimal`) tanpa panah spinner native browser.
   - Memformat pemisah ribuan titik otomatis (`5.000`, `50.000`, `1.000`) saat diketik, mendukung prefix `Rp` dan suffix satuan (`m`, `km`, `mnt`).
2. **Komponen Baru — [TimePickerField.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/TimePickerField.vue):**
   - Pemilih jam 24-jam WIB berbasis nested `BottomSheet` (nol AM/PM), dilengkapi pratinjau besar `HH:mm WIB`, 8 preset cepat 1-tap (`07:00`–`22:00`), dan 2 kolom scroll-snap (`Jam 00–23` | `Menit 00–55`).
3. **Migrasi Seluruh Formulir Admin & Kurir:**
   - [ShippingMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/ShippingMethodFormSheet.vue): mengganti seluruh 12 `type="number"` menjadi `NumericField` dan 4 `type="time"` menjadi `TimePickerField`.
   - [PaymentMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/PaymentMethodFormSheet.vue): mengganti input *Minimal Order* & *Maksimal Order* ke `NumericField` (`prefix="Rp"`, titik ribuan otomatis).
   - [AccountWeeklyScheduleSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountWeeklyScheduleSheet.vue): mengganti *Jam Buka* & *Jam Tutup* jadwal 7 hari ke `TimePickerField`.
   - [DatePickerField.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/DatePickerField.vue): mengganti input jam opsional (`withTime`) ke `TimePickerField`.

## Bukti Verifikasi
- `grep` audit di `DatePickerField.vue`, `Admin*.vue`, `Courier*.vue`, & `components/admin/`: **`0_NATIVE_INPUTS_CLEAN`** untuk `type="number"`, `type="time"`, `type="date"`, dan `type="datetime-local"`.
- `npm run verify:fe` (`vue-tsc --noEmit`, `vitest run` **18/18**, `vue-tsc -b && vite build`) → **PASS**.
- `CHANGELOG.md` diperbarui.
