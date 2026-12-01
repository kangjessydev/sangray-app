---
id: 076-asisten-to-frontend-home-banner-carousel
from: role-asisten
to: role-frontend
status: open
date: 2026-11-20
---

# Handoff 076: Banner Carousel di Beranda Customer V2 (ala GoFood)

## Konteks
User menyetujui penambahan **Banner Carousel** di Beranda Customer V2 (`HomeV2View.vue`) agar halaman depan terasa hidup dan informatif seperti GoFood, dengan tetap mempertahankan desain editorial Sangray (`#0F3822` forest green, `#F4F7F4` background, `rounded-2xl`/`3xl`, `tabular-nums`, mikro-interaksi 120–250ms).

## Ruang Lingkup (2 File)

### 1. `frontend/src/components/v2/V2HomeBannerCarousel.vue` (Baru)
- Komponen carousel banner horizontal dengan CSS `scroll-snap` (`snap-x snap-mandatory`) + tombol/dot indicator aktif di bawahnya.
- Tinggi proporsional mobile (`h-[144px]` atau `aspect-[16/7]`), nyaman untuk swipe sentuh maupun klik di desktop (sertakan dukungan geser/klik dot indicator).
- Auto-advance opsional (misal setiap 5 detik) yang:
  - Berhenti sementara saat pointer/touch sedang berinteraksi.
  - Menghormati `@media (prefers-reduced-motion: reduce)` (nonaktifkan auto-slide jika reduced motion aktif).
- **3 Slide Actionable (link valid ke rute V2 yang sudah ada, tanpa broken image URL):**
  1. **Promo Spesial:** Badge *"Promo Hari Ini"*, judul *"Ngopi Pagi Lebih Hemat"*, subjudul *"Cek voucher diskon produk & gratis ongkir."*, CTA `"Lihat Promo"` -> `/v2/promo`.
  2. **Signature Menu:** Badge *"Signature Sangray"*, judul *"Racikan Khas Soreang"*, subjudul *"Espresso, Aren Latte, hingga manual brew segar."*, CTA `"Jelajahi Menu"` -> `/v2/menu`.
  3. **Pre-Order / Pesan Awal:** Badge *"Tanpa Antre"*, judul *"Jadwalkan Pesananmu"*, subjudul *"Pesan lebih awal untuk jam santai atau acara."*, CTA `"Atur Jadwal"` -> `/v2/preorder`.
- Styling kartu banner: palet kontras tinggi (forest green `#0F3822`, warm espresso `#2A2018`, sage/emerald `#1A4B31`), ornamen geometris halus/ikon Lucide beresolusi tajam (hindari URL gambar eksternal yang bisa broken), teks terbaca jelas, dan `aria-label` aksesibel.

### 2. `frontend/src/views/HomeV2View.vue`
- Impor dan pasang `<V2HomeBannerCarousel />` di posisi strategis di atas atau tepat di bawah section **Voucher Tersedia** (rekomendasi: tepat di atas section **Voucher Tersedia** setelah kartu lokasi/tipe order, dengan jarak `mt-3 px-4` yang konsisten).
- Pastikan tidak merusak tata letak scroll maupun ruang bawah untuk `V2FloatingCartBar` dan `V2FloatingOrderBar`.

## Kriteria Selesai
- Carousel responsif, swipeable, dot indicator sinkron dengan posisi scroll, dan klik setiap banner menavigasi ke rute V2 yang benar (`/v2/promo`, `/v2/menu`, `/v2/preorder`).
- Jalankan `npm run build` di `frontend/` dan pastikan exit code `0`.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-20-frontend-home-banner-carousel.md`.
