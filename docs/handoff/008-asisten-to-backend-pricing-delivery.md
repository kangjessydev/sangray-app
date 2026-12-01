# Handoff 008: asisten → backend (Fase 5: Modul Pricing & Delivery Calculation)

- **Dari:** role-asisten   **Untuk:** role-backend
- **Tanggal:** 2026-11-12
- **Status:** done
- **Prioritas:** tinggi

## Tujuan
Membangun modul kalkulasi biaya pengiriman (*Pricing & Delivery*), pemilihan otomatis metode antar (`cafe_courier` vs `gosend_estimate`), serta estimasi waktu pengantaran dengan mempertimbangkan antrean kurir tunggal.

## Parameter Bisnis Terkonfirmasi (User 2026-11-12)
- **Koordinat Kafe:** `-7.027892859620936, 107.54536381349256` (Jl. Sukaramai no.111 Cingcin, Soreang, Bandung).
- **Radius Kurir Kafe:** Maksimal 3.000 meter (3 km garis lurus — menjangkau hingga Kecamatan Katapang).
- **Di Luar Radius 3 km:** Memilih otomatis estimasi GoSend (`gosend_estimate`).
- **Kurir Tunggal (Owner):** Perhitungan estimasi waktu pengantaran (*delivery ETA*) wajib memperhitungkan pesanan kurir kafe yang sedang aktif/berjalan di database (`deliveries.status in ('assigned', 'picked_up', 'delivering')`) sebagai buffer waktu bolak-balik.

## Yang Diminta (Phase-Gating Plan)

### Fase 5A (DTO, Kalkulator Jarak Haversine, & Delivery Estimator Engine):
1. Skema validasi Zod untuk quote pengiriman (`latitude`, `longitude`, `orderType`: `'delivery' | 'pickup'`).
2. Implementasi fungsi perhitungan jarak garis lurus (*Haversine Formula*) dari koordinat kafe.
3. Query aturan tarif pengiriman aktif dari tabel `delivery_pricing_rules` dan `delivery_zones`.
4. Perhitungan ongkir:
   - Jika jarak $\le$ 3.000m ➔ pilih `cafe_courier`.
   - Jika jarak $>$ 3.000m ➔ pilih `gosend_estimate` (berdasarkan `price_per_km` dan faktor pengali jarak jalan raya `distance_multiplier`).
   - Pembulatan ke nominal kelipatan (`rounding_increment`, mis. 1.000 rupiah).
5. Kalkulasi estimasi waktu antar kurir tunggal:
   - Estimasi dasar (misal 15 menit waktu tempuh dasar).
   - Ditambah antrean aktif jika saat ini kurir sedang dalam status `delivering`.

### Fase 5B (HTTP Endpoints, Auto-seed Aturan Tarif Awal, & Automated Tests):
1. Endpoint `POST /api/v1/pricing/delivery-quote` (Publik).
2. Endpoint Admin untuk manajemen `delivery_pricing_rules` dan `delivery_zones` (diproteksi `AdminAuthGuard`).
3. Auto-seed aturan tarif awal jika tabel masih kosong.
4. Pengujian otomatis (`npm test`) yang memverifikasi:
   - Penentuan `cafe_courier` untuk lokasi dalam radius 3 km (misal: Katapang/Cingcin).
   - Penentuan `gosend_estimate` untuk lokasi di luar 3 km.
   - Penolakan koordinat tidak valid (latitude bukan -90 s/d 90).
   - Serialisasi nominal ongkir `bigint` sebagai string desimal.

## Di Luar Cakupan
- Transaksi checkout dan pembuatan pesanan (Fase 6).
- Integrasi API GoSend pihak ketiga (sesuai `prompt.md`, GoSend hanya berupa estimasi berbasis formula).

## Kriteria Selesai
- `npm run lint` dan `npm run build` sukses.
- Endpoint `POST /api/v1/pricing/delivery-quote` mengembalikan detail metode, jarak, estimasi ongkir, dan estimasi waktu.
- Seluruh pengujian otomatis lulus 100%.

## Disetujui User
ya (2026-11-12)
