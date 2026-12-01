# Laporan Pengerjaan `role-frontend`: Banner Carousel Beranda Customer V2

- **Tanggal:** 2026-11-20
- **Peran:** `role-frontend`
- **Referensi Handoff:** [076-asisten-to-frontend-home-banner-carousel.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/076-asisten-to-frontend-home-banner-carousel.md)
- **Status:** Selesai & Terverifikasi Build

## Ringkasan Perubahan

1. **Komponen Baru — [V2HomeBannerCarousel.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2HomeBannerCarousel.vue)**
   - Mengimplementasikan carousel horizontal berbasis CSS `scroll-snap` (`snap-x snap-mandatory`, `overflow-x-auto no-scrollbar`) dengan tinggi tetap `h-[144px]` (`rounded-2xl`) agar bebas *layout shift* (Zero CLS).
   - **3 Slide Actionable** menggunakan `<RouterLink>` semantik dengan palet kontras tinggi dan ikon Lucide (`Ticket`, `Coffee`, `CalendarClock`) serta ornamen geometris halus (tanpa URL gambar eksternal):
     1. *Promo Hari Ini* — *"Ngopi Pagi Lebih Hemat"* (`Lihat Promo` -> `/v2/promo`, tema `#0F3822`).
     2. *Signature Sangray* — *"Racikan Khas Soreang"* (`Jelajahi Menu` -> `/v2/menu`, tema `#2A2018`).
     3. *Tanpa Antre* — *"Jadwalkan Pesananmu"* (`Atur Jadwal` -> `/v2/preorder`, tema `#1A4B31`).
   - **Dot Indicator Sinkron:** Terhubung ke event `@scroll.passive` (via `requestAnimationFrame`) untuk menyinkronkan posisi slide aktif, serta tombol `role="tab"` untuk melompat ke slide tertentu.
   - **Auto-Advance 5 Detik & A11y:** Otomatis berpindah tiap `5000ms`, berhenti sementara saat interaksi pointer/touch/mouse atau tab tidak aktif, serta menonaktifkan auto-slide & transisi saat `@media (prefers-reduced-motion: reduce)` aktif. Fokus keyboard menggunakan `:focus-visible` ring.

2. **Integrasi Beranda — [HomeV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeV2View.vue)**
   - Mengimpor `V2HomeBannerCarousel` (baris 21) dan memasangnya pada posisi tepat di atas section **Voucher Tersedia** setelah kartu member/lokasi dengan jarak `mt-3 px-4` (baris 190).
   - Tidak mengubah tata letak scroll maupun ruang bawah (`pb-36`) untuk `V2FloatingCartBar` dan `V2FloatingOrderBar`.

3. **Pembaruan Jejak Perubahan — [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md)**
   - Menambahkan entri pada bagian `[Unreleased]` -> `### Ditambahkan`.

## Bukti Verifikasi

- Perintah: `cd frontend && npm run build` (`vue-tsc -b && vite build`)
- Hasil: **Exit code 0** (`✓ 2366 modules transformed.`, `✓ built in 20.09s`, termasuk bundle `HomeV2View-C_l9wVHX.js`).
