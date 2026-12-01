# Tiket Handoff: Penyempurnaan Aksesibilitas & Integrasi LCP Detail Menu V2

**Dari**: `role-inspektur`  
**Kepada**: `role-frontend`  
**Tanggal**: 15 November 2026  
**Status**: Closed (Selesai Diimplementasikan)  
**Prioritas**: P2 (Penyempurnaan Kualitas & Aksesibilitas)  
**Terkait**: [ProductDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/ProductDetailV2View.vue) & [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue)

---

## 1. Konteks
Audit mutu kode menemukan bahwa halaman Detail Menu V2 (`/v2/menu/:slug`) dan integrasi kartu menu di `/v2/menu` telah memenuhi standar desain Google Stitch dengan sangat baik. Terdapat 3 penyempurnaan kecil untuk memaksimalkan kepatuhan Vercel Web Interface Guidelines & WCAG 2.1 AA.

---

## 2. Tindakan yang Direkomendasikan

### Butir 1: Aksesibilitas Keyboard Kartu Menu (`MenuV2View.vue`)
- **Masalah**: Kartu menu baris & grid saat ini berupa `div` interaktif tanpa dukungan navigasi keyboard `Tab` + `Enter`.
- **Rekomendasi**:
  Tambahkan `tabindex="0" role="link" @keydown.enter="router.push('/v2/menu/' + (item.slug || 'kopi-susu-aren-sangray'))" :aria-label="'Lihat detail ' + item.name"` pada pembungkus kartu produk.

### Butir 2: Dukungan Reduced Motion & LCP Optimization (`ProductDetailV2View.vue`)
- **Masalah**: Animasi slide masuk belum memiliki proteksi bagi pengguna yang mengaktifkan preferensi *Reduced Motion* di sistem operasinya. Gambar hero di atas lipatan layar belum memiliki atribut prioritas unduh.
- **Rekomendasi**:
  1. Tambahkan class `motion-reduce:animate-none` pada pembungkus halaman utama.
  2. Tambahkan `fetchpriority="high" decoding="async"` pada elemen hero `<img>`.

### Butir 3: Integrasi Pinia Cart Store (Tahap Berikutnya)
- **Masalah**: Fungsi `handleAddToCart()` saat ini menggunakan dialog lokal `alert(...)`.
- **Rekomendasi**:
  Saat fase integrasi keranjang V2 dimulai, sambungkan mutasi ini ke keranjang global Pinia agar total item dan harga langsung tersinkronisasi pada `V2FloatingCartBar`.

---

## 3. Resolusi & Bukti Eksekusi (15 Nov 2026)
- **A11y Kartu Menu**: Berhasil menambahkan `tabindex="0" role="link" @keydown.enter="..." :aria-label="..."` dan cincin fokus `focus-visible:ring-2 focus-visible:ring-[#0F3822]` pada kartu mode List & Grid di [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue).
- **Reduced Motion & LCP**: Berhasil menambahkan `motion-reduce:animate-none` pada pembungkus dan `fetchpriority="high" decoding="async"` pada elemen hero `<img>` di [ProductDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/ProductDetailV2View.vue).
- **Verifikasi**: `npm --prefix frontend run build` lolos **0 error**. Tiket resmi **Closed**.
