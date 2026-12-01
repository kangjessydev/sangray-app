# Catatan Bedah Komparatif: GoFood / Gojek vs Sangray V2

*Tanggal mulai: 2026-11-21 | Prinsip: Hanya adopsi fitur yang logis untuk Single-Store F&B + Guest/Non-Login Checkout, cocokkan dengan kondisi aktual kode Sangray, dan catat dampak dua arah (Customer <-> Admin/Storage).*

---

## 1. Halaman Promo & Voucher (`PromoV2View.vue` & `PromoDetailV2View.vue`)
- **Sudah ada di Sangray:** Search bar, Filter pills, Hero Flash Deal, Kartu Tiket Voucher, Paket Kombo, Accordion S&K (`PromoV2View.vue`), dan halaman detail banner (`/v2/promo/:slug`).
- **Tidak diadopsi dari Gojek:** Feed super-panjang multi-merchant, iklan pihak ketiga, serta tab *Paket yang dibeli* / *Beli paket* (butuh akun login & dompet).
- **Celah di Sangray & Dampak Admin:**
  1. `PromoV2View.vue` & `HomeV2View.vue` belum membaca `v2PromoStorage.ts` (masih hardcode).
  2. Belum ada **Bottom-Sheet Detail Voucher** (masa berlaku `Berlaku hingga ...`, Syarat & Ketentuan, Cara Pakai, Deskripsi, sticky CTA `Pakai Voucher`).
  3. **Dampak ke Admin (`AdminPromosV2View.vue` + `v2PromoStorage.ts`):** Perlu tambahan field `validUntil`, `terms`, `howToUse` pada `V2PromoRule`, serta manajemen **Banner Beranda/Kampanye** agar tidak hardcode.

---

## 2. Halaman Beranda (`HomeV2View.vue`) & Discovery Feed GoFood
- **Catatan kejujuran screenshot panjang terbaru:** Karena rasio gambar sangat panjang dan terkompresi vertikal, teks detail kecil buram, namun struktur blok utamanya terbaca jelas (Lokasi + Search Bar, Ikon Shortcut Promo, Flash Deal horizontal, Pilihan Familiar, Kategori Bulat, Resto Rating Bagus, Daftar Resto diselingi Banner Promo + Kartu Rating Inline + Floating Bar).
- **Yang sudah ada di `HomeV2View.vue` (dan hasil pencocokan):**
  - `Top Store Bar` + `Fulfillment Pill Switcher` (sudah ada).
  - `V2HomeBannerCarousel` (baru dibuat, masih 3 slide statis) **+ duplikasi visual** dengan `Section 5: SPESIAL PEKAN INI HERO BANNER` yang juga statis.
  - `Section 4: VOUCHER TERSEDIA CAROUSEL` (masih **hardcoded** `Diskon Pagi` & `Gratis Ongkir`, belum sinkron `v2PromoStorage.ts`).
  - `Section 7: REKOMENDASI BARISTA` (masih **hardcoded** 4 item, belum sinkron `v2CatalogStorage.ts`, dan masih memakai istilah `Barista`).
  - `Section 3: KARTU MEMBER & LOYALTY` (masih tampil di Home padahal di `PromoV2View.vue:662` sengaja disembunyikan karena non-login).
  - `Section 7.5: PRE-ORDER BATCH ADAPTIF` (sudah adaptif).
- **Yang TIDAK diadopsi dari GoFood Home/Discovery:** Grid layanan super-app, GoPay/Pinjam, Games Harian, dan daftar multi-resto.
- **Yang BAGUS dipertimbangkan + Dampak ke Sisi Lain:**
  1. **Search Bar Cepat di Top Beranda** (tap -> langsung ke `/v2/menu` dengan fokus search) — belum ada di `HomeV2View.vue`.
  2. **Kartu Rekomendasi / Terlaris** di `HomeV2View.vue` harus **diambil dinamis dari katalog (`v2CatalogStorage.ts`)** berdasarkan flag `isFeatured` / `isBestSeller` dari Admin Menu (bukan 4 item hardcode, dan judul diganti mis. *"Pilihan Terlaris"*).
  3. **Rapikan Banner Beranda:** Gabungkan/rasionalkan `V2HomeBannerCarousel` vs `Spesial Pekan Ini` agar tidak menumpuk 2 banner terpisah, dan kelola dari Admin.
  4. **Sinkronkan Voucher Home** ke `v2PromoStorage.ts`.

---

## 3. Halaman Menu (`MenuV2View.vue`)
- **Sudah sangat lengkap di Sangray:** Top Store Bar, Fulfillment Switcher, Smart Search Bar, Quick Filter Chips dinamis (Terlaris, Rentang Harga, Taksonomi varian/addon aktual), Category Pills dinamis, Mini Strip Banner Kupon, Toggle List vs 2-Column Grid, Filter Drawer.
- **Yang dari GoFood Discovery relevan ke Menu:** `MenuV2View.vue` sebenarnya sudah memenuhi kebutuhan pencarian & filter 1 kedai secara jauh lebih bersih daripada feed multi-resto GoFood.

---

## 4. Halaman Akun (`AccountV2View.vue`)
- **Sudah ada & tepat untuk Non-Login:** Profil Lokal, Kartu *Guest Checkout Cepat*, Data Diri & Alamat Antar (+ Peta/GPS), Preferensi Default, Hapus Data Browser.
- **Celah & Dampak Admin:**
  1. Konsistensi istilah di `AccountV2View.vue`: `AKTIVITAS SAYA` -> `Pesanan & Promo`, `RACIKAN KOPI DEFAULT` -> `Catatan Pesanan Default`.
  2. Info outlet/CS (WA, jam operasional, alamat) harus membaca dari `v2OperationalStorage.ts` (**Admin Account**), bukan hardcode.

---

## 5. Bedah 7 Screenshot Tambahan (Keranjang, Koleksi, Riwayat, Search, Terdekat, & Halaman Toko)

### A. Yang TIDAK Perlu Diadopsi (Beda Arsitektur)
1. **Halaman `Keranjang GoFood` Multi-Resto (Gambar 1):** Tidak relevan karena Sangray hanya 1 outlet. Kita sudah punya `V2FloatingCartBar` -> `/v2/checkout` + segregasi keranjang `regular` vs `preorder`.
2. **Halaman `Terdekat` Multi-Resto (Gambar 5):** Tidak relevan untuk single-store.
3. **`Group Order` (Gambar 6 & 7):** Kompleksitas akun/multi-user tinggi; tidak cocok untuk web cepat non-login tahap ini.

### B. Pencocokan dengan Fitur yang Sudah Ada di Sangray
1. **`Riwayat` (`OrdersV2View.vue` vs Gambar 3):**
   - `Pesan lagi` & `Kasih rating ☆☆☆☆☆` **sudah ada** di Sangray.
   - **Celah kecil:** Badge **`Hemat Rp X`** di sebelah total harga pada kartu riwayat (jika pesanan memakai diskon/promo) belum ada — padahal datanya sudah tersedia (`productDiscountTotal` + diskon promo).
2. **`Koleksiku / Favoritku` (Gambar 2 vs `ProductDetailV2View.vue:446`):**
   - `ProductDetailV2View.vue:446` **sudah memiliki tombol `Heart` (`isFavorite`)**, namun belum ada filter/tab `Favorit` di `MenuV2View.vue` maupun penyimpanan daftar favorit permanen lintas menu. (Prioritas opsional/sekunder: bisa ditambahkan chip filter `Favorit` di `MenuV2View.vue` jika `isFavorite` disimpan di `localStorage`).
3. **`Search` (`MenuV2View.vue` vs Gambar 4):**
   - `MenuV2View.vue` sudah punya Smart Search + Quick Filter Chips dinamis. *Recent Search chips* (`localStorage`) bersifat opsional ringan.

### C. Halaman Toko / Menu Outlet (Gambar 6 & 7 — Paling Relevan!) + Dampak Admin
1. **Pintasan `Jadwalin` (Pre-Order) di dekat Switcher `Delivery | Pickup`:**
   - Di Sangray sudah ada `V2FulfillmentSwitcher` dan halaman `/v2/preorder`, tapi pintasan `Jadwalin` belum menyatu di dekat switcher.
2. **Strip Promo Outlet di `MenuV2View.vue`:**
   - Saat ini masih "Mini Strip Banner Kupon Harian" statis (`MenuV2View.vue:592`). Harus disambungkan ke **`v2PromoStorage.ts`** (Admin Promo).
3. **Section `Menu Murah (Diskon)` & `Top Picks / Paling Laku` di `MenuV2View.vue` / `HomeV2View.vue`:**
   - Di `MenuV2View.vue` sudah ada harga coret dan chip `Terlaris`, namun pengelompokan *"Menu Diskon"* / *"Pilihan Terlaris"* perlu benar-benar ditarik dari flag produk di **Admin Menu (`v2CatalogStorage.ts`)** — bukan hardcode.
4. **Floating `Menu` (Jump to Category):**
   - Di GoFood ada pill merah `Menu` di tengah bawah, namun di Sangray sudah ada `V2FloatingCartBar`, `V2FloatingOrderBar`, dan `V2BottomNav`. Menambah 1 tombol melayang lagi berisiko membuat layar sempit penuh sesak — lebih baik gunakan category pills sticky yang sudah ada.

---

## 6. Pelengkap dari 7 Screenshot Tajam GoFood Discovery Feed
- **Blok `Menu Murah` (Gambar 1):** Carousel horizontal khusus menu berdiskon (badge `-25%` + harga coret) -> sangat cocok diterapkan di `HomeV2View.vue` / `MenuV2View.vue` **secara dinamis dari produk berdiskon di Admin Menu (`v2CatalogStorage.ts`)**, bukan hardcode.
- **Kutipan Ulasan Nyata (Gambar 4 & 6):** Menampilkan cuplikan komentar ulasan pelanggan di kartu -> relevan untuk fase **setelah ada backend** menggunakan data `V2OrderReview` asli (jangan pakai dummy).
- **Blok `"Gimana makanannya?"` (Gambar 7):** Sudah terwakili di Sangray oleh `V2FloatingOrderBar` (prompt *Beri Ulasan ⭐*) dan rating inline di `OrdersV2View.vue`.
- **Bagian Multi-Resto (`Pilihan nyaman`, `Wajib coba`, `Resto lokal baru`, `Resto rating jempolan`):** Tidak diadopsi karena Sangray hanya 1 outlet.

---

## 7. Roadmap Prioritas Eksekusi (Disimpan — Menunggu Konfirmasi User)
1. **Prioritas 1 — Promo, Voucher, & Detail Voucher (Admin ↔ Customer):**
   - `v2PromoStorage.ts` & `AdminPromosV2View.vue`: tambah `validUntil`, `terms`, `howToUse`, serta pengelolaan banner beranda.
   - `PromoV2View.vue`, `HomeV2View.vue`, `MenuV2View.vue`: sinkronkan voucher & strip promo ke `v2PromoStorage.ts`, tampilkan masa berlaku, dan tambah Bottom-Sheet Detail Voucher.
2. **Prioritas 2 — Beranda & Menu Dinamis (`HomeV2View.vue` & `MenuV2View.vue`):**
   - `HomeV2View.vue`: tambah Search Bar cepat, rapikan duplikasi 2 banner, selaraskan kartu Loyalty (non-login), ganti `Rekomendasi Barista` hardcode menjadi **Menu Hemat / Pilihan Terlaris** dinamis dari `v2CatalogStorage.ts`.
   - `MenuV2View.vue`: tambah pintasan `Jadwalin` (Pre-Order) dekat `V2FulfillmentSwitcher` (+ opsional filter `Favorit` untuk tombol `Heart` di `ProductDetailV2View.vue`).
3. **Prioritas 3 — Sinkronisasi Info Outlet & Polish (`AccountV2View.vue` & `OrdersV2View.vue`):**
   - `AccountV2View.vue`: samakan istilah (`Pesanan & Promo`, `Catatan Pesanan Default`) & tarik info outlet/WA/jam buka dari `v2OperationalStorage.ts`.
   - `OrdersV2View.vue`: tambah badge `Hemat Rp X` pada kartu pesanan selesai yang memakai diskon.

---

## 8. Verifikasi Catatan Pribadi User (2026-11-21)
1. **Profil Lokal di Browser (Non-Login) untuk Checkout Cepat:** **Sudah ada** di `AccountV2View.vue`.
2. **Push Notification + In-App Notification:**
   - **Sudah ada sebagian:** `/v2/notifikasi` (Customer), suara beep + Browser Notification API (`AdminAccountV2View.vue`, `CourierV2View.vue`).
   - **Belum ada (tahap backend):** True Web Push via Service Worker + VAPID saat browser/tab ditutup.
3. **Kurir Kafe Maksimal 1 km (>1 km wajib GoSend atau Pickup):**
   - Mekanisme sudah ada, **catatan eksekusi nanti:** ubah default `courierMaxDistanceKm` di `v2OperationalStorage.ts:93` dari `3` km -> **`1` km** (selain tetap bisa diubah dari Admin Account).
4. **COD hanya aktif untuk Kurir Kafe (<= radius) & Pickup; selain itu ke GoPay/BRI:** **Sudah ada** di `CheckoutV2View.vue:588` (rekening BRI/QRIS dapat diatur lewat Admin -> Akun & Pengaturan).
5. **Alur Setelah Checkout -> Tracking -> Invoice:** **Sudah sesuai** (Non-COD: Checkout -> Pembayaran -> Tracking -> Invoice; COD: Checkout -> Tracking -> Invoice).
6. **Tombol Notif di Kurir dan Admin:**
   - **Belum ada tombol lonceng in-app di header Admin/Kurir** (pengaturan suara & browser push ada di `AdminAccountV2View.vue`). Perlu didiskusikan apakah cukup badge tab + suara/browser push atau butuh drawer notifikasi di header Admin & Kurir.

---

## 9. Keputusan Arsitektur Storage, Format Data, Migrasi V1 -> V2, & Audit Kode
1. **Storage & Keamanan Auth (Wajib saat tahap Backend):**
   - `localStorage`: hanya untuk data non-sensitif guest (keranjang, auto-fill profil/alamat, favorit, preferensi UI).
   - `sessionStorage`: state sementara 1 sesi tab (misal flag exit-intent promo).
   - `HttpOnly; Secure; SameSite` Cookie: **WAJIB** untuk sesi login Admin & Kurir (`/v2/login`), dilarang menyimpan JWT/token staf di `localStorage`.
   - **Validasi 100% di Server:** Harga, diskon/promo, ongkir, status bayar, dan hak akses staf diverifikasi di Backend + Database.
2. **Format Data API:** Tetap memakai **JSON** (native `JSON.parse`, mudah debug, Gzip/Brotli sudah sangat ringan untuk skala kafe).
3. **Rencana Diskusi Berikutnya:**
   - Strategi transisi dari mode `localStorage` sekarang ke Backend + `HttpOnly Cookie`.
   - Rencana migrasi / cutover penuh dari **V1 ke V2** (penghapusan kode mati V1 & pengalihan rute utama ke V2).
   - Audit kesehatan kode (*bundle size*, code-splitting, refactoring kode panjang/bertele-tele, pemanfaatan library yang sudah terpasang).

---

## 10. Strategi Pemecahan Kode, Standarisasi Animasi/Transisi, & Peta Master Bertahap
1. **Pola Pemecahan Kode (*God-View Decomposition*):**
   - Tidak mengubah tampilan/perilaku UI; hanya memindahkan blok besar (>1.200 baris) ke **sub-komponen fitur** (`frontend/src/components/v2/<domain>/...`) dan **logika state/form** ke composable/helper (`frontend/src/composables/` atau `utils/`), sehingga setiap file view utama kembali ramping (~200–500 baris sebagai *orchestrator*).
2. **Fakta Animasi & Transisi di Kode Saat Ini:**
   - `vaul-vue` sudah dipakai di **22 file**, tetapi boilerplate `DrawerRoot/Portal/Overlay/Content` diulang-ulang di setiap file (bisa dibungkus jadi 1 komponen `<V2BottomSheet>`).
   - Transisi tab/view (`v2-tab-switch`, `v2-view-switch`, `page-fade`, `V2FloatingCartBar`, `V2FloatingOrderBar`) masih ditulis terpisah di masing-masing file (bisa disatukan ke preset transisi global atau dipertimbangkan `@formkit/auto-animate` untuk list/accordion).
3. **Peta Master Bertahap (Perlahan dari Paling Atas):**
   - **Tahap A — Audit Full Bertahap (Mode Audit Saja, Cari Kesalahan):**
     - A1: Audit Customer Core (Home, Menu, ProductDetail, Preorder, Account, Notifications)
     - A2: Audit Customer Transaksi (Checkout, Payment, Promo, PromoDetail)
     - A3: Audit Admin & Staff (AdminV2, AdminMenu, AdminProductForm, AdminPromos, AdminAccount, StaffLogin)
     - A4: Audit Infrastruktur Frontend (Router, Store, Animasi/Transisi, Bundle/Code-Splitting, Sisa V1)
   - **Tahap B — Migrasi Penuh V1 -> V2 & Code-Splitting**
   - **Tahap C — Standarisasi Transisi/BottomSheet & Pemecahan *God-Views***
   - **Tahap D — Eksekusi Fitur & Sinkronisasi Prioritas 1–3 (Hasil Bedah GoFood + Radius 1 km)**
   - **Tahap E — Persiapan & Integrasi Backend (HttpOnly Cookie + API JSON + Validasi Server)**

---

## 11. Klarifikasi Struktur Proyek & Manfaat Teknis Pemecahan Kode
- **Kondisi Struktur Saat Ini:** Struktur folder level atas (`views/`, `components/v2/`, `stores/`, `utils/`, `api/`, `router/`) **sudah rapi**, tetapi di dalam beberapa file `views/*V2View.vue` terjadi penumpukan fitur (*God-Views* >1.200–3.000 baris) akibat iterasi cepat.
- **4 Dampak Nyata Pemecahan Struktur (Bukan Sekadar Rapi):**
  1. **Ukuran & Kecepatan Muat:** Memungkinkan *lazy loading* / *code-splitting* (modal berat, peta Leaflet, dan area Admin tidak ikut diunduh saat Customer membuka Beranda).
  2. **Performa Render (Reactivity Vue):** Perubahan state di 1 komponen kecil tidak memicu pengecekan ulang seluruh halaman 2.000 baris.
  3. **Aksesibilitas Terjamin Otomatis:** Memperbaiki `aria-label`, *focus trap*, dan *keyboard nav* di 1 komponen dasar (`<V2BottomSheet>`) otomatis memperbaiki seluruh 22 halaman pemakainya.
  4. **Minim Bug & Mudah Dirawat:** Satu file = satu tanggung jawab jelas (*Separation of Concerns*).
