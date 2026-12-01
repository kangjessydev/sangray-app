# Laporan Sesi `role-backend` — Sinkronisasi 8 Integration Spec Backend (Handoff 098)

- **Tanggal:** 2026-11-25
- **Peran:** `role-backend`
- **Handoff Terkait:** [098-devops-to-backend-stale-integration-specs.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/098-devops-to-backend-stale-integration-specs.md)
- **Status:** Selesai & Terverifikasi (`npm run verify:all` exit `0`)

---

## 1. Ringkasan Eksekutif

Seluruh 8 kegagalan integration test pada `npm test` (baseline `128/136 PASS, 8 FAIL`) telah diinvestigasi dan diselesaikan **tanpa melonggarkan satu pun aturan validasi atau keamanan pada kode produksi (`src/`)**.

Seluruh 8 kegagalan terkonfirmasi 100% disebabkan oleh:
1. **Fixture & ekspektasi spec lama** yang belum disinkronkan setelah perubahan Kebijakan Pricing V2 (`courierMaxDistanceKm = 1`, `gosendMaxDistanceKm = 5`, tarif flat dinamis dari `app_settings.delivery_operations`, penghapusan Tiered Delivery lama) dan hardening `Fix-5` (`OrdersRepository.createGuestOrder` kini menegakkan radius dinamis via `PricingService.calculateQuote`).
2. **Ketergantungan spec pada state DB dev live** (`app_settings.delivery_operations` dengan `gosendMaxDistanceKm = 2`, jam operasional toko/kurir WIB, serta `po_batches` yang seluruh baris lamanya sudah kadaluwarsa pada `2026-11-19`).

---

## 2. Analisis Akar Masalah & Perbaikan per Tes (8/8)

| # | File & Baris Awal | Kasus Uji | Akar Masalah | Perbaikan yang Diterapkan |
|---|---|---|---|---|
| 1 | `src/modules/orders/orders.spec.ts:348` | `berhasil membuat pesanan delivery terjadwal (scheduled) dengan slot waktu valid` (`400 !== 201`) | Koordinat fixture lama `(-7.021, 107.525)` berjarak ~2,37 km dari `CAFE_LOCATION`, melampaui `courierMaxDistanceKm = 1 km` saat `deliveryType: 'cafe_courier'` (`Fix-5`). Suite juga rentan terhadap jam tutup toko/kurir di DB live. | Snapshot & restore `app_settings` (`store_operations`, `delivery_operations`, `payment_settings`) di `before`/`after` (`try/finally`), serta memakai koordinat dalam radius `<= 1 km` (`IN_RANGE_COURIER_COORDS` ≈ 313 m). |
| 2 | `src/modules/orders/orders.spec.ts:439` | `berhasil checkout produk Pre-Order dengan jadwal besok H-1 (201)` (`400 !== 201`) | Sama dengan #1: koordinat `(-7.021, 107.525)` (~2,37 km) ditolak oleh validasi radius `1 km` Kurir Kafe. | Memperbarui koordinat pada skenario checkout Pre-Order (`deliveryType: 'cafe_courier'`) ke `IN_RANGE_COURIER_COORDS` (≈ 313 m) agar menguji alur jadwal Pre-Order H-1 secara akurat. |
| 3 | `src/modules/preorder/preorder.spec.ts:71` | `GET /api/v1/preorder/active-batch mengembalikan batch yang sedang aktif dan produknya` (`SyntaxError: Unexpected end of JSON input`) | Satu-satunya batch di tabel `po_batches` DB dev live (`PO Batch Akhir Pekan Spesial Sangray`) memiliki `order_closes_at = 2026-11-19T09:00:31.751Z` (kadaluwarsa), sehingga `PreorderService.getActiveBatch()` sah mengembalikan `null` (body kosong). | Membuat fixture batch PO aktif sementara di `before` (`orderOpensAt = now - 1h`, `orderClosesAt = now + 3d`, `deliveryDate` H+4, `isActive: true`) dan menghapusnya kembali di `after` (`try/finally`). |
| 4 | `src/modules/pricing/pricing.spec.ts:106` | `GET /api/v1/pricing/cafe-location mengembalikan informasi lokasi kafe Sangray` (`1000 !== 3000`) | Spec lama masih mengecek nilai hardcode lama `3000`, sedangkan sumber kebenaran `CAFE_LOCATION.ownDeliveryRadiusM` (`src/common/cafe-location.constant.ts:15`) sudah diperbarui menjadi `1000` (1 km). | Menyelaraskan ekspektasi ke `CAFE_LOCATION.ownDeliveryRadiusM` (`1000`). |
| 5 | `src/modules/pricing/pricing.spec.ts:131` | `POST /api/v1/pricing/delivery-quote untuk alamat di bawah 3 km mengembalikan tipe cafe_courier` (`400 !== 200`) | Koordinat Katapang `(-7.0141, 107.5682)` berjarak ~2,95 km, melampaui `courierMaxDistanceKm = 1 km` sekaligus melampaui `gosendMaxDistanceKm = 2 km` yang tersimpan di DB dev live. | Snapshot & restore `app_settings.delivery_operations` di `before`/`after` (`try/finally`) dengan konfigurasi deterministik V2 (`courierMaxDistanceKm = 1`, `gosendMaxDistanceKm = 5`, jam aktif `00:00–23:59`), dan menguji titik dalam radius `<= 1 km` (~313 m) untuk `cafe_courier`. |
| 6 | `src/modules/pricing/pricing.spec.ts:151` | `POST /api/v1/pricing/delivery-quote untuk alamat di atas 3 km mengembalikan tipe gosend_estimate` (`400 !== 200`) | Koordinat Margahayu `(-6.9800, 107.5800)` berjarak ~6,55 km, melampaui batas maksimal GoSend (`gosendMaxDistanceKm = 5 km` default / `2 km` live). | Menguji alamat `> 1 km s/d <= 5 km` (Katapang `~2,95 km`) ➔ `200 OK` (`gosend_estimate`, `deliveryFee: '12000'`) sekaligus memverifikasi alamat `> 5 km` (`~6,55 km`) ditolak `400 Bad Request`. |
| 7 | `src/modules/pricing/pricing.spec.ts:168` | `menghitung ongkir berjenjang otomatis (Tiered Delivery): tetangga < 500m ...` (`'5000' !== '0'`) | Kebijakan Tiered Delivery lama (<500m gratis / Rp 3rb) sudah digantikan Kebijakan Pricing V2 flat dinamis (`evaluateDeliveryPolicy` di `pricing.helper.ts:140-146`: `cafe_courier` flat `cafeCourierFee = 5000`, `autoDeliveryDiscount = 0`). | Menyelaraskan spec ke perilaku Pricing V2: alamat `<= 1 km` mendapat tarif flat `5000` (`standardDeliveryFee: '5000'`, `autoDeliveryDiscount: '0'`) baik untuk subtotal `35000` maupun `15000`. |
| 8 | `src/modules/pricing/pricing.spec.ts:205` | `menghitung ongkir berjenjang otomatis (Tiered Delivery): kurir kafe 500m-3km ...` (`'12000' !== '5000'`) | Koordinat `(-7.0180, 107.5450)` (~1,1 km) berada di luar radius Kurir Kafe V2 (`1 km`), sehingga secara otomatis dialihkan ke `gosend_estimate` bertarif flat `12000`. | Menyelaraskan spec ke Pricing V2: alamat `~1,1 km` otomatis mengembalikan `gosend_estimate` (`deliveryFee: '12000'`, `isWithinCourierRange: false`) dan menolak `preferredDeliveryType: 'cafe_courier'` dengan `400 Bad Request`. |

---

## 3. Daftar Berkas yang Diubah

Hanya 3 berkas spec integrasi backend yang diubah (0 baris kode produksi diubah):
1. [orders.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.spec.ts) (`+101 / -10` baris)
2. [preorder.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/preorder/preorder.spec.ts) (`+36 / -3` baris)
3. [pricing.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.spec.ts) (`+131 / -55` baris)

---

## 4. Bukti Verifikasi

### A. Hasil `npm run verify:all`
- **Status Keluar:** **`exit 0`**
- **Backend Lint (`tsc --noEmit`):** PASS
- **Backend Build (`nest build`) & Tests (`node --test --test-concurrency=1 "dist/**/*.spec.js"`):**
  - `tests: 136`, `suites: 44`, **`pass: 136`**, **`fail: 0`**
- **Frontend Lint (`vue-tsc --noEmit`):** PASS
- **Frontend Tests (`vitest run`):**
  - `Test Files: 3 passed (3)`, **`Tests: 18 passed (18)`**
- **Frontend Build (`vite build`):** PASS (`✓ built in 15.61s`)

### B. Integritas DB Dev Live Pasca-Tes
Verifikasi langsung terhadap tabel `app_settings` dan `po_batches` setelah `npm run verify:all` selesai membuktikan seluruh nilai asli DB dev (`delivery_operations.gosendMaxDistanceKm = 2`, `store_operations`, `payment_settings`, serta daftar `po_batches`) pulih 100% identik tanpa residu data fixture.

---

## 5. Checklist SOP & Protokol
- [x] Membaca `.agents/skills/role-backend/SKILL.md`, `docs/conventions.md`, dan handoff `098`.
- [x] Tidak ada pelonggaran validasi keamanan/bisnis di kode produksi (`src/`).
- [x] Snapshot & restore `app_settings` + cleanup fixture `po_batches` menggunakan `try/finally`.
- [x] `npm run verify:all` menghasilkan `exit 0` (`136/136` BE + `18/18` FE + build hijau).
- [x] Handoff `098` diperbarui ke status `closed`.
- [x] `CHANGELOG.md` diperbarui di bagian `[Unreleased]` (`### Diperbaiki`).
