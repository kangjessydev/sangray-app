# Laporan Penyelesaian: role-frontend — Micro-Polish Aksesibilitas UI & Rincian Ongkir Admin

**Tanggal:** 2026-11-14  
**Pelaksana:** role-frontend (KruAI Team)  
**Status:** Selesai (Completed & Verified)  
**Dasar Pengerjaan:** Handoff 015 ([015-inspektur-to-frontend-polish-ui-dan-rincian-ongkir.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/015-inspektur-to-frontend-polish-ui-dan-rincian-ongkir.md))

---

## 1. Rincian Perubahan Kode

1. **Aksesibilitas Banner Promo Hero ([HomeView.vue:331-337](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L331-L337)):**
   - Menambahkan atribut semantik tombol interaktif: `role="button"`, `tabindex="0"`, penangan keyboard `@keydown.enter="handleBannerClick"`, `@keydown.space.prevent="handleBannerClick"`.
   - Menambahkan cincin fokus kontras tinggi saat navigasi keyboard: `focus-visible:ring-2 focus-visible:ring-sangray-700 focus-visible:outline-none`.
2. **Aksesibilitas Kartu Produk Beranda ([HomeView.vue:472](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L472) & [HomeView.vue:575](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L575)):**
   - Menyematkan `role="button" tabindex="0" @keydown.enter="openProductModal(prod)"` dan `focus-visible:ring-2 focus-visible:ring-sangray-700 focus-visible:outline-none` pada seluruh kartu menu baik pada Mode List maupun Mode Grid.
3. **Penyeragaman Tipografi Moneter `tabular-nums` ([HomeView.vue:539](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L539) & [HomeView.vue:835](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L835)):**
   - Menambahkan kelas `tabular-nums` pada badge `[ Hemat Rp X ]` di daftar menu dan modal detail produk agar lebar digit tetap stabil dan rapi.
4. **Visibilitas Subsidi Ongkir Pesanan Admin ([AdminOrderDetailView.vue:626-635](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailView.vue#L626-L635)):**
   - Menghadirkan baris tampilan eksplisit untuk subsidi ongkir (`order.deliveryDiscount`) lengkap dengan ikon `<Bike />` dan nominal diskon hijau kontras, sehingga barista/kasir dapat melihat rincian potongan pengantaran (misal kupon `GRATISONGKIR`) secara transparan selaras dengan tampilan checkout pelanggan.

---

## 2. Bukti Verifikasi Mutu
- **Kompilasi Frontend (`cd frontend && npm run build`):**
  - `vue-tsc -b && vite build` sukses 100% tanpa error TypeScript (durasi: 13.54 detik).
  - Output bundle produksi: `dist/assets/index-Bwqk-qzY.js` dan `dist/assets/AdminOrderDetailView-BwuPSlNf.js`.
- **Pengujian Backend:** Tidak ada backend code yang disentuh, seluruh 47 tes tetap utuh dan valid.
