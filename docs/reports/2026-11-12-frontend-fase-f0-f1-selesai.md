# Laporan: Penyelesaian Fase F-0 & F-1 - Inisialisasi Frontend PWA & Tampilan Menu Gojek-Style

- **Peran:** role-frontend
- **Tanggal:** 2026-11-12
- **Topik:** Pembangunan Mobile Shell PWA, Integrasi API Jam Operasional Real-Time, Navigasi Tab Kategori, Kartu Menu Produk Bergaya Gojek, dan Bottom Sheet Kustomisasi Varian/Addons

---

## 1. Ringkasan Eksekutif
Fase F-0 dan F-1 dari antarmuka pengguna (*Frontend PWA*) Sangray Cafe telah berhasil dibangun dan lulus pengujian kompilasi produksi `vue-tsc -b && vite build`.

Antarmuka ini mematuhi standar desain mobile-first dan doktrin *anti-AI-slop*:
1. **Pola UX Aplikasi Smartphone (Gojek-Inspired):**
   - Menggunakan mobile shell container (`max-w-md mx-auto`) dengan shadow elegan di desktop sehingga selalu tampil proporsional seperti membuka aplikasi mobile asli.
   - Bilah navigasi bawah tetap (*BottomNav*) dengan 3 menu esensial: **Menu**, **Lacak Pesanan**, dan **Portal Admin**.
2. **Kerapian Tipografi & Moneter:**
   - Font resmi: **Plus Jakarta Sans** (Google Fonts).
   - Seluruh angka harga, kuantitas, dan totalan menerapkan kelas CSS `tabular-nums` agar layout tidak bergeser (*zero layout shift*) saat nilai berubah.
3. **Data Nyata & Anti Data Mocking:**
   - Terhubung langsung ke API backend:
     - `GET /api/v1/operations/status`: Menampilkan badge hijau "Buka Sekarang" atau merah "Tutup Sementara" beserta jam buka hari ini sesuai zona waktu `Asia/Jakarta`.
     - `GET /api/v1/catalog?availableOnly=true`: Mengambil kategori dan produk nyata dari PostgreSQL.
4. **Bottom Sheet Kustomisasi Interaktif:**
   - Menekan tombol `+ Tambah` membuka lembar bawah (*bottom sheet*) beranimasi smooth (150-200ms) untuk memilih varian produk (radio), pilihan addon/topping (checkbox), catatan khusus barista, serta kalkulasi harga instan sebelum dimasukkan ke Pinia cart store.
   - Dilengkapi *Floating Cart Bar* yang melayang di atas navigasi bawah saat keranjang berisi item.

---

## 2. Berkas yang Dibuat / Dikonfigurasi
1. [`frontend/package.json`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/package.json) (Vue 3.5, Vite 6.1, Tailwind CSS 3.4, Pinia 3.0, Vue Router 4.5, Lucide Icons)
2. [`frontend/vite.config.ts`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/vite.config.ts) (Proxy `/api` ke backend `http://127.0.0.1:3000`)
3. [`frontend/tailwind.config.js`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/tailwind.config.js) (Palet hijau Sangray `#1B5E3B`, font Plus Jakarta Sans)
4. [`frontend/src/style.css`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/style.css) (Accessibility `:focus-visible` ring, `prefers-reduced-motion`, `tabular-nums`)
5. [`frontend/src/types/index.ts`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/types/index.ts) (Model data TypeScript)
6. [`frontend/src/api/client.ts`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/api/client.ts) (Client request wrapper & formatter rupiah)
7. [`frontend/src/stores/cart.ts`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/cart.ts) (Pinia Cart Store)
8. [`frontend/src/components/BottomNav.vue`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/BottomNav.vue) (Fixed Bottom Navigation)
9. [`frontend/src/views/HomeView.vue`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue) (Halaman Menu Utama & Bottom Sheet Varian)
10. [`frontend/src/views/TrackView.vue`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackView.vue) (Halaman Pelacakan Pesanan Tamu)
11. [`frontend/src/views/AdminView.vue`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminView.vue) (Halaman Portal Admin & Login)
12. [`frontend/src/App.vue`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/App.vue) & [`frontend/src/main.ts`](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/main.ts)

---

## 3. Bukti Verifikasi

### A. Output Build Frontend (`cd frontend && npm run build`)
```text
> sangray-cafe-pwa@0.1.0 build
> vue-tsc -b && vite build

vite v6.4.6 building for production...
✓ 1605 modules transformed.
dist/index.html                   1.10 kB │ gzip:  0.60 kB
dist/assets/index-MHFVivuy.css   20.86 kB │ gzip:  4.46 kB
dist/assets/index-D-NudM6g.js   133.64 kB │ gzip: 49.13 kB
✓ built in 5.29s (Exit Code 0)
```

### B. Output Pengujian Backend (`npm test`)
```text
ℹ tests 30
ℹ suites 13
ℹ pass 30
ℹ fail 0
ℹ duration_ms 6342.148903 (Exit Code 0)
```

---

## 4. Tahap Selanjutnya (Fase F-2 & F-3)
- Membangun **Halaman Checkout PWA (Fase F-3)**:
  - Form input data tamu (Nama & Nomor Telepon Indonesia).
  - Pilihan 3 Opsi Pengiriman: Kurir Kafe, GoSend Instan, dan Pickup Mandiri.
  - Tampilan *Warning Banner* otomatis jika kurir kafe sedang di jalan (+20 mnt bolak-balik) dan rekomendasi beralih ke GoSend.
  - Penegakan metode pembayaran: COD otomatis non-aktif jika total belanja di atas Rp 50.000.
  - Input kupon promo / voucher.
  - Integrasi dengan `POST /api/v1/checkout` menggunakan header `Idempotency-Key`.
