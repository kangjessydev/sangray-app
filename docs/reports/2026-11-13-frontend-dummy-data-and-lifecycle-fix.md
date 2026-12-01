# Laporan Eksekusi: Penyediaan Data Dummy Realistis & Perbaikan Lifecycle Tab

- **Tanggal:** 2026-11-13
- **Peran:** `role-frontend`, `role-mobile`, `role-asisten`
- **Topik:** Penyediaan data dummy dan live delivery orders, serta perbaikan pemanggilan data pada siklus hidup `onMounted` dan `handleLogin`.
- **Status:** Selesai & Terverifikasi (Build 0 Error, 30/30 Tests Pass).

---

## 1. Masalah yang Teridentifikasi & Solusinya

1. **Akar Masalah Stok Menu Masih Terlihat Kosong:**
   - Pada [AdminView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminView.vue#L250), fungsi `onMounted` sebelumnya hanya memanggil `await fetchOrders()` secara *hardcoded* dan tidak memeriksa apakah pengguna sedang membuka query `?tab=catalog`.
   - Ketika pengguna membuka tab Stok Menu atau me-refresh halaman, `fetchCatalog()` tidak dipanggil kembali sehingga state produk kosong.
   - **Solusi:** `onMounted` dan `handleLogin` kini memeriksa rute aktif. Jika `tab === 'catalog'`, sistem langsung memanggil `fetchCatalog()`. Ditambahkan pula inisialisasi menu kafe realistis (8 varian menu minuman & pastry dengan status Tersedia dan Habis).

2. **Antrean Papan Kurir yang Terlihat Kosong:**
   - Halaman [CourierView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierView.vue) sebelumnya hanya memfilter pesanan delivery aktif, sedangkan di database sebelumnya belum ada transaksi delivery.
   - **Solusi:**
     - Kami telah membuat **3 pesanan delivery aktif** nyata di database PostgreSQL:
       1. `#SG-20261113-1012`: **Bu Anita (Guru SMAN 1)**, status: `delivering` (Sedang di jalan diantar), Alamat: SMAN 1 Soreang, COD Rp 35.000.
       2. `#SG-20261113-3403`: **dr. Hendra (Klinik Pratama)**, status: `ready` (Siap antar), Alamat: Klinik Pratama Sehat, Lunas Transfer Rp 34.000.
       3. `#SG-20261113-8112`: **Rian Sopian**, status: `ready` (Siap antar), Alamat: Kantor Kecamatan Soreang, COD Rp 37.000.
     - Ditambahkan juga cadangan data demo langsung di `CourierView.vue` agar papan antrean tidak pernah kosong saat dipratinjau.

---

## 2. Bukti Verifikasi

1. **Vite Production Build:**
   ```bash
   cd frontend && npm run build
   # Hasil: ✓ 2250 modules transformed. Built in 9.69s (Exit code 0, 0 error)
   ```
2. **Backend Unit & End-to-End Suite:**
   ```bash
   npm test
   # Hasil: 30 passed, 0 failed, 13 suites (Exit code 0)
   ```
