# Laporan Sesi `role-backend` — Fase `Fix-3`: Operasional, Skema `payment_settings` Kanonis & RBAC

- **Tanggal:** 2026-11-24
- **Peran:** `role-backend`
- **Fase:** `Fix-3` (Gelombang 2 — P0)
- **Status:** **SELESAI & TERVERIFIKASI** (0 regresi baru, seluruh 9 temuan tertutup dengan bukti nyata)

---

## 1. Ringkasan Status 9 Temuan

| ID | Severity | Status | Bukti Lokasi (`file:baris`) |
| :--- | :---: | :---: | :--- |
| **`F-C18`** | `CRITICAL` | **DITUTUP** | [operations.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.dto.ts#L387-L445), [operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts#L813-L819), [payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts#L53-L246) |
| **`F-C17`** *(ops)* | `CRITICAL` | **DITUTUP** | [operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts#L131-L355), [operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts#L438-L515), [operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts#L838-L865) |
| **`F-C13`** *(`qrisImageUrl`)* | `CRITICAL` | **DITUTUP** | [operations.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.dto.ts#L13-L89), [operations.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.dto.ts#L266-L280), [payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts#L155-L162) |
| **`F-H01`** | `HIGH` | **DITUTUP** | [preorder.controller.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/preorder/preorder.controller.ts#L19-L69), [pricing.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.module.ts#L13-L45) |
| **`F-H21`** | `HIGH` | **DITUTUP** | [operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts#L895-L914), [payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts#L353-L359) |
| **`F-M21`** | `MEDIUM` | **DITUTUP** | [operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts#L517-L716) |
| **`F-L01`** | `LOW` | **DITUTUP** | [payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts#L195-L214) |
| **`F-L12`** | `LOW` | **DITUTUP** | [operations.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.dto.ts#L165-L185), [operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts#L89-L108), [operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts#L213-L246) |
| **`F-L13`** | `LOW` | **DITUTUP** | [operations.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.dto.ts#L257-L286), [operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts#L131-L152), [payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts#L53-L68) |

---

## 2. Perubahan Per File (5 File Aplikasi + `CHANGELOG.md`)

1. **[operations.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.dto.ts)** *(+186 / -8 baris)*:
   - Menambahkan `isValidSafeImageUrl()` (`L13-L89`) sesuai Keputusan Terkunci #1 (Opsi A): mengizinkan `""`, `/...` (menolak `//...` & `\`), `https://...`, dan `data:image/(png|jpeg|jpg|webp);base64,...` dengan verifikasi magic bytes (`PNG 89 50 4E 47 0D 0A 1A 0A`, `JPEG FF D8 FF`, `WebP RIFF....WEBP`) serta batas decoded <= 2 MB; menolak `javascript:`, `http://`, `data:image/svg+xml`, `data:text/html`.
   - Menambahkan `.superRefine()` pada `storeOperationsSettingsSchema` (`L165-L185`) untuk menolak duplikat `day` (0..6) di `weeklySchedule`.
   - Menyeragamkan konstanta default pembayaran tunggal (`DEFAULT_BANK_NAME`, `DEFAULT_BANK_ACCOUNT_NUMBER`, `DEFAULT_BANK_ACCOUNT_HOLDER`, `DEFAULT_QRIS_MERCHANT_NAME`, `DEFAULT_BANK_TRANSFER_INSTRUCTION`, `DEFAULT_QRIS_INSTRUCTION`, `DEFAULT_PAYMENT_CHANNELS`) dan memusatkan fungsi kanonis `normalizePaymentChannelSettings()` (`L387-L445`) yang membaca format flat maupun nested legacy secara backwards-compatible.
2. **[operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts)** *(+472 / -162 baris)*:
   - Me-re-export `normalizePaymentChannelSettings` dari `./operations.dto` dan menghapus definisi duplikat.
   - Memperbaiki evaluasi cross-midnight (`closesNextDay`) via `isTimeInWindow()` + `isTimeInPrevDayOvernightWindow()` (`L89-L108`) serta pemeriksaan carry-over jadwal kemarin di `getStoreStatus()` (`L213-L246`).
   - Menyatukan sumber kebenaran operasional: `onModuleInit` menginisialisasi `business_hours` dari `DEFAULT_STORE_OPERATIONS.weeklySchedule`; `getStoreStatus()` mengevaluasi `business_exceptions`, `app_settings.store_operations`, dan `business_hours` secara konsisten; `updateOperationsSettings()` menyinkronkan `business_hours` dalam transaksi; `toggleEmergencyClose()` & `upsertBusinessHours()` menyinkronkan balik ke `app_settings.store_operations`.
   - Memperbarui `getDeliverySlots()` (`L517-L716`) agar membaca `delivery_operations`, `store_operations.weeklySchedule`, dan `business_exceptions` (hari libur/tutup ditandai `isClosed: true` dengan `slots: []`).
   - Menambahkan guard RBAC di `AdminOperationsController.updateSettings()` (`L895-L914`): role `staff` ditolak `403 Forbidden` jika mencoba mengubah `paymentSettings`, `businessProfile`, atau `deliveryOperations` (hanya `owner` & `manager`).
3. **[payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts)** *(+93 / -28 baris)*:
   - Menghapus `DEFAULT_PAYMENT_SETTINGS` duplikat (termasuk `placehold.co`) dan memakai `DEFAULT_PAYMENT_CHANNELS` + `normalizePaymentChannelSettings()` dari `operations.dto.ts`.
   - `getSettings()` selalu menormalisasi dari skema kanonis dan mengembalikan field flat sekaligus properti turunan `bankTransfer` & `gopayQris` agar kompatibel 100% tanpa kehilangan field.
   - `updateSettings()` memvalidasi `qrisImageUrl` dengan `isValidSafeImageUrl()`, mempertahankan toggle channel yang ada, dan menyimpan dalam format kanonis tunggal.
   - `getInstructions()` memakai `safeTimingEqual` (`L202-L209`) untuk perbandingan hash token (`F-L01`) dan mengambil detail dari `getSettings()` kanonis.
   - Memasang `@Roles('owner', 'manager')` pada `PUT /admin/payments/settings` (`L354`). Logic `confirmPayment` tidak disentuh (scope `Fix-6`).
4. **[preorder.controller.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/preorder/preorder.controller.ts)** *(+9 / -5 baris)*:
   - Memasang `@UseGuards(AdminAuthGuard, RolesGuard)` + `@Roles('owner', 'manager', 'staff')` pada 4 endpoint admin `/admin/preorder/batches` (`GET`, `POST`, `PATCH`, `DELETE`).
5. **[pricing.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.module.ts)** *(+3 / -2 baris)*:
   - Memasang `@UseGuards(AdminAuthGuard, RolesGuard)` + `@Roles('owner', 'manager', 'staff')` pada `AdminPricingController`.
6. **[CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md)**:
   - Mencatat perubahan & penghapusan duplikasi `Fix-3` di bagian `[Unreleased]`.

---

## 3. Bukti Verifikasi Nyata

### A. Build (`npm run build`)
```text
> cafe-ordering-api@0.1.0 build
> nest build
(exit 0)
```

### B. Test Suite (`npm test`)
```text
ℹ tests 98
ℹ suites 32
ℹ pass 90
ℹ fail 8
```
- **0 regresi baru** (identik dengan baseline 90/98 pass; 8 kegagalan pre-existing di V1 legacy tests `pricing.spec.ts`, `orders.spec.ts`, `preorder.spec.ts`).
- `Operations Module` (4/4 pass), `Pricing Policy & DTO V2` (6/6 pass), `Auth Module` (13/13 pass).

### C. Unit & Live HTTP Smoke Test (`PORT=3198`, server dihentikan & DB dipulihkan)
```text
--- [1] Unit Checks ---
PASS: All unit assertions green!
--- [2] Server ready on PORT=3198 ---
Courier RBAC statuses: {
  preorderGet: 403,
  preorderPost: 403,
  pricingGet: 403,
  pricingPost: 403,
  opsPut: 403
}
Staff RBAC statuses: {
  opsPayment: 403,
  opsProfile: 403,
  opsDelivery: 403,
  legacyPayPut: 403,
  opsStoreToggle: 200
}
Owner qrisImageUrl validation statuses: { badJs: 400, badSvg: 400, badFakePng: 400, goodSave: 200 }
Canonical GET /admin/payments/settings: {
  bankName: 'BCA Smoke',
  bankAccountNumber: '139-082-9999',
  nestedBankName: 'BCA Smoke',
  nestedAccountNumber: '139-082-9999',
  nestedQrisMatch: true,
  qrisEnabled: true
}
Delivery Slots: {
  operatingHours: { deliveryStart: '09:00 WIB', deliveryEnd: '21:00 WIB' },
  allowAsap: true,
  daysSummary: [
    { dateKey: '2026-11-24', label: 'Hari Ini', isClosed: false, slotCount: 12 },
    { dateKey: '2026-11-25', label: 'Besok', isClosed: false, slotCount: 12 },
    { dateKey: '2026-11-26', label: 'Lusa', isClosed: false, slotCount: 12 },
    { dateKey: '2026-11-27', label: 'Jumat', isClosed: false, slotCount: 12 }
  ]
}
PASS: ALL FIX-3 SMOKE TESTS PASSED & DB RESTORED!
```

---

## 4. Checklist SOP
- [x] Cari dulu sebelum menulis (`safeTimingEqual` dipakai ulang dari `auth.module.ts`, `normalizePaymentChannelSettings` dipusatkan di `operations.dto.ts`).
- [x] Maksimal 5 file aplikasi disentuh + `CHANGELOG.md` + laporan.
- [x] Tidak menyentuh logic `confirmPayment` (scope `Fix-6`) maupun tracker roadmap.
- [x] Seluruh bukti verifikasi dijalankan nyata, proses server sementara dihentikan, dan data DB dipulihkan bersih.
