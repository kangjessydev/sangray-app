# Laporan Kerja: Penyesuaian Loyalitas Beans & Integrasi Detail Menu Kombo Promo

**Tanggal:** 2026-11-15  
**Peran:** role-frontend (diarahkan oleh role-asisten)  
**Topik:** Penyembunyian Kartu Loyalitas & Navigasi Detail Produk Kombo Hemat Ngopi  
**Status:** Selesai & Terverifikasi (Build Code 0)

---

## 1. Ringkasan Eksekusi

Berdasarkan instruksi pengguna:
1. *"karena loyalti belum akan ada, hide dulu aja ya, tapi jangan dihapus"*
   - **Tindakan:** Menambahkan flag reaktif `const showLoyaltyBeans = ref(false)` pada [PromoV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoV2View.vue).
   - Seluruh kode komponen (kartu Sangray Loyalty Beans, saldo 350 beans, tombol `[ Tukar Beans ]`, milestone 1 Cup Free Americano, serta handler fungsi kalkulasi) tetap tersimpan utuh dan tidak dihapus, sehingga siap diaktifkan kembali kapan pun program loyalti resmi diluncurkan.

2. *"gambar 2, jangan lupa kalau ini juga tetap termasuk produk, jadi harus bisa lihat detail ya"*
   - **Tindakan di Feed Promo:** Mengonversi setiap kartu pada *Paket Kombo Hemat Ngopi* menjadi tautan produk semantik yang dapat diklik (`tabindex="0" role="link" @click="router.push('/v2/menu/' + combo.id)" @keydown.enter="..."`).
   - Tombol `[ + Pesan ]` tetap dilindungi dengan `@click.stop="handleOrderCombo(combo)"` agar pengguna dapat memilih untuk langsung menambah ke keranjang atau mengklik kartu untuk melihat detailnya terlebih dahulu.
   - **Tindakan di Halaman Detail ([ProductDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/ProductDetailV2View.vue)):**
     - Mendaftarkan entri katalog produk penuh untuk kedua item kombo:
       - `combo-sarapan-soreang`: *Kombo Sarapan Soreang*, kategori `PAKET HEMAT` (1 Kopi + 1 Pastry), harga Rp 34.000 (coret Rp 40.000), rating 4.9 (860 ulasan), nutrisi 340 kkal, deskripsi paduan Kopi Susu Aren dingin dan Butter Croissant hangat berlapis mentega Prancis.
       - `combo-rame-rame-4cup`: *Kombo Rame-Rame (4 Cup)*, kategori `PAKET HEMAT` (Paket Berbagi 4 Porsi), harga Rp 75.000 (coret Rp 88.000), rating 4.95 (1.5rb ulasan), deskripsi paket 4 cup Signature Aren Sangray dingin dalam carrier box praktis.
     - Kini saat pengguna mengetuk kartu kombo dari feed promo, halaman detail produk akan menampilkan gambar, harga diskon, dan deskripsi produk kombo secara akurat tanpa mengalami fallback ke produk default.

---

## 2. Bukti Verifikasi Mutu

- **TypeScript & Vite Production Build Check:**
  ```bash
  npm --prefix frontend run build
  ```
  **Hasil:**
  ```
  ✓ 2294 modules transformed.
  dist/assets/PromoV2View-qGydByAE.js          18.88 kB │ gzip:  6.36 kB
  dist/assets/ProductDetailV2View-Ci68t9y0.js   52.91 kB │ gzip: 12.08 kB
  ✓ built in 15.68s (Exit Code 0)
  ```
