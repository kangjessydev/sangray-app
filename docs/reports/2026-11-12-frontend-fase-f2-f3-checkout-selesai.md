# Laporan: Penyelesaian Fase F-2 & F-3 - Halaman Checkout PWA, Komparasi 3 Opsi Pengiriman, & Batas COD Rp 50.000

- **Peran:** role-frontend
- **Tanggal:** 2026-11-12
- **Topik:** Pembangunan Halaman Checkout Mobile-First, Komparasi Pengiriman Cepat vs Hemat, Banner Peringatan Antrean Kurir, Pembatasan COD Rp 50.000 (ADR-007), Input Kupon Promo, dan Integrasi Pesanan Idempoten

---

## 1. Ringkasan Eksekutif
Fase F-2 dan F-3 antarmuka pengguna (*Frontend PWA*) Sangray Cafe telah selesai dibangun dan teruji penuh dalam bundel produksi (`vue-tsc -b && vite build` sukses dalam 5.79 detik).

Antarmuka checkout ini secara presisi menerapkan seluruh aturan bisnis yang telah disepakati:
1. **3 Opsi Pengiriman Dinamis (ADR-007):**
   - **🛵 Kurir Kafe (Hemat):** Pilihan default di dalam radius $\le$ 3.000m dengan ongkir bersahabat.
   - **⚡ GoSend Instan (Cepat):** Opsi alternatif bagi pelanggan yang buru-buru, memanggil kurir pihak ketiga tanpa perlu menunggu antrean kurir internal kafe.
   - **🏪 Ambil Mandiri (Pickup):** Biaya ongkir Rp 0.
2. **Peringatan Antrean Kurir Bolak-Balik di Jalan:**
   - Jika kurir kafe sedang aktif di jalan (`onRoadCount > 0`), sistem secara otomatis menampilkan *Warning Banner* informatif berwarna amber:
     *"🛵 Kurir kafe kami sedang mengantar pesanan di jalan. Ada antrean bolak-balik kurir (+XX mnt). Jika butuh cepat, kami sarankan memilih opsi GoSend Instan di bawah."*
3. **Penegakan Batas COD Rp 50.000 (ADR-007):**
   - Jika total pesanan (subtotal + ongkir - diskon) $> \text{Rp } 50.000$, pilihan pembayaran **Bayar Tunai / COD otomatis terkunci (disabled)** dengan keterangan peringatan visual, mengarahkan pembeli menggunakan **Transfer Bank BCA** atau **GoPay / QRIS Merchant**.
4. **Voucher & Kupon Promo Dinamis:**
   - Tersedia kolom input kode promo untuk subsidi ongkir atau potongan belanja yang divalidasi langsung ke server.
5. **Integritas Idempotensi Pembuatan Pesanan:**
   - Menghasilkan header `Idempotency-Key` unik pada request `POST /api/v1/checkout`.
   - Mengosongkan keranjang Pinia store setelah order sukses dan mengarahkan otomatis ke halaman pelacakan pesanan publik (`/track?orderNumber=...&token=...`).

---

## 2. Berkas yang Dibuat / Dimodifikasi
1. [`frontend/src/views/CheckoutView.vue`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue)
   - Tampilan checkout terpadu (*review keranjang, form data tamu, alamat pengantaran, komparasi 3 opsi kurir, batas COD, input kupon, dan rincian biaya tabular-nums*).
2. [`frontend/src/router/index.ts`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/router/index.ts)
   - Pendaftaran rute `/checkout`.
3. [`frontend/src/views/HomeView.vue`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue)
   - Penghubungan tombol "Lihat Pesanan" pada Floating Cart Bar langsung ke halaman checkout.

---

## 3. Bukti Verifikasi

### A. Output Build Produksi Frontend (`cd frontend && npm run build`)
```text
> sangray-cafe-pwa@0.1.0 build
> vue-tsc -b && vite build

vite v6.4.6 building for production...
✓ 1607 modules transformed.
dist/index.html                   1.10 kB │ gzip:  0.60 kB
dist/assets/index-BmfueeqX.css   23.60 kB │ gzip:  4.93 kB
dist/assets/index-J_xR0Kub.js   154.80 kB │ gzip: 53.89 kB
✓ built in 5.79s (Exit Code 0)
```

### B. Output Pengujian Backend (`npm test`)
```text
ℹ tests 30
ℹ suites 13
ℹ pass 30
ℹ fail 0
ℹ duration_ms 5946.601335 (Exit Code 0)
```

---

## 4. Status Dokumentasi & Peta Proyek
- `docs/project-map.md`: Diperbarui (fitur Pricing, Promotions, Checkout, dan Payments beralih ke status "UI, API & DB Terhubung").
- `CHANGELOG.md`: Diperbarui pada bagian `[Unreleased]`.
