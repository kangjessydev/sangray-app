---
id: 080-asisten-to-frontend-phase6-eta-inline-rating-and-scheduled
from: role-asisten
to: role-frontend
status: open
date: 2026-11-20
---

# Handoff 080: Fase 6 — Blok ETA di Tracking, Rating Bintang Inline, & Filter Terjadwal di Pesanan

## Konteks
Setelah standarisasi istilah & refactor helper di Fase 3–5, di Fase 6 ini kita menerapkan 3 peningkatan UX terukur ala GoFood yang cocok dengan arsitektur Sangray (single-store + non-login).

## Ruang Lingkup (3 File)

### 1. `frontend/src/components/v2/V2OrderReviewModal.vue`
- Tambahkan prop opsional `initialRating?: number`.
- Saat modal dibuka untuk order yang belum memiliki ulasan tersimpan (`!saved`), inisialisasi `rating.value = props.initialRating && props.initialRating >= 1 && props.initialRating <= 5 ? props.initialRating : 0`.

### 2. `frontend/src/views/TrackingV2View.vue`
- **Blok ETA Menonjol di Kartu Status Atas:**
  - Saat pesanan masih aktif (`orderData.status !== 'completed' && orderData.status !== 'cancelled'`), tampilkan pill/blok ETA yang jelas di bagian atas kartu status menggunakan `getV2OrderEtaText(orderData)` (menampilkan `prepEstimateMinutes` dari Admin bila tersedia, jadwal slot Pre-Order bila `scheduled`, atau estimasi default sesuai `orderType` `pickup` vs `delivery`).
  - Pakai `tabular-nums`, desain konsisten Sangray V2 (high-contrast, bersih, tidak menambah *visual noise*).

### 3. `frontend/src/views/OrdersV2View.vue`
- **Rating Bintang Inline (`1–5`) pada Kartu Riwayat (`completed`):**
  - Pada kartu pesanan selesai yang **belum diulas**: tambahkan bar interaktif di bagian bawah kartu bertuliskan *"Ditunggu ratingnya!"* + **5 tombol bintang** (`1..5`, minimal `44px` touch target atau area nyaman disentuh + `aria-label`). Tap bintang ke-`N` langsung membuka `<V2OrderReviewModal>` dengan `:initial-rating="N"`.
  - Pada kartu pesanan selesai yang **sudah diulas**: tampilkan badge `★ X.0 • Diulas` beserta ringkasan `tags` (jika ada) dan potongan `comment` (jika ada).
- **Filter `Terjadwal` & Slot Waktu di Tab `Sedang Berjalan`:**
  - Tambahkan pill filter ringkas (`Semua` vs `Terjadwal`) di atas daftar pesanan aktif bila ada pesanan aktif (atau selalu tampil rapi di sub-header tab *Sedang Berjalan*):
    - `Terjadwal` memfilter pesanan yang `deliveryTimingType === 'scheduled'` atau `isPreorder === true` atau memiliki `deliverySlotStart`.
  - Pada kartu pesanan terjadwal/pre-order, tampilkan rentang jam slot (`deliverySlotStart–deliverySlotEnd`) dengan jelas bersama badge `Terjadwal`.

## Verifikasi Fase 6
- Jalankan `npm run build` di `frontend/` dan pastikan exit code `0`.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-20-frontend-phase6-ux-enhancements.md`.
