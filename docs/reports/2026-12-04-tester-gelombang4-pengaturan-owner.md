# Laporan Audit `role-tester` (Read-Only) — Gelombang 4

- **Tanggal:** 2026-12-04
- **Peran:** `role-tester`
- **Mode:** Audit-Only (Read-Only, tanpa perubahan kode atau berkas tes)
- **Acuan Bisnis:** Tanpa Pre-Order, Tanpa Pengiriman Terjadwal, Full Cashless (QRIS & Transfer per ADR-017)
- **Cakupan:** 7 halaman Gelombang 4 (`/admin/promos`, `/admin/broadcasts`, `/admin/broadcasts/new`, `/admin/account`, `/admin/settings/schedule`, `/admin/settings/shipping`, `/admin/settings/payments`) + backend `operations`, `promotions`, `banners`, `notifications`, `pricing`, `payments`

---

## 1. Inventarisasi Tes Eksisting

### Frontend (`frontend/tests/` — 7 berkas menyentuh jalur G4)
- `adminPromosHardening.spec.ts` (289 baris): 2 behavioral + 11 static `readFileSync` (85% statis).
- `adminScheduleSettings.spec.ts` (145 baris): 2 unit + 2 static `readFileSync` (`AdminScheduleSettingsView.vue` tidak pernah di-mount).
- `checkoutDeliveryAndShippingAdmin.spec.ts` (83 baris): 5/5 (100%) static `readFileSync`.
- `adminBroadcastAndDatePicker.spec.ts` (507 baris): 4 suite mount `happy-dom` (baik) + 1 static `readFileSync`; `TimePickerField.vue` di-stub.
- `authFrontendHardening.spec.ts` (`:180-270`): mount `AdminAccountView.vue`, hanya menguji guard fetch RBAC.
- `promoPayloadAdr013.spec.ts` (83 baris) & `preorderFrontendAlignment.spec.ts` (`:131-146`): unit payload & seed banner tanpa mount sheet.
- **Zero Behavioral/Mount Coverage (10 komponen):** `AdminScheduleSettingsView.vue`, `TimePickerField.vue`, `AdminShippingSettingsView.vue`, `ShippingMethodFormSheet.vue`, `AdminPaymentSettingsView.vue`, `PaymentMethodFormSheet.vue`, `AdminPromosView.vue`, `AdminPromoFormSheet.vue`, `AdminBannerFormSheet.vue`, `AccountBusinessProfileSheet.vue`.

### Backend (`src/modules/`)
- `operations` (3 berkas), `promotions` (4 berkas), `banners` (3 berkas), `notifications` (2 berkas), `pricing` (6 berkas), `payments` (2 berkas).

---

## 2. Audit Kualitas Tes & Blind Spot P0/P1

### A. Tes Statis `readFileSync` (Non-Falsifiable terhadap Bug Runtime)
- `checkoutDeliveryAndShippingAdmin.spec.ts:1-83`: 100% regex source file, tidak pernah menjalankan `ShippingMethodFormSheet` atau `AdminShippingSettingsView`.
- `adminPromosHardening.spec.ts:141-289`: 11 dari 13 tes hanya `readFileSync` — termasuk `[RED-2B-05]` (`:163-173`) yang tetap hijau meski **P0 Lost Update `weeklySchedule`** ada di `AdminAccountView.vue:180-246`, serta `[RED-2B-04]` (`:152-161`) yang gagal menangkap silent auth fallback `401/403` di `operationalStorage.ts:1122-1133`, dan `[RED-2B-07]` (`:145-149`) yang melewatkan drift `endsAt === startsAt` (`useAdminBanners.ts:415`).
- `adminScheduleSettings.spec.ts` tidak mem-mount view dan `TimePickerField.vue` di-mock di `adminBroadcastAndDatePicker.spec.ts:55-63`.

### B. Tes Usang Bertentangan dengan Acuan Bisnis
- **COD / `pay_on_fulfillment` / `codEnabled: true`:** `shipping-payment-methods.spec.ts:113-128, 255-275`, `operations-service-batch2.spec.ts:486`, `payments-hardening-batch2.spec.ts:77, 156-165`, `promoPayloadAdr013.spec.ts:77-81`.
- **Pengiriman Terjadwal Default `true`:** `operations.spec.ts:100-115` (`days.length >= 2` wajib), `operations-service-batch2.spec.ts:233`.
- **Pre-Order:** `preorder-banners-hardening.spec.ts:3-120` (schema PO di modul banners), `preorderFrontendAlignment.spec.ts:131-146`.

### C. Blind Spot yang Meloloskan Temuan P0/P1
- **P0 Lost Update `weeklySchedule`:** Tidak ada tes `AdminAccountView` yang klik switch Status Toko lalu mengecek request ke `POST /admin/operations/toggle-emergency` (bukan `PUT /admin/operations/settings`), serta di BE `operations.spec.ts:61-98` tidak mengecek keutuhan `business_hours` & `weeklySchedule` setelah `toggle-emergency`.
- **P1 `maybeBroadcastPromo` (`validUntil`):** `notifications.spec.ts:242-270` hanya menguji promo tanpa `validUntil`.
- **P1 `ShippingMethodFormSheet` & `shipping-methods.dto.ts`:** Tidak ada uji `peakHour` nonaktif, `maxDistanceM <= 0`, maupun aturan jam operasional `startTime >= endTime`.
- **P1 `AdminBroadcastsView` & `AdminBroadcastFormView`:** Tidak ada uji error saat `window.focus` menghapus list, dialog konfirmasi sebelum kirim massal, validasi `imageUrl` FE, maupun dedup/idempotency backend.

---

## 3. Matriks Celah Uji (Red-First Adversarial Test Matrix — `G4-T01` s/d `G4-T11`)

| ID | Prio | Target File Tes | Skenario Input / Edge-Case | Independent Oracle (Literal) |
|---|---|---|---|---|
| **G4-T01** | **P0** | `frontend/tests/adminAccountOps.spec.ts` *(baru)* | Mount `AdminAccountView` dengan cache Jumat `09:00–22:00`; klik tutup toko + submit catatan; cek switch saat initial fetch pending. | Request harus ke `POST /admin/operations/toggle-emergency` (**0** `PUT /admin/operations/settings`); switch `disabled === true` saat initial load. |
| **G4-T02** | **P0** | `src/modules/operations/operations-service-batch2.spec.ts` | Set `business_hours` & `weeklySchedule` Jumat `08:00–22:00`, panggil `toggle-emergency` tutup lalu buka. | `business_hours` hari `5` tetap `openTime === '08:00'`, `closeTime === '22:00'`. |
| **G4-T03** | **P1** | `frontend/tests/adminScheduleSettings.spec.ts` | `fetchAdminOperationalSettingsFromApi()` menerima `ApiError(401)`/`403`. | **0 panggilan** ke `GET /operations/settings`; melempar error agar `loadError` aktif. |
| **G4-T04** | **P1** | `frontend/tests/adminScheduleSettings.spec.ts` | Mount `TimePickerField` + `AdminScheduleSettingsView`: edit jam Jumat ke `08:00`, navigasi keluar sebelum simpan; klik `Samakan Jam`. | Guard `isDirty` mencegah hilang editan diam-diam; aksi chip & `Samakan Jam` jelas. |
| **G4-T05** | **P1** | `operations-dto-batch1.spec.ts` & `adminScheduleSettings.spec.ts` | Parse default `{}` `storeOperations` & `paymentSettings` di BE + FE. | `allowScheduledOrders === false` dan `codEnabled === false`. |
| **G4-T06** | **P1** | `frontend/tests/adminPaymentSettings.spec.ts` *(baru)* | Mount `PaymentMethodFormSheet` mode create; submit QRIS aktif dengan `qrImageUrl: ''`. | Tidak ada opsi `pay_on_fulfillment` / `"Tunai"` / `"COD"`; QRIS aktif tanpa `qrImageUrl` ditolak FE. |
| **G4-T07** | **P1** | `frontend/tests/adminShippingSettings.spec.ts` *(baru)* & `pricing-dto-helper-batch1.spec.ts` | `peakEnabled: false` dengan jam sama `16:00–16:00`; jarak `0`/`-500`; jam `21:00–08:00`. | `peakHour` nonaktif diabaikan; jarak `<= 0` ditolak error validasi (bukan `null`); `startTime >= endTime` ditolak. |
| **G4-T08** | **P1** | `frontend/tests/adminPromosForms.spec.ts` *(baru)* & `adminBroadcastAndDatePicker.spec.ts` | Cek preset Banner & Broadcast, opsi metode bayar Promo, banner `startsAt === endsAt`, promo `validUntil < todayWIB`. | Tidak ada `/preorder`, tidak ada `COD`/metode nonaktif; `endsAt === startsAt` & `validUntil` masa lalu ditolak FE. |
| **G4-T09** | **P1** | `src/modules/promotions/promotions-p0-batch1.spec.ts` | `createPromotion(..., sendNotification: true)` dengan `validUntil` lewat & `validUntil: '2026-12-31', endsAt: null`. | Promo lewat -> **0** broadcast; promo valid tanpa `endsAt` -> `expiresAt === '2026-12-31T16:59:59.999Z'`. |
| **G4-T10** | **P1** | `frontend/tests/adminBroadcastAndDatePicker.spec.ts` | Mount `AdminBroadcastsView` (2 item), lalu `fetchAdminBroadcasts` reject saat `window.focus`. | 2 artikel tetap tampil (`querySelectorAll('article').length === 2`), tidak tertutup full-page error. |
| **G4-T11** | **P1** | `adminBroadcastAndDatePicker.spec.ts` & `notifications-hardening-batch2.spec.ts` | Submit `imageUrl: 'javascript:alert(1)'`; submit broadcast valid; 2x `createAdminBroadcast` identik `< 5s`. | URL bahaya ditolak FE; submit pertama buka dialog konfirmasi; BE dedup/tolak double-submit. |
