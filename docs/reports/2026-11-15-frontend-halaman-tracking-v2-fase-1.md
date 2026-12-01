# Laporan Peran: `role-frontend` — Halaman Tracking V2 (`/v2/tracking`) Fase 1

**Tanggal:** 2026-11-15  
**Peran Pelaksana:** `role-frontend`  
**Status:** Selesai & Terverifikasi Build (`vue-tsc -b && vite build`)

---

## 1. Ringkasan Tugas
Membangun Fase 1 untuk **Halaman Tracking V2 (`/v2/tracking`)** sebagai halaman fokus tanpa bottom navigation, lengkap dengan form pencarian Nomor Pesanan + Token Akses sesuai kontrak backend V1, serta menghubungkan navigasi dari halaman Pesanan V2 (`/v2/pesanan`).

---

## 2. Perubahan yang Dilakukan
1. **Halaman Fokus [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue):**
   - Header sticky V2 dengan tombol Kembali (`handleBack`) dan judul *Lacak Pesanan* (`Sangray • Soreang`).
   - Mode pencarian dengan input **Nomor Pesanan** (`orderNumberInput`) dan **Token Akses** (`tokenInput`), memanggil endpoint `GET /orders/:orderNumber?token=...` via `request` di [client.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/api/client.ts).
   - Auto-fetch via `onMounted` jika query URL berisi `?code=...&t=...` atau `?orderNumber=...&token=...`.
   - Ringkasan hasil sementara (status, nomor pesanan, nama pemesan, total) siap dikembangkan ke detail penuh pada Fase 2.
2. **Registrasi Rute [index.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/router/index.ts):**
   - Menambahkan rute `/v2/tracking` (`name: 'tracking-v2'`).
3. **Penghubungan dari [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue):**
   - Tombol `Cek Kode` diarahkan ke `/v2/tracking`.
   - Tombol `Lihat Status` diarahkan ke `/v2/tracking?code=${activeOrder.orderNumber}`.
4. **Dokumentasi:**
   - Memperbarui [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md).

---

## 3. Verifikasi & Bukti
- **Perintah:** `npm --prefix frontend run build` (`vue-tsc -b && vite build`)
- **Hasil:** Exit code `0`, `✓ 2300 modules transformed.`, `✓ built in 13.34s` (menghasilkan `dist/assets/TrackingV2View-DyqaJvlr.js` `6.76 kB`).
- **Catatan:** Pengujian interaksi langsung dengan backend/browser belum dijalankan pada sesi ini; verifikasi dilakukan via kompilasi TypeScript dan build produksi Vite.
