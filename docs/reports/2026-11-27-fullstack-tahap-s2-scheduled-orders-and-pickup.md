# Laporan Tahap S2 — Kontrol Admin "Pesanan Terjadwal" & Penyempurnaan Ambil Sendiri

- **Peran:** `role-backend` & `role-frontend`
- **Tanggal:** 2026-11-27
- **Referensi:** [2026-11-27-inspektur-deep-audit-admin-customer-gaps.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-27-inspektur-deep-audit-admin-customer-gaps.md) (`[A3]`, `[B3]`, `[B5]`, `[C3]`)

## Ringkasan Perubahan
1. **`[A3]` Kontrol Admin Pesanan Terjadwal & Sinkronisasi `shipping_methods`:**
   - [operations.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.dto.ts#L166-L176): menambahkan `allowScheduledOrders` (default `true`), `scheduledMaxDaysAhead` (`0–7`, default `1` = Hari Ini & Besok), dan `slotIntervalMinutes` (`30 | 60`, default `60`) pada `storeOperationsSettingsSchema`.
   - [operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts#L527-L760): `getDeliverySlots()` kini membaca metode aktif langsung dari tabel `shipping_methods`, mematuhi batas hari ke depan (`0..7`), interval slot (`30`/`60` mnt), serta mengembalikan `allowScheduled: boolean`.
   - [AccountWeeklyScheduleSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountWeeklyScheduleSheet.vue) & [AdminAccountView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountView.vue): menambahkan panel *Izinkan Pesanan Terjadwal* (switch On/Off, pilihan *Hari Ini saja / s/d Besok / s/d Lusa / 3 Hari / 7 Hari*, dan *Per 30 Menit / Per 60 Menit*).
   - [CheckoutScheduleSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/checkout/CheckoutScheduleSheet.vue): menghormati `allowScheduled` (tombol *Jadwalkan Waktu* otomatis nonaktif dengan info jelas bila kafe menonaktifkannya).
2. **`[B3]` Penyempurnaan Form "Ambil Sendiri":**
   - [ShippingMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/ShippingMethodFormSheet.vue): menyembunyikan seluruh blok *Mode Ongkos Kirim* saat memilih *Ambil Sendiri* (otomatis `Gratis`), dan menambahkan penjelas 1 baris pada *Estimasi Penyiapan Pesanan*.
3. **`[B5]` & `[C3]` Estimasi Pickup & Alamat Cabang Dinamis di Checkout:**
   - [useCheckoutDeliveryAndSlots.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCheckoutDeliveryAndSlots.ts), [CheckoutFulfillmentSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/checkout/CheckoutFulfillmentSection.vue), & [CheckoutView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue): membaca `prepMinutes` dari metode `pickup` aktif di `shipping_methods` serta nama cabang & alamat dari `businessProfile`.

## Bukti Verifikasi
- Backend: `npm run lint && npm run build` → **PASS** (0 error).
- Frontend: `npm run verify:fe` (`vue-tsc --noEmit`, `vitest run` **18/18**, `vue-tsc -b && vite build`) → **PASS**.
