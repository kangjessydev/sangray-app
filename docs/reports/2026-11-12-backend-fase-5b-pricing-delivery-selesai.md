# Laporan: Penyelesaian Fase 5B - Modul Pricing & Delivery Engine

- **Peran:** role-backend
- **Tanggal:** 2026-11-12
- **Topik:** Implementasi Endpoint Pricing & Delivery Quote, Logika Antrean Kurir Tunggal (Batching di Kafe vs Penalti Pulang di Jalan), Wiring Module, dan Pengujian Otomatis

---

## 1. Ringkasan Eksekutif
Fase 5B Modul Pricing & Delivery telah selesai dibangun, terintegrasi ke dalam `AppModule`, dan lulus seluruh uji otomatis (17/17 pengujian lulus: 7 modul catalog + 10 modul pricing/delivery). 

Implementasi ini secara spesifik mengakomodasi masukan logistik dari pengguna:
1. **Pembedaan Status Logistik Kurir Tunggal:**
   - **Kurir Sudah di Jalan (`deliveries.status in ('picked_up', 'delivering')`):** Dikenakan penalti antrean bolak-balik (+20 menit per pesanan di jalan) karena owner harus mengantar hingga selesai lalu kembali ke kafe di Soreang Cingcin.
   - **Pesanan Masih Disiapkan di Kafe (`deliveries.status in ('assigned', 'ready_for_pickup')`):** Kurir masih standby di kafe. Pesanan baru dapat diikutsertakan dalam satu trip keberangkatan (*batch delivery*) tanpa penalti pulang bolak-balik (+5 menit buffer variasi rute).
2. **Kalkulasi Tarif Otomatis:**
   - Radius $\le$ 3.000 meter ➔ `cafe_courier` (Rp 5.000 untuk 1 km pertama, +Rp 2.000/km berikutnya, dibulatkan ke kelipatan Rp 1.000).
   - Radius $>$ 3.000 meter ➔ `gosend_estimate` (Rp 12.000 base fee, +Rp 3.000/km jalan raya).
   - Pengambilan mandiri (`orderType = 'pickup'`) ➔ Ongkir Rp 0, estimasi penyiapan 15 menit.

---

## 2. Berkas yang Dibuat / Dimodifikasi
1. [`src/modules/pricing/pricing.service.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.service.ts)
   - Penambahan pemisahan metrik antrean `onRoadCount` vs `inCafeBatchCount`.
   - Penyertaan detail `queueInfo` pada respon quote untuk transparansi estimasi ke pelanggan.
2. [`src/modules/pricing/pricing.module.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.module.ts)
   - `PublicPricingController`: `POST /api/v1/pricing/delivery-quote` & `GET /api/v1/pricing/cafe-location`.
   - `AdminPricingController`: `GET & POST /api/v1/admin/pricing/rules` serta `zones` (diproteksi `AdminAuthGuard`).
3. [`src/app.module.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/app.module.ts)
   - Pendaftaran `PricingModule` ke dalam aplikasi NestJS.
4. [`src/modules/pricing/pricing.spec.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.spec.ts)
   - Unit tests validasi Zod koordinat, kalkulasi Haversine jarak Cingcin-Katapang, dan integrasi HTTP endpoint publik & admin guard.

---

## 3. Bukti Verifikasi

### A. Output Pengujian Otomatis (`npm test`)
```text
> cafe-ordering-api@0.1.0 test
> npm run build && node --test "dist/**/*.spec.js"

▶ Catalog Module — Unit & End-to-End Tests
  ✔ DTO Validation Rules (Zod) (9.770043ms)
  ✔ HTTP & Database Integration (Catalog CRUD, Auth Guard & Availability) (647.044421ms)
✔ Catalog Module — Unit & End-to-End Tests (658.446599ms)

▶ Pricing Module — Delivery Engine & Single Courier Logistics Tests
  ▶ DTO Validation Rules (Zod)
    ✔ mengizinkan orderType pickup tanpa koordinat latitude/longitude (2.501648ms)
    ✔ menolak orderType delivery jika koordinat latitude/longitude tidak diisi (0.588879ms)
    ✔ memvalidasi rentang koordinat latitude (-90 s/d 90) dan longitude (-180 s/d 180) (0.549126ms)
  ✔ DTO Validation Rules (Zod) (5.009751ms)
  ▶ Geographic Distance & Single Courier Cutoff
    ✔ menghitung jarak Soreang Cingcin ke Katapang (~2.95 km) dalam jangkauan kurir kafe (<= 3 km) (0.628217ms)
    ✔ menghitung jarak Soreang Cingcin ke Alun-alun Bandung (> 10 km) di luar kurir kafe (0.667637ms)
  ✔ Geographic Distance & Single Courier Cutoff (1.660982ms)
  ▶ HTTP & API Integration (Public & Admin Pricing Endpoints)
    ✔ GET /api/v1/pricing/cafe-location mengembalikan informasi lokasi kafe Sangray (17.358855ms)
    ✔ POST /api/v1/pricing/delivery-quote untuk pickup mengembalikan ongkir 0 dan estimasi 15 menit (9.356566ms)
    ✔ POST /api/v1/pricing/delivery-quote untuk alamat di bawah 3 km mengembalikan tipe cafe_courier (16.654267ms)
    ✔ POST /api/v1/pricing/delivery-quote untuk alamat di atas 3 km mengembalikan tipe gosend_estimate (13.113876ms)
    ✔ GET /api/v1/admin/pricing/rules dilindungi guard (401 tanpa token, 200 dengan token) (12.726334ms)
  ✔ HTTP & API Integration (Public & Admin Pricing Endpoints) (517.110451ms)
✔ Pricing Module — Delivery Engine & Single Courier Logistics Tests (524.923847ms)

ℹ tests 17
ℹ suites 7
ℹ pass 17
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2776.929565
```

### B. Output Lint / TypeScript Compiler (`npm run lint`)
```text
> cafe-ordering-api@0.1.0 lint
> tsc --noEmit
(Exit Code 0 — Bebas error typecheck)
```

---

## 4. Status Dokumentasi & Handoff
- `docs/contract/api-specs.md`: Diperbarui dengan spesifikasi lengkap Bagian 6 (Endpoint Modul Pricing & Delivery).
- `docs/project-map.md`: Diperbarui, status modul Pricing & Delivery beralih ke "API & DB Nyata (Terverifikasi)".
- `CHANGELOG.md`: Diperbarui pada bagian `[Unreleased]`.
- `docs/handoff/008-asisten-to-backend-pricing-delivery.md`: Status diubah menjadi `done`.
