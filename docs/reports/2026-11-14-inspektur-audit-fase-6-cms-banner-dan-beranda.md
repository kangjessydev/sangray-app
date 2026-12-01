# Laporan Audit Independen role-inspektur: Fase 6 (CMS Banner Promosi Relasional & Beranda Baru)

- **Tanggal Audit:** 14 November 2026
- **Auditor:** `role-inspektur` (Mode Audit-Only: Tidak mengubah kode sama sekali)
- **Status Akhir:** PERLU PERBAIKAN MINOR (Layak Rilis setelah 3 Polish Diterapkan)
- **Cakupan Pemeriksaan:**
  1. Modul CMS Banner Backend (`src/modules/banners/`) & Migrasi Database (`0006_fluffy_iron_man.sql`).
  2. Etalase Beranda Baru (`frontend/src/views/HomeView.vue`).
  3. Halaman Detail Promo Dedicated (`frontend/src/views/PromoDetailView.vue`).
  4. Drawer CMS Banner Admin (`frontend/src/components/AdminBannersModal.vue`).

---

## 1. Ringkasan Eksekutif & Skor Mutu

| Parameter Evaluasi | Status / Hasil | Catatan Auditor |
| :--- | :--- | :--- |
| **Backend Unit & E2E Tests** | **PASS 100%** (61/61 tests, 25 suites) | Termasuk 7 tes baru modul banners dengan `--test-concurrency=1`. |
| **Frontend TypeScript Build** | **PASS (0 Error)** | `npm --prefix frontend run build` bersih dalam 15.46 detik. |
| **Live Database & Seed Check** | **SINKRON PENUH** | 3 Banner relasional berhasil disemai dan dihidrasi oleh REST API. |
| **Kepatuhan Anti-AI Slop (UI)** | **92 / 100 (Baik)** | Minor: Focus ring pada slide carousel dan touch target kartu produk. |
| **Aturan Cermin Skema (Admin)** | **PERLU PENYELARASAN** | Form admin belum menyediakan input tanggal `startsAt` & `endsAt`. |

---

## 2. Matriks Sinkronisasi Alur Data (UI ➔ API ➔ DB)

| Elemen UI / Alur Pengguna | Endpoint Backend | Tabel & Kolom Database | Status Alur Data |
| :--- | :--- | :--- | :--- |
| **Carousel Banner Beranda** (`HomeView.vue`) | `GET /api/v1/banners` | `banners` (`title`, `slug`, `image_url`, `cta_text`, `sort_order`, `is_active`) | **Sinkron Penuh** (Terurut `sort_order` ASC) |
| **Paket Kombo Pilihan** (`HomeView.vue`) | Dihidrasi dari `GET /api/v1/banners` | `banner_products` ➔ `products` (`id`, `name`, `price`, `image_path`) | **Sinkron Penuh** (Dinamis dari relasi banner) |
| **Diskon Voucher Strip** (`HomeView.vue`) | `GET /api/v1/promotions/active` | `promotions` (`code`, `name`, `discount_type`, `discount_value`) | **Sinkron Penuh** (One-tap copy aktif) |
| **Halaman Detail Promo** (`/promo/:slug`) | `GET /api/v1/banners/:slug` | `banners` + `banner_products` + `banner_promotions` | **Sinkron Penuh** (Varian & addons terhidrasi aman) |
| **Salin Voucher di Promo** (`PromoDetailView.vue`) | Clipboard API + Textarea Fallback | `promotions.code` | **Sinkron Penuh** (Status 'Tersalin' reaktif) |
| **Tambah Menu Promo ke Keranjang** (`PromoDetailView.vue`) | `cartStore.canAddItem()` | Pinia Store & LocalStorage | **Sinkron Penuh** (Proteksi segregasi PO/reguler aktif) |
| **Manajemen Banner Admin** (`AdminBannersModal.vue`) | `GET/POST/PATCH/DELETE /api/v1/admin/banners` | `banners`, `banner_products`, `banner_promotions` | **Sinkron Fungsional** (Input tanggal belum tercermin) |

---

## 3. Temuan Pemeriksaan Mendalam (High Signal-to-Noise)

### Temuan 1: Ketiadaan Indikator Cincin Fokus pada Slide Carousel Beranda (Aksesibilitas)
- **Lokasi Kode:** [frontend/src/views/HomeView.vue:426-434](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L426-L434)
- **Kutipan Kode:**
  ```html
  <div
    v-for="(b, idx) in publicBanners"
    :key="b.id"
    role="button"
    tabindex="0"
    @click="handleBannerClick(b)"
    @keydown.enter="handleBannerClick(b)"
    @keydown.space.prevent="handleBannerClick(b)"
    class="relative w-full shrink-0 aspect-[21/9] sm:aspect-[24/9] bg-stone-900 cursor-pointer select-none group"
  >
  ```
- **Masalah:** Elemen memiliki `role="button"` dan listener keyboard, namun belum dipasangi styling fokus terlihat (`focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none`).
- **Dampak Pengguna:** Pengguna keyboard/screen-reader tidak melihat penanda fokus ketika berpindah antar slide banner.

### Temuan 2: Pelanggaran Aturan Cermin Skema pada Form Admin Banner (Schema Mirroring)
- **Lokasi Kode:** [frontend/src/components/AdminBannersModal.vue:40-51](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/AdminBannersModal.vue#L40-L51)
- **Kutipan Kode:**
  ```ts
  const bannerForm = ref({
    title: '',
    slug: '',
    subtitle: '',
    content: '',
    imageUrl: '',
    ctaText: 'Lihat Promo',
    sortOrder: 0,
    isActive: true,
    productIds: [] as string[],
    promotionIds: [] as string[],
  });
  ```
- **Masalah:** Skema database `banners` dan DTO backend mendukung penjadwalan banner melalui kolom `startsAt` dan `endsAt`. Namun form di `AdminBannersModal.vue` belum menyediakan input tanggal mulai & berakhir tersebut.
- **Dampak Pengguna:** Operator kafe belum dapat mengatur banner berbatas waktu secara otomatis melalui UI dasbor pengelola tanpa manipulasi manual database.

### Temuan 3: Keterbatasan Touch Target pada Kartu Menu Promo (Ergonomi Mobile)
- **Lokasi Kode:** 
  - [frontend/src/views/HomeView.vue:518-522](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L518-L522)
  - [frontend/src/views/PromoDetailView.vue:424-428](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoDetailView.vue#L424-L428)
- **Masalah:** Hanya tombol ikon plus (`+`) kecil di sudut kartu yang membuka kustomisasi. Mengetuk thumbnail atau nama produk tidak memicu aksi apa pun.
- **Dampak Pengguna:** Pada layar smartphone berukuran kecil, menekan tombol `+` kecil rentan meleset. Seluruh kartu atau gambar produk idealnya dapat diketuk untuk membuka kustomisasi.

---

## 4. Kesimpulan & Rekomendasi Auditor

Fondasi Fase 6 sudah sangat kokoh, bersih, dan seluruh pengujian otomatis lulus 100%. Tiket handoff `017-inspektur-to-frontend-fase-6-patches.md` telah disiapkan untuk peran pembangun `role-frontend` guna menyelesaikan 3 poin perbaikan minor di atas sebelum melanjutkan ke Fase 7.
