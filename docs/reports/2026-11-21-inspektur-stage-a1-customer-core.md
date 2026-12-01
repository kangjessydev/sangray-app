# Laporan Audit Tahap A1: Full Adversarial Audit — Customer Core

- **Tanggal:** 2026-11-21
- **Peran:** `role-inspektur` (**Mode Audit Saja / Read-Only**)
- **Lingkup (6 Berkas Target):**
  1. `frontend/src/views/HomeV2View.vue` (634 baris)
  2. `frontend/src/views/MenuV2View.vue` (892 baris)
  3. `frontend/src/views/ProductDetailV2View.vue` (935 baris)
  4. `frontend/src/views/PreorderV2View.vue` (613 baris)
  5. `frontend/src/views/AccountV2View.vue` (794 baris)
  6. `frontend/src/views/NotificationsV2View.vue` (313 baris)
- **Total Baris Diaudit:** `4.181` baris (verifikasi `wc -l`)
- **Acuan Standar (Open Attribution):**
  - `docs/glossary.md` (Kamus Istilah Kanonis Order & Food-Delivery V2 + Guest Checkout)
  - `docs/conventions.md` (Konvensi Frontend, Anti God-View `<= 600-700` baris, Standarisasi `vaul-vue`)
  - Vercel Web Interface Guidelines & Anti-AI Slop UI Checklist (`.agents/references/anti-ai-slop-ui.md`)

---

## Ringkasan Kesehatan Kode

**Status Kelayakan Produksi: PERLU PERBAIKAN KRITIS (NOT READY FOR RELEASE)**

Ditemukan **6 temuan Kritis (P0)** yang menyebabkan kebocoran segregasi keranjang PO vs Reguler, fitur mati/palsu yang menipu pengguna (voucher/kupon tidak tersimpan ke checkout, filter kategori Beranda tidak memfilter apa pun, kartu Member/Loyalty palsu yang bertentangan dengan arsitektur Non-Login), serta data operasional & katalog yang hardcode/tidak sinkron dengan storage resmi (`v2CatalogStorage.ts`, `v2PromoStorage.ts`, `v2OperationalStorage.ts`). Selain itu terdapat **3 berkas God-View** yang melampaui ambang batas `<= 700` baris dan **24+ pelanggaran istilah** kanonis `docs/glossary.md`.

---

## 1. Bug Logika, Dead Features, & Sinkronisasi Data

### A. Matriks Sinkronisasi Alur Data (UI ➔ Storage / Store)

| Elemen UI / Fitur | Lokasi (`file:baris`) | Sumber Data Seharusnya | Sumber Aktual Saat Ini | Status Alur Data |
| :--- | :--- | :--- | :--- | :--- |
| Kartu Profil & Alamat Beranda | `HomeV2View.vue:126-188` | `useGuestProfileStore()` | Hardcode `"Rian Ramadhan"`, `"1.250 Poin"`, `"Jl. Sukaramai No. 111"` | **PUTUS (Mock + Bentrok Non-Login)** |
| Carousel Voucher Beranda | `HomeV2View.vue:74-81, 200-255` | `v2PromoStorage.ts` + Checkout | Hardcode `diskon-pagi`, `gratis-ongkir`, lokal `ref` (hilang saat navigasi) | **PUTUS (Dead State)** |
| Hero Banner & 4 Kartu Produk Beranda | `HomeV2View.vue:83-111, 258-300, 371-536` | `v2CatalogStorage.ts` | 100% Hardcode nama, harga, gambar, jumlah `"24 Menu"` (`:306`) | **PUTUS (Tidak Sinkron Admin)** |
| Filter Pil Kategori Beranda | `HomeV2View.vue:57, 310-352` | Filter `displayedProducts` | `activeCategory` diubah saat klik, **tidak pernah dibaca** di template | **PUTUS (Dead Filter)** |
| Strip Kupon Harian Menu | `MenuV2View.vue:399-406, 593-618` | `v2PromoStorage.ts` | Hardcode `SANGRAYRASA` (tidak ada di `DEFAULT_V2_PROMOS`), lokal `ref` | **PUTUS (Dead State)** |
| Switcher `orderType` (Antar/Ambil) | `HomeV2View.vue:54`, `MenuV2View.vue:112` | Shared store / Checkout | Lokal `ref<'delivery' \| 'pickup'>` terpisah per halaman | **PUTUS (Hilang Saat Checkout)** |
| Katalog Kategori & Produk Menu | `MenuV2View.vue:43-44` | `v2CatalogStorage.ts` | `loadV2Categories()` & `loadV2Products()` + listener `storage` | **SINKRON PENUH** |
| Detail Produk & Addon Dinamis | `ProductDetailV2View.vue:49-50` | `v2CatalogStorage.ts` | `loadV2Categories()` & `loadV2Products()` + listener `storage` | **SINKRON PENUH** |
| Tombol Favorit (`isFavorite`) | `ProductDetailV2View.vue:106, 440-447` | `localStorage` / Store | Lokal `ref(false)`, tidak persisten & tidak terpakai di mana pun | **PUTUS (Dead Feature)** |
| Pre-Order Batch & Produk PO | `HomeV2View.vue:46-51`, `PreorderV2View.vue:93-100` | `v2CatalogStorage.ts` (`isPreorder`) / PO storage | Dipaksa `null` & `[]` (`[FRONTEND-ONLY MODE]`) | **PUTUS (Selalu Kosong)** |
| Preferensi Kopi (`defaultSugarLevel` / `Ice`) | `AccountV2View.vue:56-69, 130-137` | Auto-apply di `ProductDetailV2View` | Disimpan ke `guestProfile`, **tidak pernah dibaca** oleh halaman menu/produk | **PUTUS (Orphan Preference)** |
| Kontak WhatsApp & Jam Operasional | `AccountV2View.vue:141, 421` | `v2OperationalStorage.ts` | Hardcode `6281234567890` & `"16.00 – 22.00"` (default storage: `09:00–22:00`) | **PUTUS (Bentrok Config Admin)** |
| Daftar Notifikasi | `NotificationsV2View.vue:22` (`stores/notifications.ts:25-65`) | Order aktual (`localStorage`) + `v2PromoStorage.ts` | 100% Mock statis `#SNG-88219`, `#SNG-88142`, `NGOPIHEMAT` | **PUTUS (Data Mock)** |

### B. Daftar Temuan Kritis & Bug Logika

1. **[P0 - KRITIS] Kebocoran Segregasi Keranjang PO vs Reguler (Bug Berantai)**
   - **Bukti:**
     - `MenuV2View.vue:455-459`: Saat `cartStore.canAddItem(newItem)` mengembalikan `!check.allowed`, halaman me-redirect pengguna ke `router.push('/v2/menu/' + product.slug)`.
     - `ProductDetailV2View.vue:402-409`: `handleAddToCart()` **sama sekali tidak memanggil `cartStore.canAddItem()`** dan langsung memanggil `cartStore.addItem(...)`.
     - `HomeV2View.vue:100-110`: `handleAddProduct()` juga langsung memanggil `cartStore.addItem(...)` tanpa `cartStore.canAddItem()`.
   - **Dampak:** Pengguna dapat mencampur produk Pre-Order dan Reguler dalam satu keranjang secara diam-diam, merusak aturan segregasi bisnis dan kalkulasi checkout.

2. **[P0 - KRITIS] Dead Buttons, Dead Filters, & Mock Loyalty di `HomeV2View.vue`**
   - **Bukti:**
     - `HomeV2View.vue:126-188`: Kartu Member & Loyalty menampilkan user fiktif `"Rian Ramadhan"`, `"1.250 Poin"`, `"Gold Member"`, dan alamat hardcode — **bertentangan langsung** dengan arsitektur Non-Login (`docs/glossary.md:8`).
     - `HomeV2View.vue:158-160`: Tombol `"Reward ›"` tidak memiliki event handler `@click` (dead button).
     - `HomeV2View.vue:180-185`: Tombol `"Ubah"` alamat tidak memiliki event handler `@click` (dead button).
     - `HomeV2View.vue:57, 310-352`: Klik pil kategori (`Semua`, `Favorit`, `Espresso`, `Cold Brew`, `Non-Coffee`) hanya mengubah `activeCategory`, tetapi 4 kartu di `HomeV2View.vue:372-536` statis sehingga tidak terjadi pemfilteran apa pun.
     - `HomeV2View.vue:293, 96-103`: Klik tombol `"Pesan"` pada Hero Banner `"Paket Kombo Kopi & Croissant"` menghasilkan `productId: 'paket-kombo-kopi-croissant'` — **tidak cocok** dengan slug katalog asli `'combo-sarapan-soreang'` (`v2CatalogStorage.ts:612`), sehingga fitur edit item dari keranjang akan berujung ke halaman *Menu tidak ditemukan*!

3. **[P0 - KRITIS] Voucher/Kupon Palsu (Toast Sukses Tapi Tidak Tersimpan ke Checkout)**
   - **Bukti:**
     - `HomeV2View.vue:74-81, 223, 245`: `appliedVouchers` hanya `ref<Record<string, boolean>>({})` lokal dengan kode fiktif `'diskon-pagi'` dan `'gratis-ongkir'`. Toast menjanjikan *"Potongan otomatis diterapkan saat checkout"*, padahal tidak ada integrasi ke store/storage maupun `v2PromoStorage.ts`.
     - `MenuV2View.vue:399-406, 605`: `isCouponClaimed` hanya `ref(false)` lokal dengan kode hardcode `SANGRAYRASA` yang **tidak terdaftar** di `DEFAULT_V2_PROMOS` (`v2PromoStorage.ts:83-120`).

4. **[P1 - TINGGI] Bug State & Validasi di `ProductDetailV2View.vue`**
   - **Bukti:**
     - `ProductDetailV2View.vue:112-180`: `initializeSelections()` tidak me-reset `quantity.value = 1`, `baristaNotes.value = ''`, dan `isFavorite.value = false` saat `currentProduct.value?.id` berganti (bukan mode edit). Data pesanan produk sebelumnya bocor ke produk berikutnya.
     - `ProductDetailV2View.vue:238-244`: `selectSingleOption()` tidak memungkinkan pengguna membatalkan pilihan (*unselect*) pada grup radio/tab opsional (`minSelections === 0`).
     - `ProductDetailV2View.vue:411, 422`: `router.back()` dipanggil tanpa guard `window.history.length > 1` (jika pengguna membuka tautan share langsung di tab baru, navigasi bisa keluar dari app atau macet). Hal yang sama terjadi di `PreorderV2View.vue:296`.

5. **[P1 - TINGGI] Bug Konversi `BigInt`, Inkonsistensi ID, & Validasi di `PreorderV2View.vue`**
   - **Bukti:**
     - `PreorderV2View.vue:138, 144, 151, 194, 205, 234`: Pemanggilan `BigInt(...)` mentah tanpa `toSafeBigInt` rentan crash `RangeError`/`SyntaxError` jika nilai harga bernilai desimal/kosong.
     - `PreorderV2View.vue:182-260`: `addModalToCart()` tidak memvalidasi `minSelections` addon wajib dan tidak memeriksa `isAvailable === false` pada varian/opsi.
     - `PreorderV2View.vue:232`: Mengisi `productId: prod.id` (UUID), tidak konsisten dengan `MenuV2View.vue:443` dan `ProductDetailV2View.vue:387` yang memakai `productId: prod.slug`.
     - `PreorderV2View.vue:281`: `activeCartItemDetail` selalu menempelkan label hardcode `• Pre-Order` meskipun `cartStore.cartType === 'regular'`.
     - `PreorderV2View.vue:85-91`: `isBatchOpen` tidak mengecek `Number.isNaN(opens.getTime())` / `Invalid Date`.

6. **[P2 - SEDANG] Timer Leak & Duplikasi Sistem Notifikasi di `AccountV2View.vue` + Layout Bug di `NotificationsV2View.vue`**
   - **Bukti:**
     - `AccountV2View.vue:71-78`: `setTimeout` pada `showNotice()` tidak disimpan/di-clear di `onUnmounted`, dan mengabaikan `useToastStore()` yang sudah standar di halaman lain.
     - `NotificationsV2View.vue:50`: Root `<div>` tidak memiliki `max-w-md mx-auto` (melanggar desain mobile-first kolom tengah di `docs/conventions.md:48` dan tidak seragam dengan 5 view lainnya).
     - `NotificationsV2View.vue` (`stores/notifications.ts:35, 37, 60`): Link CTA mengarah ke order fiktif `/v2/tracking?code=SNG-88219` dan `/v2/invoice?code=SNG-88142`.

---

## 2. Audit Inkonsistensi Istilah Food-Delivery & Non-Login (`docs/glossary.md`)

Seluruh temuan di bawah melanggar Kamus Istilah Kanonis (`docs/glossary.md:19-39`) atau bentrok dengan mode Guest Checkout (Non-Login):

| File & Baris | Teks Saat Ini (Non-Standar) | Kategori Pelanggaran | Rekomendasi Kanonis |
| :--- | :--- | :--- | :--- |
| `HomeV2View.vue:144, 147` | `1.250 Poin` / `Poin Ngopi` | Bentrok Non-Login | Hapus / ganti kartu Profil Tamu (`guestProfile`) |
| `HomeV2View.vue:157` | `Gold Member • 50 Beans menuju Free Kopi` | Bentrok Non-Login | Hapus / ganti status kelengkapan Guest Checkout |
| `HomeV2View.vue:359` | `Rekomendasi Barista` | Larangan `Barista` (`glossary.md:30, 38`) | `Rekomendasi Sangray` / `Menu Pilihan` |
| `HomeV2View.vue:360` | `Diracik segar dari biji sangray lokal Soreang` | Larangan `Diracik` (`glossary.md:30`) | `Disiapkan segar setiap hari di Soreang` |
| `MenuV2View.vue:97` | `lower.includes('barista')` | Sisa keyword `barista` di logika badge | Pertahankan fallback atau ganti ke `pilihan` / `unggulan` |
| `ProductDetailV2View.vue:109, 858` | `Catatan untuk Barista` (`baristaNotes`) | Larangan `Barista` (`glossary.md:30, 38`) | `Catatan Pesanan` / `Catatan untuk Dapur` (`orderNote`) |
| `PreorderV2View.vue:385` | `...menu reguler yang siap diseduh hari ini.` | Larangan `diseduh` (`glossary.md:30`) | `...menu reguler yang siap disiapkan hari ini.` |
| `AccountV2View.vue:60` | `Rekomendasi Barista — seimbang dengan espresso` | Larangan `Barista` | `Rekomendasi Dapur — seimbang dengan espresso` |
| `AccountV2View.vue:136` | `Preferensi racikan kopi berhasil disimpan.` | Larangan `racikan` (`glossary.md:21`) | `Preferensi pesanan berhasil disimpan.` |
| `AccountV2View.vue:140` | `Halo Barista Sangray Soreang, saya ingin...` | Larangan `Barista` | `Halo Tim Sangray Soreang, saya ingin...` |
| `AccountV2View.vue:268` | `Aktivitas Saya` | Istilah non-standar | `Pesanan & Promo` |
| `AccountV2View.vue:282` | `Pantau seduhan aktif & riwayat lokal` | Larangan `seduhan` (`glossary.md:30`) | `Pantau pesanan aktif & riwayat lokal` |
| `AccountV2View.vue:393, 712` | `Racikan Kopi Default` | Larangan `Racikan Kopi` | `Preferensi Minuman Default` / `Takaran Gula & Es` |
| `AccountV2View.vue:420` | `Tanya Barista / CS WhatsApp` | Larangan `Barista` | `Hubungi Kasir / CS WhatsApp` |
| `AccountV2View.vue:514` | `...dan racikan favorit Anda...` | Larangan `racikan` | `...dan preferensi pesanan Anda...` |
| `AccountV2View.vue:549` | `...dan preferensi racikan kopi...` | Larangan `racikan kopi` | `...dan preferensi pesanan...` |
| `AccountV2View.vue:776` | `Simpan Preferensi Racikan` | Larangan `Racikan` | `Simpan Preferensi` |
| `NotificationsV2View.vue:260` | `Riwayat Aktivitas` | Istilah non-standar | `Riwayat Notifikasi` |
| `stores/notifications.ts:30-31` *(terkait)* | `sedang diseduh` / `Barista sedang menyiapkan` | Larangan `diseduh` & `Barista` | `sedang disiapkan` / `Dapur sedang menyiapkan` |

---

## 3. Kualitas Sintaks, Animasi/Transisi, A11y, & Kandidat `/role-simplifier`

### A. Audit Ukuran File (`wc -l`) vs Batas Anti God-View (`<= 600–700` baris)

| Berkas | Baris (`wc -l`) | Status Ambang Batas (`conventions.md:51`) | Pemakaian `vaul-vue` vs Modal Manual | Jumlah `transition-all` |
| :--- | :---: | :--- | :--- | :---: |
| `ProductDetailV2View.vue` | **935** | **MELAMPAUI BATAS (+235)** | Memakai drawer terpisah (`V2ShareMenuDrawer`, `V2ProfileQuickDrawer`) | 7 |
| `MenuV2View.vue` | **892** | **MELAMPAUI BATAS (+192)** | Memakai `V2MenuFilterDrawer` | 4 |
| `AccountV2View.vue` | **794** | **MELAMPAUI BATAS (+94)** | 4 `<DrawerRoot>` (`vaul-vue`) ditulis **inline** | 14 |
| `HomeV2View.vue` | 634 | Mendekati batas (karena 4 kartu hardcode copy-paste) | Tidak ada modal | 8 |
| `PreorderV2View.vue` | 613 | Mendekati batas | 2 `<DrawerRoot>` (`vaul-vue`) ditulis **inline** | 1 |
| `NotificationsV2View.vue` | 313 | Aman | Tidak ada modal | 8 |

> **Catatan Modal/Drawer:** Tidak ditemukan custom modal hack (`fixed inset-0` non-vaul) di 6 file target — seluruh drawer di `AccountV2View.vue` dan `PreorderV2View.vue` sudah memakai `vaul-vue` (`DrawerRoot`). Namun seluruhnya ditulis inline di dalam view sehingga membengkakkan ukuran file.

### B. Pelanggaran Anti-AI Slop & A11y (Acuan: Vercel Web Interface Guidelines & `docs/conventions.md:46-48`)

1. **Penggunaan `transition-all` Masif (42 kemunculan di 6 file):**
   - Melanggar larangan `transition: all` (`docs/conventions.md:46`). Terbanyak di `AccountV2View.vue` (14x, mis. `:206, 250, 466, 558, 612, 625, 638, 661, 681, 691, 734, 761, 774`), `HomeV2View.vue` (8x, mis. `:154, 224, 246, 314-347`), `NotificationsV2View.vue` (8x, mis. `:56, 103, 121, 137, 224, 238, 292, 302`), dan `ProductDetailV2View.vue` (7x, mis. `:631, 693, 721, 732, 789, 800, 866`). Wajib diganti ke `transition-colors`, `transition-transform`, atau `transition-[transform,opacity]`.
2. **Elemen Interaktif Non-Semantik Tanpa Keyboard Support:**
   - `NotificationsV2View.vue:175-180` & `:263-268`: `<article @click="notificationStore.markAsRead(item.id)">` tanpa `role="button"`, `tabindex="0"`, maupun `@keydown.enter`.
3. **Target Sentuh Di Bawah 44px (`docs/conventions.md:48`):**
   - Banyak tombol aksi utama berukuran `h-7 w-7` (28px) atau `h-8 w-8` (32px): `HomeV2View.vue:409, 450, 488, 529` (`h-7 w-7`), `ProductDetailV2View.vue:879, 888` (`h-7 w-7` stepper qty), `MenuV2View.vue:729, 821` (`h-8 w-8`), `PreorderV2View.vue:555, 563` (`h-7 w-7`).
4. **Indikator Fokus Hilang (`focus:outline-none`):**
   - Beberapa `<DrawerContent>` memakai `outline-none` / `focus:outline-none` (wajar untuk dialog container), tetapi tombol-tombol standar di seluruh 6 file umumnya belum memiliki `focus-visible:ring-2 focus-visible:ring-[#0F3822]` (hanya card link di `HomeV2View` & `MenuV2View` yang sudah punya).

### C. Kandidat Utama untuk `/role-simplifier` (Dekomposisi & DRY)

1. **`ProductDetailV2View.vue` (935 baris):**
   - Ekstrak blok kustomisasi (Varian + Addon Tab/Radio/Checkbox yang saat ini memakan `:614-853`, ~240 baris dengan banyak duplikasi markup badge/harga antara Radio dan Checkbox) ke `components/v2/product/V2ProductCustomizationCard.vue`.
   - Ekstrak hero image + badge overlay (`:475-528`) dan sticky bottom bar (`:872-921`) atau composable `composables/useProductCustomization.ts`.
2. **`MenuV2View.vue` (892 baris):**
   - Ekstrak kartu produk List & Grid (`:653-833`, ~180 baris) ke `components/v2/menu/V2MenuProductCard.vue`.
   - Ekstrak logika filter taksonomi dinamis (`:118-344`, ~225 baris) ke composable `composables/useMenuCatalogFilter.ts`.
3. **`AccountV2View.vue` (794 baris):**
   - Ekstrak 4 inline `<DrawerRoot>` (`:478-781`, **304 baris**!) ke sub-komponen domain `components/v2/account/` (`V2ProfileEditorDrawer.vue`, `V2DrinkPrefsDrawer.vue`, `V2PrivacyClearDrawers.vue`).
   - Hapus state `phaseNotice` manual (`:38, 71-78, 258-263`) dan pakai `useToastStore()`.
4. **`HomeV2View.vue` (634 baris):**
   - Hapus 4 blok HTML kartu produk copy-paste (`:372-536`, **165 baris**) dan ganti dengan `v-for` dari `loadV2Products()` menggunakan komponen kartu bersama.
5. **Boilerplate Berulang Lintas View (DRY):**
   - Computed `activeCartItemName`, `activeCartItemDetail`, `cartCount`, `isCartBarVisible` diduplikasi identik di **3 file**: `HomeV2View.vue:60-71`, `MenuV2View.vue:409-422`, dan `PreorderV2View.vue:270-282`. Jadikan getter langsung di `useCartStore()` atau di dalam `V2FloatingCartBar.vue`.
   - Utility `toSafeBigInt` diduplikasi di `MenuV2View.vue:37` dan `ProductDetailV2View.vue:41` (dan tidak dipakai di `PreorderV2View.vue`).
   - Class `.no-scrollbar` diduplikasi di `<style scoped>` `HomeV2View.vue:625-634` dan `MenuV2View.vue:884-892` (seharusnya global utility CSS).

---

## Rekomendasi Tindak Lanjut (Handoff)

1. **`role-frontend` (Prioritas P0):**
   - Perbaiki kebocoran segregasi keranjang PO vs Reguler di `ProductDetailV2View.vue` & `HomeV2View.vue` (wajib panggil `cartStore.canAddItem()` + tampilkan konfirmasi ganti keranjang seperti di `PreorderV2View.vue`).
   - Sambungkan `HomeV2View.vue` ke `useGuestProfileStore()`, `v2CatalogStorage.ts`, dan `v2PromoStorage.ts`; hapus kartu Member/Loyalty palsu, dead button, dan voucher/kupon lokal fiktif.
   - Sambungkan `AccountV2View.vue` ke `v2OperationalStorage.ts` (nomor WA & jam operasional) dan `ProductDetailV2View.vue` ke `guestProfile` (atau hapus fitur preferensi yatim).
   - Seragamkan seluruh 18+ pelanggaran istilah agar 100% patuh `docs/glossary.md`.
   - Tambahkan `max-w-md mx-auto` di `NotificationsV2View.vue` dan sambungkan notifikasi ke data lokal aktual.
2. **`role-simplifier` (Prioritas P1):**
   - Pecah 3 God-View (`ProductDetailV2View.vue`, `MenuV2View.vue`, `AccountV2View.vue`) agar seluruh view berada di bawah `<= 600` baris.
   - Bersihkan 42 kemunculan `transition-all` dan konsolidasikan boilerplate `V2FloatingCartBar` / `toSafeBigInt`.
