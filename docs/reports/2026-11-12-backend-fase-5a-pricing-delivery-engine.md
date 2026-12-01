# Laporan: role-backend — Fase 5A: DTO & Calculation Engine Modul Pricing & Delivery

- **Tanggal:** 2026-11-12
- **Brief/handoff terkait:** `docs/handoff/008-asisten-to-backend-pricing-delivery.md` (Fase 5A selesai, lanjut ke Fase 5B)
- **Mode:** normal

## Ringkasan
Fase 5A (DTO & Calculation Engine Modul Pricing & Delivery) telah selesai diimplementasikan sesuai batas Phase-Gating (2 berkas kode baru). Modul ini menyediakan kalkulasi jarak garis lurus (*Haversine Formula*) dari titik fisik Kafe Sangray di Soreang Bandung, penentuan otomatis kurir kafe ($\le$ 3.000m) vs estimasi GoSend ($>$ 3.000m), perhitungan ongkir berbasis aturan aktif PostgreSQL dengan pembulatan kelipatan nominal rupiah, serta penyesuaian waktu antrean (*queue ETA buffer*) saat owner/kurir tunggal sedang mengantar pesanan lain.

## Yang dikerjakan
1. **Pembuatan [`src/modules/pricing/pricing.dto.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.dto.ts):**
   - Skema validasi Zod `deliveryQuoteSchema` (`orderType`: `'delivery' | 'pickup'`, `latitude`, `longitude` dengan refinement wajib koordinat jika delivery).
   - Skema validasi `createDeliveryZoneSchema` dan `createPricingRuleSchema` (mencegah desimal float pada tarif rupiah via `nonNegativeBigInt`).
2. **Pembuatan [`src/modules/pricing/pricing.service.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.service.ts):**
   - Titik koordinat Kafe Sangray: `-7.027892859620936, 107.54536381349256` (Jl. Sukaramai Cingcin, Soreang).
   - Fungsi presisi `calculateHaversineDistance()` dalam satuan meter.
   - Lifecycle hook `onModuleInit()`: Auto-seed tarif dasar jika tabel `delivery_pricing_rules` kosong (`cafe_courier`: Rp5.000 dasar + Rp2.500/km berikutnya, batas 3 km; `gosend_estimate`: Rp12.000 dasar + Rp3.000/km berikutnya).
   - Metode `calculateQuote()`:
     - Penanganan otomatis `orderType = 'pickup'` (ongkir Rp0, estimasi penyiapan 15 menit).
     - Penentuan otomatis `cafe_courier` vs `gosend_estimate`.
     - Perhitungan jarak rute jalan raya (`estimatedRoadDistanceM = straightLine * distanceMultiplier`).
     - Perhitungan ongkir + batas `minimumFee` + pembulatan ke kelipatan `roundingIncrement` (Rp1.000).
     - Perhitungan antrean kurir tunggal: Query ke tabel `deliveries` untuk menghitung pengantaran kurir internal yang sedang jalan (`activeCourierCount`), menambahkan buffer bolak-balik (+20 menit per pengantaran aktif) ke estimasi total waktu pelanggan berikutnya.
3. **Verifikasi:**
   - `npm run lint` ➔ exit code 0.
   - `npm run build` ➔ exit code 0.
   - `npm test` ➔ 7/7 tests passing.

## Checklist SOP (peran penulis kode)
- [x] Phase-Gating dipatuhi: Hanya 2 berkas kode baru (`pricing.dto.ts` dan `pricing.service.ts`).
- [x] Zero Float pada Rupiah: Menggunakan `bigint` dan `BigInt()` untuk seluruh kalkulasi moneter.
- [x] Business Rule Compliance: Mematuhi batas radius 3.000 meter dan kebijakan kurir tunggal (ADR-006).

## Perubahan
- File baru:
  - `src/modules/pricing/pricing.dto.ts`
  - `src/modules/pricing/pricing.service.ts`
- File dokumen diubah:
  - `CHANGELOG.md`

## Belum terverifikasi
- Endpoint HTTP controller, registrasi modul ke `AppModule`, dan tes otomatis end-to-end (dijadwalkan di Fase 5B).

## Log Penyimpangan
| Langkah/pertanyaan tambahan | Alasan | Disetujui user? |
|---|---|---|
| Tidak ada penyimpangan | - | - |

## Handoff yang dibuat
- Melanjutkan tiket [008-asisten-to-backend-pricing-delivery.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/008-asisten-to-backend-pricing-delivery.md) ke **Fase 5B**.

## Rangkuman sesi
Fase 5A tuntas dengan build dan seluruh pengujian otomatis hijau. Siap masuk ke Fase 5B.
