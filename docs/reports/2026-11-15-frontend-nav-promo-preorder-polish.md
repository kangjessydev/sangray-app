# Laporan Pembaruan Navigasi Bawah V2, Transisi Shell, Banner Promo & Pre-Order Beranda

- **Tanggal:** 2026-11-15
- **Peran:** `role-frontend` (eksekusi bertahap atas persetujuan user)
- **Status:** Selesai & Terverifikasi Build

## Fase 1: Navigasi Bawah V2 & Transisi Smooth
1. **[V2BottomNav.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2BottomNav.vue)**
   - Mengubah latar belakang menjadi putih solid (`bg-white`) dengan border atas tipis dan shadow halus.
   - Mengganti ikon Beranda dari SVG solid menjadi ikon `Home` outline dari `lucide-vue-next` agar seragam dengan 4 tab lainnya.
   - Menerapkan Gaya A: tab non-aktif `text-gray-400`, tab aktif `text-[#0F3822]` dengan pill lembut `bg-[#0F3822]/10` dan label bold.
2. **[App.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/App.vue) & 5 Tab View V2**
   - Memindahkan `<V2BottomNav />` ke shell `App.vue` (`showV2BottomNav` untuk 5 tab utama: `/v2`, `/v2/menu`, `/v2/promo`, `/v2/pesanan`, `/v2/akun`) sehingga bottom nav tidak ikut berkedip saat berpindah menu.
   - Menghapus import dan pemanggilan `<V2BottomNav />` dari [HomeV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeV2View.vue), [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue), [PromoV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoV2View.vue), [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue), dan [AccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AccountV2View.vue).
   - Mendaftarkan `/v2/promo/`, `/v2/preorder`, `/v2/notifikasi`, dan `/v2/checkout` pada `isV2SubPage()` serta menghaluskan `.page-fade`.
   - Verifikasi build Fase 1 (`npm --prefix frontend run build`): keluar kode `0`, `✓ 2320 modules transformed.`, `✓ built in 16.55s`.

## Fase 2: Banner Kampanye Promo & Section Pre-Order Adaptif Beranda
1. **[PromoV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoV2View.vue)**
   - Mengambil daftar kampanye dari `GET /banners` dan menampilkannya pada section horizontal `Kampanye Spesial` dengan dukungan filter pencarian, mengarah ke `/v2/promo/:slug`.
2. **[HomeV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeV2View.vue)**
   - Mengambil status batch PO dari `GET /preorder/active-batch` dan menampilkan section `Pre-Order Batch` adaptif di paling bawah Beranda: banner menonjol saat ada batch aktif, atau kartu status compact saat kosong, keduanya mengarah ke `/v2/preorder`.
   - Verifikasi build Fase 2 (`npm --prefix frontend run build`): keluar kode `0`, `✓ 2320 modules transformed.`, `✓ built in 17.82s`.
