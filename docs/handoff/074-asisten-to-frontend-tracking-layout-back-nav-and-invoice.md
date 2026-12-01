---
id: 074-asisten-to-frontend-tracking-layout-back-nav-and-invoice
from: role-asisten
to: role-frontend
status: open
date: 2026-11-20
---

# Handoff 074: Rapikan Layout Header Tracking, Fix Navigasi Back, & Polish Akses Invoice

## Konteks & Keputusan User
Berdasarkan pengujian user langsung pada halaman Tracking dan alur Pembayaran -> Tracking:
1. **Layout Header Kartu & Topbar di `TrackingV2View.vue`:**
   - Saat ini badge status (`Menunggu Verifikasi Kasir`) + tanggal (`Dipesan 20 Nov 2026, 17.20 WIB`) berada di kolom kiri yang sempit di sebelah pill `#SG-...`, sehingga badge dan tanggal terpotong 2 baris.
   - **Perbaikan:**
     - Pindahkan **badge status pill** ke **Topbar sebelah kanan** (dengan `whitespace-nowrap`, `shrink-0`) agar selalu terlihat saat scroll dan tidak memakan ruang kartu atas.
     - Di dalam kartu atas: tampilkan nomor pesanan `#SG-...` + tombol copy dan tanggal `Dipesan ... WIB` dengan ruang yang lega (1 baris penuh, tidak patah sempit).
     - Rapikan teks log aktivitas di bawah stepper ketika bukti bayar sudah dikirim (`awaiting_payment` dengan status verifikasi kasir / `placed`): jangan tampilkan *"Pesanan dibuat, menunggu pembayaran pelanggan."* jika pembayaran sudah dikirim; tampilkan *"Bukti pembayaran dikirim, menunggu verifikasi kasir."*

2. **Fix Navigasi Tombol Back (Hilangkan Loop ke Halaman Bayar):**
   - **`PaymentV2View.vue`:**
     - Saat user klik **"Sudah Bayar"** (submit konfirmasi/bukti bayar), gunakan **`router.replace(...)`** (bukan `router.push(...)`) saat mengarahkan ke `/v2/tracking/:id` agar halaman Pembayaran terhapus dari riwayat browser.
     - Tombol **Back** di topbar `PaymentV2View.vue`: **jangan** pakai `router.back()` ke `/v2/checkout` (karena keranjang sudah kosong / berisiko order ganda). Arahkan langsung ke **`/v2`** (Beranda) — tagihan tetap tersimpan aman di `/v2/pesanan` sebagai `Menunggu Pembayaran`.
   - **`TrackingV2View.vue`:**
     - Tombol **Back** di topbar: arahkan ke **`/v2`** (Beranda), atau jika user sebelumnya datang dari `/v2/pesanan` (`window.history.state?.back` mengandung `/v2/pesanan` atau `/v2/orders`), kembali ke `/v2/pesanan`. Jangan pernah kembali ke `/v2/pembayaran`.

3. **Polish Tombol Back & Status di `InvoiceV2View.vue`:**
   - Pastikan tombol Back di header `InvoiceV2View.vue` mengembalikan user ke halaman pemanggil (`Tracking` / `Pesanan`) bila datang dari sana (`router.back()` jika `history.state?.back` bukan `/v2/checkout` atau `/v2/pembayaran`, fallback ke `/v2/pesanan` atau `/v2`), sedangkan tombol CTA bawah tetap bisa menuju Beranda (`/v2`).

## Berkas Target (3 File)
1. `frontend/src/views/TrackingV2View.vue`
2. `frontend/src/views/PaymentV2View.vue`
3. `frontend/src/views/InvoiceV2View.vue`

## Kriteria Selesai
- Tidak ada teks badge/tanggal terpotong 2 baris sempit di mobile viewport (`max-w-md`).
- Alur `Checkout -> Pembayaran -> Klik Sudah Bayar -> Tracking -> Back` langsung kembali ke Beranda (`/v2`), tidak pernah balik ke halaman Pembayaran.
- Alur `Pembayaran -> Back` langsung ke Beranda (`/v2`), bukan ke Checkout.
- Jalankan `npm run build` di `frontend/` dan pastikan exit code `0`.
- Perbarui `CHANGELOG.md` dan tulis laporan ke `docs/reports/2026-11-20-frontend-tracking-layout-and-back-nav.md`.
