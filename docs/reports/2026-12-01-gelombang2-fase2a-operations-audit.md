# Laporan Konsolidasi Audit Gelombang 2 — Fase 2A (`operations` Module)

- **Tanggal:** 2026-12-01
- **Fase / Cakupan:** Gelombang 2 — Fase 2A (`src/modules/operations/*`, skema DB `business_hours`/`business_exceptions`/`pickup_slot_rules`/`app_settings`, kontrak `api-specs.md`, & integrasi Frontend)
- **Tim Audit:** `role-security`, `role-bug-hunter`, `role-inspektur` (dikonsolidasikan oleh `role-asisten`)
- **Mode:** **Audit-Only (Strict Read-Only)** — tidak ada perubahan kode pada `src/` maupun `frontend/`.
- **Handoff Brief:** [123-asisten-to-audit-team-gelombang2-fase2a-operations.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/123-asisten-to-audit-team-gelombang2-fase2a-operations.md)

---

## 1. Ringkasan Eksekutif

Audit Fase 2A menemukan **1 Blocker P0**, **10 Temuan Kritis P1** (terdeduplikasi), serta **14 Temuan P2/P3**:

- **Blocker Produksi (P0):**
  1. **`[BUG-2A-01]`:** `hasCustomTimeSlots = Array.isArray(storeOperations.scheduledTimeSlots)` bernilai `true` untuk array kosong default (`[]`), sehingga **mematikan auto-generator slot terjadwal (`slots: []` untuk semua hari)** di `GET /operations/delivery-slots`.
- **Sorotan Kritis (P1):**
  - **Split-Brain 2 Arah (`[BUG-2A-02]`, `[BUG-2A-03]`):** Jadwal overnight (`closesNextDay: true`, mis. `18:00 - 02:00`) hilang saat melewati `store_operations` (dilaporkan TUTUP malam hari), dan buka kembali lewat `PUT /admin/operations/settings` tidak menghapus `business_exceptions` tutup darurat hari ini.
  - **`allowAsap` Salah Hitung (`[BUG-2A-04]`):** Jika `allowScheduledOrders: false` atau `scheduledDayOffsets` tanpa `0` atau saat *overnight carryover*, `allowAsap` memakai jam buka Senin alih-alih jam/exception hari ini.
  - **Race Condition (`[BUG-2A-05]`, `[BUG-2A-06]`):** `onModuleInit` (`business_hours`/`pickup_slot_rules` tanpa `.onConflictDoNothing()`), `upsertBusinessHours`, dan `toggleEmergencyClose` (tanpa `.for('update')`) rentan error `23505` & *lost update*.
  - **Keamanan (`[SEC-2A-01]`, `[SEC-2A-04]`, `[SEC-2A-06]`):** `isValidSafeImageUrl` (dipakai lintas **5 modul**: `operations`, `payments`, `catalog`, `notifications`, `banners`) tidak memblokir IP privat/loopback/metadata (`169.254.169.254`) maupun path traversal `..`; `staff` dapat memodifikasi `storeOperations` & 7 endpoint operasional lain; serta nihil audit trail (`adminUserId`).
  - **Frontend & Kontrak (`[INS-2A-01]`, `[INS-2A-02]`, `[INS-2A-03]`):** Hardcode tarif ongkir/kurir lama di `operationalStorage.ts` masih dikonsumsi 7 file FE (melanggar ADR-013), `AdminScheduleSettingsView.vue` menulis ke `localStorage` **sebelum** API sukses (melanggar *Write-After-Success*), dan `api-specs.md` memiliki endpoint hantu `GET /admin/operations/settings` serta auth header usang.

---

## 2. Kontrol Positif yang Sudah Berjalan Baik (`role-security`)

1. **Proteksi Mass Assignment DTO:** Seluruh 11 skema Zod di `operations.dto.ts` telah menerapkan `.strict()` (`baris 103, 123, 141, 143, 150, 160, 171, 188, 224, 272, 303, 330`).
2. **Mitigasi XSS Dasar pada Image URL:** `isValidSafeImageUrl` menolak `javascript:`, `data:text/html`, `data:image/svg+xml`, `http://`, protocol-relative `//`, backslash `\`, dan memeriksa *magic bytes* PNG/JPEG/WebP.
3. **Isolasi Role `courier`:** `AdminOperationsController` sudah diproteksi `AdminAuthGuard, RolesGuard` dengan `@Roles('owner', 'manager', 'staff')` sehingga `courier` ditolak.
4. **Global Rate Limiting & Transaksi DB:** `ThrottlerGuard` aktif global (`src/app.module.ts:77`) dan `updateOperationsSettings` memakai transaksi Drizzle ORM terparameterisasi.

---

## 3. Temuan Blocker (P0)

### P0 — `[BUG-2A-01]` Default `scheduledTimeSlots: []` Membunuh Auto-Generator Slot di `getDeliverySlots()`
- **Bukti:** `operations.dto.ts:359` (`DEFAULT_STORE_OPERATIONS.scheduledTimeSlots: []`), `operations.module.ts:841-848`, `:551` (`const hasCustomTimeSlots = Array.isArray(storeOperations.scheduledTimeSlots)`), `:712-771`.
- **Dampak:** Karena `[]` tetap `Array.isArray(...) === true`, `getDeliverySlots()` masuk ke loop kosong dan cabang `else` (auto-generator berbasis `slotIntervalMinutes` 30/60 menit) menjadi **unreachable** — pelanggan menerima `slots: []` untuk seluruh hari.
- **Arah Perbaikan:** Ubah kondisi menjadi `Array.isArray(storeOperations.scheduledTimeSlots) && storeOperations.scheduledTimeSlots.length > 0`.

---

## 4. Temuan Kritis (P1) — Terdeduplikasi

| ID | Judul & Dampak | Bukti (`file:baris`) |
| :--- | :--- | :--- |
| **`[BUG-2A-02]`** | **Split-Brain & Hilangnya `closesNextDay`:** `storeDayScheduleSchema` tidak punya `closesNextDay` dan menolak `openTime >= closeTime`; `getStoreStatus()` memprioritaskan `store_operations` dengan hardcode `closesNextDay: false` sehingga jadwal overnight (`18:00–02:00`) dilaporkan TUTUP pada malam hari (`18:00–23:59`). | `operations.dto.ts:152-164`; `operations.module.ts:235-257, 286-307, 374-383, 930` |
| **`[BUG-2A-03]`** | **Split-Brain Reopen Toko:** `toggleEmergencyClose({ isClosed: true })` menulis ke `business_exceptions` + `store_operations.isOpen = false`, tetapi membuka kembali via `PUT /admin/operations/settings` (`isOpen: true`) **tidak menghapus** row `business_exceptions` hari ini sehingga toko tetap terkunci tutup. | `operations.module.ts:212-222, 448-521, 878-945` |
| **`[BUG-2A-04]`** | **`allowAsap` Salah Hitung:** Saat `allowScheduledOrders: false`, `scheduledDayOffsets` tanpa `0`, atau saat *overnight carryover*, `todayWindowStartMin`/`todayWindowEndMin` memakai jadwal hari Senin (`refOpenDay`) dan mengabaikan exception hari ini. | `operations.module.ts:561-589, 638-651, 674-709, 784-790` |
| **`[BUG-2A-05]`** | **Race Condition `onModuleInit()`:** `SELECT count(*)` -> `INSERT` pada `business_hours` dan `pickup_slot_rules` tanpa `.onConflictDoNothing()` memicu crash PG `23505` saat startup paralel multi-instance. | `operations.module.ts:140-176`; `schema.ts:341, 351` |
| **`[BUG-2A-06]`** | **Race Condition `upsertBusinessHours` & `toggleEmergencyClose`:** Non-atomic read-modify-write `app_settings` tanpa `.for('update')` serta check-then-insert tanpa `onConflictDoUpdate` memicu PG `23505` & *lost update*. | `operations.module.ts:348-395, 449-521` |
| **`[SEC-2A-01]`** | **`isValidSafeImageUrl` Rentan SSRF & Path Traversal (`..`):** Dipakai lintas **5 modul** (`operations`, `payments`, `catalog`, `notifications`, `banners`); tidak memblokir `localhost`/`127.0.0.0/8`/`10.0.0.0/8`/`172.16.0.0/12`/`192.168.0.0/16`/`169.254.169.254`/`::1`, kredensial URL, path `..`, serta tanpa batas panjang URL HTTPS/relatif. | `operations.dto.ts:25-49` |
| **`[SEC-2A-04]`** | **Broken Access Control (`staff`):** `@Roles('owner', 'manager', 'staff')` di `AdminOperationsController` mengizinkan `staff` mengubah `storeOperations`, `toggle-emergency`, `hours`, `exceptions`, dan `pickup-rules`. | `operations.module.ts:971-1039` |
| **`[SEC-2A-06]`** | **Nihil Audit Trail Mutasi Konfigurasi:** Perubahan `payment_settings`, `store_operations`, `toggle-emergency`, dan `business_hours` tidak mencatat `adminUserId` maupun diff sebelum/sesudah. | `operations.module.ts:878-948, 977-1038` |
| **`[INS-2A-01]`** | **Pelanggaran ADR-013 di `operationalStorage.ts` & 7 File FE:** Hardcode tarif `cafeCourierFee: 5000`, `gosendFee: 12000`, `courierMaxDistanceKm: 1`, dan rekening fiktif `'7750-1234-56'` masih dikonsumsi 7 file FE (`useCheckoutDeliveryAndSlots`, `useCourierDashboard`, `useAdminPromos`, `AdminAccountView`, `HomeView`, `PaymentView`, `location.ts`). | `operationalStorage.ts:43-61, 140-184, 518-530` |
| **`[INS-2A-02]`** | **Pelanggaran *Write-After-Success* & Silent Fallback:** `AdminScheduleSettingsView.vue` menulis ke `localStorage` **sebelum** API sukses; `fetchOperationalSettingsFromApi` menelan error dan mengembalikan default dummy diam-diam. | `AdminScheduleSettingsView.vue:125-133, 174-198`; `operationalStorage.ts:1069-1083` |
| **`[INS-2A-03]`** | **Contract Drift Berat di `api-specs.md`:** Menyebut endpoint hantu `GET /admin/operations/settings`, absennya `delivery-slots`/`operations/settings`/`PUT /admin/operations/settings`/`toggle-emergency` di Bag. 5, auth `Bearer` usang, dan kontradiksi ADR-013 di Bag. 9. | `api-specs.md:116-158, 384-399`; `operations.module.ts:951-1039` |

---

## 5. Temuan P2 & P3

- **`[BUG-2A-07]` (P2):** `businessHoursSchema` & `businessExceptionSchema` (`operations.dto.ts:95-132`) tidak memvalidasi `openTime < closeTime` (`!closesNextDay`) dan `exceptionDate` meloloskan `'2026-02-31'` -> crash PG `23514`/`22008` (`500`).
- **`[BUG-2A-08]` (P2):** `customTimeSlots` di `getDeliverySlots()` (`operations.module.ts:712-740`) tidak dibatasi oleh jam operasional/exception hari tersebut.
- **`[BUG-2A-09]` (P2):** `getLocalJakartaTime()` (`operations.module.ts:63-88`) memakai `hour12: false` tanpa `hourCycle: 'h23'` (risiko `'24:xx:xx'` di ICU/Docker tertentu).
- **`[BUG-2A-10]` (P2):** Fallback `getDeliverySlots()` saat `shipping_methods` kosong mengabaikan `isPickupEnabled`; `updatePickupSlotRules()` tidak menangani PG `23505` (`pickup_slot_rules_one_active_uq`).
- **`[BUG-2A-11]` (P3):** `normalizePaymentChannelSettings()` (`operations.dto.ts:415-472`) mengabaikan `enabled: false` dari skema nested legacy.
- **`[SEC-2A-02]` (P2):** Potensi CPU/Memory DoS pada `DATA_IMAGE_BASE64_REGEX` (`\s+` + `Buffer.from`) di `isValidSafeImageUrl` sebelum cek panjang (`operations.dto.ts:15, 52-64`).
- **`[SEC-2A-03]` (P2):** `mapsUrl` (`operations.dto.ts:263-270`) mengizinkan `http://` dan sembarang domain tanpa `new URL()`.
- **`[SEC-2A-05]` (P2):** `GET /operations/settings` mengekspos raw object spread DB (`...(rawStore ?? {})`), nomor rekening nonaktif, `cashierWhatsapp`, dan Base64 2.8 MB tanpa cache.
- **`[SEC-2A-07]` & `[SEC-2A-08]` (P2):** Tidak ada `@Throttle` khusus pada mutasi berat/endpoint publik, dan `pickupSlotRulesSchema`/`courierActiveSlots`/fee tanpa batas atas `.max()`.
- **`[SEC-2A-09]` (P3):** `normalizePaymentChannelSettings` tidak memvalidasi ulang `qrisImageUrl` dari DB dengan `isValidSafeImageUrl`.
- **`[INS-2A-04]`..`[INS-2A-07]` (P2–P3):** Field `slotIntervalMinutes` absen di `AdminScheduleSettingsView.vue` + risiko *lost update* `isOpen`/`closedNote`; `26/64` export di `operationalStorage.ts` adalah *dead code*; 9/12 endpoint tidak dipakai FE; divergensi nilai default FE vs BE (`mapsUrl`, `cashierWhatsapp`, `paymentSettings`).

---

## 6. Matriks Sinkronisasi 12 Endpoint `operations` & Schema Mirroring

| # | Method & Path | BE (`operations.module.ts`) | Kontrak (`api-specs.md`) | Pemanggil FE | Status |
|---|---|---|---|---|---|
| 1 | `GET /api/v1/operations/status` | `:955` | Ada (`:119-144`) | **0 refs** | Drift |
| 2 | `GET /api/v1/operations/delivery-slots` | `:960` | **HILANG** | `useCheckoutDeliveryAndSlots.ts:388` | **Drift Kontrak** |
| 3 | `GET /api/v1/operations/settings` | `:965` | Salah alamat (`:384,397`) | `operationalStorage.ts:1071` | **Drift Kontrak** |
| 4 | `PUT /api/v1/admin/operations/settings` | `:977` | Parsial (`:385,397-399`) | `AdminScheduleSettingsView.vue`, `AdminAccountView.vue` | **Drift Kontrak** |
| 5 | `POST /api/v1/admin/operations/toggle-emergency` | `:997` | **HILANG** | **0 refs** | Orphan |
| 6–12 | 7 endpoint legacy (`hours`, `exceptions`, `pickup-rules`) | `:1002-1038` | Ada (`:149-157`), deprecated | **0 refs** | Legacy Aktif (`staff` bisa akses) |
| — | `GET /api/v1/admin/operations/settings` | **TIDAK ADA** | Ada (`:384,397`) | — | **Endpoint Hantu** |

**Schema Mirroring `AdminScheduleSettingsView.vue` vs `storeOperationsSettingsSchema` (`operations.dto.ts:177-188`):**
- `weeklySchedule`, `allowScheduledOrders`, `scheduledDayOffsets`, `scheduledTimeSlots`: **Tercermin**.
- `scheduledMaxDaysAhead`: Derived otomatis dari `scheduledDayOffsets`.
- `isOpen` & `closedNote`: Dikelola di `AdminAccountView.vue`, pass-through di `AdminScheduleSettingsView.vue` (rawan *lost update*).
- `slotIntervalMinutes` (`30 | 60`): **ABSEN** di UI Admin.

---

## 7. Tabel Keputusan yang Menunggu Persetujuan User (`K1`–`K4`)

| Kode | Topik | Opsi A (Rekomendasi) | Opsi B (Alternatif) |
| :--- | :--- | :--- | :--- |
| **K1** | RBAC `AdminOperationsController` (`[SEC-2A-04]`) | Batasi seluruh mutasi (`PUT /settings`, `POST /hours`, `exceptions`, `pickup-rules`) khusus ke `@Roles('owner', 'manager')` (atau izinkan `staff` hanya `toggle-emergency` bila kasir butuh tutup darurat). | Biarkan `staff` tetap boleh mengubah `storeOperations` & jadwal mingguan. |
| **K2** | Split-Brain `business_hours`/`exceptions` vs `store_operations` (`[BUG-2A-02]`, `[BUG-2A-03]`) | Sinkronkan `closesNextDay` di `storeDayScheduleSchema` + hapus exception darurat hari ini saat dibuka via `PUT /settings` (beri penanda sumber exception agar jadwal khusus terencana tidak terhapus). | Matikan 7 endpoint legacy (`410 Gone`) dan jadikan `app_settings.store_operations` sumber tunggal. |
| **K3** | Hardening `isValidSafeImageUrl` Lintas 5 Modul (`[SEC-2A-01]`, `[SEC-2A-02]`) | Blokir IP privat/loopback/metadata (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.169.254`, `localhost`, `::1`), path `..`, kredensial URL, whitespace Base64, & batas panjang pra-regex. | Juga batasi `https://` hanya ke domain allowlist dari env (`ALLOWED_IMAGE_HOSTS`). |
| **K4** | Urutan Eksekusi Berikutnya | Perbaiki temuan P0 & P1 kritis **Fase 2A (`operations`)** sekarang via Strict Red-First TDD + Adversarial 8 Dimensi (batch kecil `<= 3` file) sebelum lanjut audit **Fase 2B (`pricing`)**. | Lanjut audit **Fase 2B (`pricing`) & 2C (`preorder`)** terlebih dahulu. |
