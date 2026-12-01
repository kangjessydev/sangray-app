# Handoff 015: role-inspektur → role-frontend

- **Dari:** role-inspektur   **Untuk:** role-frontend
- **Tanggal:** 2026-11-14
- **Status:** done
- **Prioritas:** sedang

## Masalah / kebutuhan
Berdasarkan hasil audit independen Fase 1 s/d 4, ditemukan 4 titik mikro-penyempurnaan (*micro-polish*) antarmuka pengguna untuk mematuhi standar aksesibilitas keyboard (WCAG 2.1 AA / Vercel Web Interface Guidelines) dan keselarasan transparansi rincian pengantaran antara alur checkout pelanggan dengan halaman detail pesanan admin.

## Bukti
1. [HomeView.vue:331-335](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L331-L335): Elemen banner promo hero menggunakan `<div @click="handleBannerClick">` tanpa penanda semantik tombol atau penangan tombol Enter/Spasi.
2. [HomeView.vue:471-473](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L471-L473) & [HomeView.vue:571-573](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L571-L573): Kartu produk mode List & Grid belum memiliki `role="button"` dan `tabindex="0"`.
3. [HomeView.vue:534-537](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L534-L537) & [HomeView.vue:827-830](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L827-L830): Badge `Hemat Rp X` belum memiliki kelas `tabular-nums`.
4. [AdminOrderDetailView.vue:626-629](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailView.vue#L626-L629): Rincian pembayaran di admin belum menampilkan baris `deliveryDiscount` (Subsidi Ongkir) jika pesanan menggunakan kupon bebas ongkir (`GRATISONGKIR`).

## Tindakan yang disarankan
1. **HomeView.vue (Banner Hero & Kartu):**
   - Tambahkan `role="button" tabindex="0" @keydown.enter="handleBannerClick" @keydown.space.prevent="handleBannerClick"` pada Banner Hero.
   - Tambahkan `role="button" tabindex="0" @keydown.enter="openProductModal(prod)"` pada kartu produk List & Grid.
2. **HomeView.vue (Badge Hemat):**
   - Tambahkan kelas `tabular-nums` pada span teks `Hemat {{ formatRupiah(...) }}`.
3. **AdminOrderDetailView.vue (Rincian Ongkir):**
   - Tambahkan baris tampilan `deliveryDiscount` pada bagian Rincian Pembayaran:
     ```html
     <div v-if="BigInt(order.deliveryDiscount || 0) > 0n" class="flex items-center justify-between text-emerald-700 font-bold">
       <span>Subsidi Ongkir (Kupon)</span>
       <span class="tabular-nums">-{{ formatRupiah(order.deliveryDiscount) }}</span>
     </div>
     ```

## Di luar cakupan
- Mengubah logika bisnis backend, controller, repository, atau skema database (backend & DB sudah 100% valid dan lolos 47 tes).
- Mengubah gaya desain visual atau tata letak dasar yang sudah disepakati.

## Kriteria selesai
- Navigasi keyboard (Tab + Enter) dapat membuka detail modal dari Banner Hero maupun kartu produk di beranda.
- Angka pada badge `Hemat Rp X` terformat dengan `tabular-nums`.
- Detail pesanan admin di [AdminOrderDetailView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailView.vue) menampilkan subsidi ongkir secara transparan jika ada kupon pengantaran yang dipakai.
- `cd frontend && npm run build` tetap lulus 100% tanpa error.

## Disetujui user
ya
