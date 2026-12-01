# Laporan Sesi Asisten: Penguncian ADR-014 & Rencana Fase Kerja ADR-013/ADR-014

- **Peran:** `role-asisten`
- **Tanggal:** `2026-11-25`
- **Profil Risiko:** `ketat` (sesuai `docs/project-brief.md` & ADR-003)

## Ringkasan Sesi
1. **Pemulihan Konteks Lintas Sesi:** Membaca ulang seluruh dokumen permanen di disk (`docs/project-brief.md`, `docs/decisions.md` hingga ADR-013, `docs/project-map.md`, `docs/glossary.md`, `docs/conventions.md`, `CHANGELOG.md`, dan laporan riset `docs/reports/2026-11-25-research-pricing-shipping-payment.md`) serta menyambungkan 3 keputusan terakhir untuk ADR-014 dari percakapan sebelumnya.
2. **Penguncian ADR-014 ([decisions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/decisions.md#L97-L113)):**
   - **Infrastruktur Web Push:** Web Push VAPID mandiri (`web-push` di NestJS + Service Worker PWA, gratis tanpa pihak ketiga, subscription di PostgreSQL).
   - **Cara Broadcast Promo & Info:** Hybrid — centang opsional *"Kirim Notifikasi"* pada form Promo/Banner + menu Broadcast Manual khusus Admin (kategori Promo/Info dengan opsi Pin).
   - **Notifikasi Pelanggan & Staf:** Guest memiliki ikon lonceng 2 tab (**Promo** & **Info**) dengan filter `firstSeenAt` + Pin & tombol opt-in ramah (syarat iOS 16.4+ PWA & Android); Admin & Kurir khusus notifikasi transaksi.
   - **Urutan Eksekusi:** Gelombang 1 menyelesaikan **ADR-013** penuh (Fase 1A–1D), baru dilanjutkan Gelombang 2 untuk **ADR-014** (Fase 2A–2D).
3. **Persetujuan Rencana Fase & Handoff:**
   - User menyetujui Rencana Pembagian Fase (*Phase-Gating Plan*) untuk Gelombang 1 (ADR-013) dan Gelombang 2 (ADR-014).
   - Membuat tiket handoff pertama untuk Fase 1A: [099-asisten-to-database-adr013-shipping-payment-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/099-asisten-to-database-adr013-shipping-payment-schema.md).

## Checklist Protokol
- [x] Membaca dokumen proyek & `CHANGELOG.md` sebelum menyusun rencana.
- [x] Tidak mengubah satu baris pun kode aplikasi (`src/` atau `frontend/src/`).
- [x] Menunggu persetujuan eksplisit user sebelum menulis handoff.
- [x] Mencatat keputusan permanen ke `docs/decisions.md` (ADR-014).
- [x] Menulis brief handoff lengkap dengan bagian **Di luar cakupan** & **Kriteria selesai**.

## Handoff yang Dibuat
- [099-asisten-to-database-adr013-shipping-payment-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/099-asisten-to-database-adr013-shipping-payment-schema.md) → tujuan: `/role-database`.
