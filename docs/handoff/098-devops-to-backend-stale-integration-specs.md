# Handoff: Sinkronisasi 8 Integration Spec Backend yang Kedaluwarsa Pasca-Hardening

- **Dari:** `role-devops`
- **Ke:** `role-backend`
- **Tanggal:** 2026-11-25
- **Status:** `closed` (diselesaikan oleh `role-backend` pada 2026-11-25)
- **Prioritas:** Medium (agar `npm test` & `npm run verify:all` kembali hijau 100%)

## Konteks & Bukti Baseline
Saat pengukuran baseline `npm run lint && npm test` pada sesi `role-devops` (2026-11-25):
- `npm run lint` (`tsc --noEmit`): **PASS (`exit 0`)**
- `npm test` (`nest build && node --test --test-concurrency=1 "dist/**/*.spec.js"`): **128 / 136 PASS, 8 FAIL** (`exit 1`).

Seluruh 8 kegagalan berasal dari 3 file integration spec lama di `src/modules/` yang fixture/ekspektasinya belum disinkronkan setelah perubahan kebijakan/hardening (`Fix-3`, `Fix-5`, `Fix-8`) dan konfigurasi DB live saat ini. Sesuai batas wewenang, `role-devops` **tidak mengubah `src/`**.

## Daftar Temuan & Bukti `file:baris`

1. **`src/modules/orders/orders.spec.ts:348`** — `berhasil membuat pesanan delivery terjadwal (scheduled) dengan slot waktu valid` (`actual: 400, expected: 201`)
2. **`src/modules/orders/orders.spec.ts:439`** — `berhasil checkout produk Pre-Order dengan jadwal besok H-1 (201)` (`actual: 400, expected: 201`)
3. **`src/modules/preorder/preorder.spec.ts:71`** — `GET /api/v1/preorder/active-batch mengembalikan batch yang sedang aktif dan produknya` (`SyntaxError: Unexpected end of JSON input` saat respons kosong/null)
4. **`src/modules/pricing/pricing.spec.ts:106`** — `GET /api/v1/pricing/cafe-location mengembalikan informasi lokasi kafe Sangray` (`actual: 1000, expected: 3000` — nilai radius di DB live adalah `1000` meter, sedangkan spec lama mengharapkan `3000`)
5. **`src/modules/pricing/pricing.spec.ts:131`** — `POST /api/v1/pricing/delivery-quote untuk alamat di bawah 3 km mengembalikan tipe cafe_courier` (`actual: 400, expected: 200`)
6. **`src/modules/pricing/pricing.spec.ts:151`** — `POST /api/v1/pricing/delivery-quote untuk alamat di atas 3 km mengembalikan tipe gosend_estimate` (`actual: 400, expected: 200`)
7. **`src/modules/pricing/pricing.spec.ts:168`** — `menghitung ongkir berjenjang otomatis (Tiered Delivery): tetangga < 500m gratis jika subtotal >= 25rb, dan Rp 3rb jika < 25rb` (`actual: '5000', expected: '0'`)
8. **`src/modules/pricing/pricing.spec.ts:205`** — `menghitung ongkir berjenjang otomatis (Tiered Delivery): kurir kafe 500m-3km Rp 5rb jika subtotal >= 25rb, dan Rp 8rb jika < 25rb` (`actual: '12000', expected: '5000'`)

## Kriteria Selesai
- [x] Perbarui setup fixture/ekspektasi pada ketiga file `.spec.ts` di atas (gunakan setup/teardown DB atau seed setting yang terisolasi agar tidak bergantung pada konfigurasi operasional DB dev live).
- [x] Pastikan `npm run verify:all` menghasilkan **`exit 0`** (seluruh 136 tes BE + 18 tes FE + build BE/FE hijau).

## Ringkasan Penyelesaian (`role-backend` — 2026-11-25)
- Seluruh 8 kegagalan telah diperbaiki **hanya di 3 file `.spec.ts`** (0 perubahan pada validasi/kode produksi `src/`):
  - `src/modules/orders/orders.spec.ts`: snapshot & restore `app_settings` (`store_operations`, `delivery_operations`, `payment_settings`) di `before`/`after` (`try/finally`) + pembaruan koordinat `cafe_courier` ke dalam radius `<= 1 km` (`~313 m`).
  - `src/modules/preorder/preorder.spec.ts`: seed fixture batch PO aktif sementara di `before` dengan pembersihan di `after` (`try/finally`).
  - `src/modules/pricing/pricing.spec.ts`: snapshot & restore `app_settings.delivery_operations` di `before`/`after` (`try/finally`) + sinkronisasi 5 ekspektasi ke Kebijakan Pricing V2 (`ownDeliveryRadiusM = 1000`, `cafe_courier <= 1 km` flat `5000`, `gosend_estimate > 1 km s/d <= 5 km` flat `12000`, tolak `> 5 km` / `cafe_courier` di luar `1 km`).
- Verifikasi akhir: `npm run verify:all` **`exit 0`** (`136/136` BE PASS, `18/18` FE PASS, lint & build hijau), serta state DB dev live terkonfirmasi pulih identik.
- Laporan lengkap: `docs/reports/2026-11-25-backend-handoff-098-spec-sync.md`.
