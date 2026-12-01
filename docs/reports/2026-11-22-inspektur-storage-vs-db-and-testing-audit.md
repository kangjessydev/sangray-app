# Laporan Audit Adversarial Terfokus: Storage vs PostgreSQL DB & 6 Temuan Testing E2E

- **Tanggal:** 2026-11-22
- **Peran:** `role-inspektur` (**MODE AUDIT SAJA / READ-ONLY** — 0 baris kode diubah)
- **Status Kesehatan Sistem:** **PERLU PERBAIKAN KRITIS (Belum Siap Produksi)** — Ditemukan *split-brain* parah antara PostgreSQL DB dan `localStorage`, *silent catch fallback* pada transaksi bisnis, serta layar operasional Admin (`AdminOrdersV2View.vue`) yang belum terhubung ke sumber data mana pun.
- **Acuan:** `docs/reports/2026-11-22-testing-notes.md`, `docs/contract/api-specs.md`, kode aktual `frontend/src/` & `src/modules/`.

---

## Ringkasan Eksekutif (High Signal-to-Noise)

Seluruh endpoint backend PostgreSQL (**Catalog, Promotions, Banners, Operations Settings, Orders, Payments, Auth**) sebenarnya **sudah tersedia dan aktif** di `src/modules/`. Namun sebagian besar layar Frontend V2 masih beroperasi di **`[FRONTEND-ONLY MODE]`** (membaca/menulis `localStorage`), melakukan *hardcode* langsung di komponen UI, atau **menelan error API secara diam-diam (`catch {}`) lalu jatuh ke `localStorage`**.

Dampak paling fatal yang langsung terkonfirmasi:
1. **Katalog Produk & Kategori (`v2CatalogStorage.ts`) 0% terhubung ke DB** — `upsertV2ProductSafe()` membuat ID palsu `prod-<timestamp>-<rand>` (non-UUID).
2. **Checkout (`CheckoutV2View.vue`) diam-diam gagal ke DB** — `POST /checkout` ditolak backend karena `productId` non-UUID / tidak ada di PostgreSQL, error ditelan `catch {}`, lalu order palsu ditulis ke `localStorage`.
3. **Halaman Pesanan Admin (`AdminOrdersV2View.vue`) kosong permanen & bisu** — `USE_ADMIN_ORDERS_DEMO = false`, `orders = ref([])`, **tidak pernah memanggil `GET /admin/orders` maupun `localStorage`**, tidak memiliki *polling* (`setInterval`), dan tidak pernah memanggil `playNotificationBeep()`.
4. **Header & Drawer Outlet Customer (`V2Header.vue`, `V2OutletDrawer.vue`) 100% hardcode** — tidak membaca `GET /operations/settings` maupun `v2OperationalStorage.ts`, sehingga perubahan status tutup toko, profil outlet, dan jadwal 7 hari di Admin tidak pernah tampil di sisi pelanggan.

---

## 1. Peta Audit Storage (`localStorage` vs `sessionStorage` vs `HttpOnly Cookie` vs `PostgreSQL DB`)

### A. Klasifikasi `[BAHAYA / SALAH TEMPAT]` — Wajib 100% PostgreSQL DB (Saat Ini Masih di `localStorage` / Hardcode / Silent Fallback)

| Domain / Data Bisnis | Penyimpanan Saat Ini & Bukti `file:baris` | Endpoint Backend PostgreSQL (Sudah Tersedia) | Bahaya / Akar Masalah |
| :--- | :--- | :--- | :--- |
| **Katalog: Kategori & Produk** | `localStorage` (`sangray_v2_catalog_categories`, `sangray_v2_catalog_products`).<br>• `v2CatalogStorage.ts:6-7, 692-975` (0 pemanggilan `request()`)<br>• `AdminMenuV2View.vue:42, 66-89, 158, 236, 256`<br>• `AdminProductFormV2View.vue:130, 199, 428, 470`<br>• `HomeV2View.vue:116-117, 127-128`<br>• `MenuV2View.vue:62-63, 69-70`<br>• `ProductDetailV2View.vue:55-60` | `GET /catalog`, `GET /catalog/:slug`, `GET/POST/PATCH/DELETE /admin/catalog/categories`, `GET/POST/PATCH/DELETE /admin/catalog/products`, `PATCH /admin/catalog/products/:id/availability` (`src/modules/catalog/catalog.module.ts:241-380`) | **KRITIS.** Produk yang dibuat Admin hanya ada di browser Admin dengan ID palsu `prod-<ts>-<rand>` (`v2CatalogStorage.ts:947`). Pelanggan di perangkat lain tidak melihat menu baru, dan `POST /checkout` selalu gagal validasi DB. |
| **Promo / Voucher & Banner Beranda** | `localStorage` (`sangray_v2_promos`, `sangray_v2_home_banners`).<br>• `AdminPromosV2View.vue:121, 539, 561` (hanya tulis `localStorage`)<br>• `AdminBannerManagerSection.vue:103, 255, 280` (hanya tulis `localStorage`)<br>• `PromoV2View.vue:67, 103` (baca `localStorage`)<br>• `HomeV2View.vue:119, 130` (baca `localStorage`)<br>• `V2HomeBannerCarousel.vue:62` (baca `localStorage`)<br>• `v2PromoStorage.ts:1099` (`fetchPromosAndBannersFromApi` hanya dipanggil di `CheckoutV2View.vue:122`; `evaluateCheckoutPromosViaApi` di baris `1155` **tidak pernah dipanggil**). | `GET /promotions/active`, `POST /promotions/evaluate`, `GET/POST/PATCH/DELETE /admin/promotions` (`promotions.controller.ts:27-93`); `GET /banners`, `GET/POST/PATCH/DELETE /admin/banners` (`banners.controller.ts:23-72`) | **KRITIS.** Promo & banner yang diedit Admin tidak pernah masuk DB dan tidak tampil di HP pelanggan lain. Kalkulasi diskon checkout memakai fungsi lokal (`evaluateCheckoutPromos`) bukan server. |
| **Transaksi Order (Checkout)** | **Silent Fallback ke `localStorage`** (`sangray_v2_pending_payment_<id>`, `sangray_v2_user_orders`).<br>• `CheckoutV2View.vue:811-842`: menembak `POST /checkout`, tetapi `catch {}` di baris `840-842` menelan error diam-diam dan membuat order lokal palsu (`SG-YYYYMMDD-rand4`, `demo-token-...`). | `POST /checkout` (`src/modules/orders/orders.module.ts:46`) | **KRITIS.** User mengira pesanan berhasil padahal gagal masuk PostgreSQL! Memicu *split-brain* antara sisi pelanggan/dashboard (`localStorage`) dan server/admin/kurir (`DB`). |
| **Pembayaran & Bukti Transfer** | **Baca 100% `localStorage` + Silent Fallback saat upload.**<br>• `PaymentV2View.vue:284-302` (`loadOrder` hanya baca `localStorage`, tidak panggil `GET /orders/:orderNumber` / `GET /payments/instructions/:orderNumber`)<br>• `PaymentV2View.vue:513-522` (`POST /orders/:orderNumber/payment-proof` dibungkus `catch {}` lalu simpan base64 gambar ke `localStorage` `sangray_v2_payment_proofs` baris `528-551`). | `GET /payments/instructions/:orderNumber`, `POST /orders/:orderNumber/payment-proof` (`payments.module.ts:267`, `orders.module.ts:94`) | **KRITIS.** Bukti bayar tidak tersimpan di DB jika API gagal; rawan *QuotaExceededError* `localStorage` dan tidak terlihat oleh kasir di perangkat lain. |
| **Lacak Pesanan (`TrackingV2View`) & Daftar Pesanan (`OrdersV2View`)** | **100% `localStorage` (0 panggilan API).**<br>• `TrackingV2View.vue:196-206`: komentar eksplisit `[FRONTEND-ONLY MODE] Baca pesanan dari localStorage tanpa memanggil API backend`.<br>• `OrdersV2View.vue:296-306`: hanya baca `sangray_v2_user_orders` dari `localStorage`. | `GET /orders/:orderNumber` (`orders.module.ts:104`) | **KRITIS.** Status pesanan di HP pelanggan tidak pernah diperbarui secara *real-time* ketika kasir/kurir mengubah status pesanan di PostgreSQL dari perangkat berbeda. |
| **Dashboard Admin (`AdminV2View`)** | **Baca Order, Menu, Promo dari `localStorage`.**<br>• `AdminV2View.vue:50, 108-113`: `orders.value = getStoredUserOrders()` (baca `sangray_v2_user_orders` milik customer di browser yang sama!). | `GET /admin/orders`, `GET /admin/catalog/products`, `GET /admin/promotions` | **KRITIS.** Angka statistik Dashboard Admin hanya mencerminkan order `localStorage` browser lokal, bukan data transaksi aktual di PostgreSQL. |
| **Manajemen Pesanan Admin (`AdminOrdersV2View`)** | **TIDAK TERHUBUNG KE DB MAUPUN `localStorage` (Kosong Permanen) + Mutasi hanya ke `localStorage`.**<br>• `AdminOrdersV2View.vue:55, 74`: `orders = ref([])`, `onMounted` (`350-354`) tidak fetch order.<br>• Mutasi status (`367-596`) hanya ubah array lokal & panggil `syncOrderPatchToCustomerStorage()` (`adminOrderHelpers.ts:358-404` → `localStorage`). | `GET /admin/orders`, `PATCH /admin/orders/:id/status`, `POST /admin/payments/:orderId/confirm` (`orders.module.ts:137-159`, `payments.module.ts:297`) | **KRITIS.** Kasir tidak melihat satu pun pesanan (`0`), tidak bisa memverifikasi pembayaran/mengubah status ke DB, dan tidak ada notifikasi suara. *(Catatan: `AdminOrderDetailV2View.vue:181-346` dan `CourierV2View.vue:404, 518` SUDAH memakai API `/admin/orders` & `/admin/payments`, sehingga terjadi inkonsistensi antar halaman staf).* |
| **Operasional Toko, Jadwal 7 Hari, Profil Outlet, Pembayaran** | **Dual-Write `localStorage` + Fire-and-Forget API + Silent Fallback + Customer UI Hardcode.**<br>• `v2OperationalStorage.ts:708-757`: `fetchOperationalSettingsFromApi()` menelan error (`catch {}`), `syncOperationalSettingsToApi()` selalu mengembalikan `ok: true` walau `PUT /admin/operations/settings` gagal (`synced: false`).<br>• `AdminAccountV2View.vue:202, 227, 248, 280, 323, 340, 353, 365`: memanggil `void syncOperationalSettingsToApi(...)` tanpa `await` dan tanpa cek `res.synced` (toast sukses tetap muncul meski gagal simpan ke DB).<br>• `V2Header.vue:47-53` & `V2OutletDrawer.vue:29, 104-131`: **100% hardcode**, tidak memanggil `GET /operations/settings`. | `GET /operations/settings`, `GET /operations/status`, `PUT /admin/operations/settings` (`operations.module.ts:572-594`) | **TINGGI.** Perubahan status tutup toko, jam buka 7 hari, dan profil outlet di Admin bisa gagal tersimpan ke DB tanpa ketahuan, dan di sisi pelanggan tidak pernah berubah karena `V2Header` & `V2OutletDrawer` masih hardcode. |
| **Profil Pribadi Staf (`AdminAccountV2View`)** | `localStorage` (`sangray_v2_staff_profile`).<br>• `AdminAccountV2View.vue:56, 87, 173`: perubahan nama/HP/email staf hanya disimpan ke `localStorage`, tidak disinkronkan ke tabel `admin_users` di DB. | Belum ada endpoint `PATCH /admin/auth/me` (perlu ditambahkan jika edit profil staf diaktifkan) | **SEDANG.** Perubahan profil staf hilang saat ganti perangkat/browser. |
| **Ulasan Order (`v2OrderReviewStorage.ts`)** | `localStorage` (`sangray_v2_order_reviews`) + fallback diam-diam saat `POST /orders/:orderNumber/review` gagal (`v2OrderReviewStorage.ts:157, 209, 398`). | `POST /orders/:orderNumber/review`, `GET /orders/rating-summary`, `GET /admin/orders/rating-summary` | **SEDANG.** Review tersimpan lokal di browser user bila gagal kirim ke DB, menyebabkan rating lokal vs DB berbeda. |

---

### B. Klasifikasi `[AMAN / TEPAT]` — Data Client-Side Non-Sensitif & Auth Cookie

| Domain / Data | Penyimpanan & Bukti `file:baris` | Status & Penilaian |
| :--- | :--- | :--- |
| **Auth Staf (Admin & Kurir)** | **`HttpOnly Cookie`** via `credentials: 'include'` (`api/client.ts:23`).<br>• `stores/auth.ts:30-49, 72-73`: aktif membersihkan sisa key legacy (`sangray_admin_token`, `sangray_admin_profile`, `sangray_admin_user`) dari `localStorage`.<br>• `stores/auth.ts:105, 130, 153`: `/admin/auth/me`, `/admin/auth/login`, `/admin/auth/logout`.<br>• `StaffLoginV2View.vue:17, 117`: `loginDevDemoOnly` diproteksi `import.meta.env.DEV`. | **[AMAN / TEPAT]** — Sudah mengikuti standar keamanan sesi tanpa menyimpan JWT di `localStorage`. *(Catatan minor: `CourierV2View.vue:405` masih menyisipkan `Authorization: Bearer ${authStore.token}` yang nilainya selalu `''`, aman karena cookie tetap terkirim, tetapi kode mati yang bisa dibersihkan).* |
| **Keranjang Belanja (`stores/cart.ts`)** | In-memory Pinia store (`stores/cart.ts:1-187`, tidak menyimpan data sensitif). | **[AMAN / TEPAT]** — Cocok untuk *guest checkout*. |
| **Auto-fill Profil Guest & Lokasi Peta** | `localStorage` via `stores/guestProfile.ts:70, 127` & `stores/location.ts:40, 49, 58`. | **[AMAN / TEPAT]** — Data kenyamanan *guest* tanpa login (nama, WA, alamat antar default). |
| **Favorit Produk Guest** | `localStorage` (`sangray_v2_favorite_products`) di `v2CatalogStorage.ts:1003, 1019`. | **[AMAN / TEPAT]** — Preferensi lokal pelanggan *guest*. |
| **Voucher Terpilih Sementara** | `localStorage` (`sangray_v2_selected_voucher_code`) di `v2PromoStorage.ts:601, 619`. | **[AMAN / TEPAT]** — State pilihan kode voucher sebelum checkout (validasi diskon tetap wajib dari server). |
| **Notifikasi Lokal Guest & Prompt Review Dismissed** | `localStorage` di `stores/notifications.ts:45, 69` & `v2OrderReviewStorage.ts:219, 238`. | **[AMAN / TEPAT]** — Preferensi UI perangkat lokal. |
| **Preferensi Suara Notifikasi Perangkat** | `localStorage` (`sangray_v2_notification_settings`, `sangray_courier_sound_enabled`) di `v2OperationalStorage.ts:583-611`. | **[AMAN / TEPAT]** — Pengaturan bunyi notifikasi memang spesifik per perangkat kasir/kurir. |
| **Flag UI Sesi Sementara** | `sessionStorage`:<br>• `CheckoutV2View.vue:498, 509` (`EXIT_INTENT_SESSION_KEY`)<br>• `AdminOrdersV2View.vue:84, 108` (`OPENED_ORDERS_SESSION_KEY`) | **[AMAN / TEPAT]** — State UI sementara per tab browser. |

---

## 2. Analisis Mendalam 6 Temuan Testing (`2026-11-22-testing-notes.md`)

### Temuan #1, #2, #3, #4 — Status Toko Tutup, Profil Outlet, & Jadwal 7 Hari Tidak Tersinkron ke Customer

1. **Bukti Hardcode Total di Sisi Customer:**
   - **`V2Header.vue:8-12, 47-53`:** Menerima prop opsional `outletName` dan `storeStatus` (yang tidak pernah diisi dari DB oleh view pemanggil), lalu jatuh ke nilai hardcode:
     - Nama outlet: `'Sangray • Soreang'` (`V2Header.vue:47`).
     - Titik status: `<span class="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />` (`V2Header.vue:51`) — **selalu hijau menyala meski toko tutup!**
     - Jam/status: `'Buka • 16.00 – 22.00'` (`V2Header.vue:52`).
   - **`V2OutletDrawer.vue:28-31, 104-131`:** 100% statis/hardcode (`Sangray Kopi & Culture`, `Outlet Soreang`, badge `Aktif`, `Jl. Sukaramai No. 111, Cingcin, Soreang, Kabupaten Bandung`, `16.00 – 22.00 WIB`, dan URL Google Maps hardcode di baris `29`). Tidak ada *import* dari `v2OperationalStorage.ts` dan tidak ada penampilan jadwal 7 hari.
2. **Kontrak Backend (`GET /operations/settings` & `PUT /admin/operations/settings`):**
   - Backend **SUDAH mendukung** penuh `storeOperations` (`isOpen`, `closedNote`, `weeklySchedule` 7 hari), `deliveryOperations`, `businessProfile` (`storeName`, `outletAddress`, `cashierWhatsapp`, `tagline`), dan `paymentSettings` di `src/modules/operations/operations.dto.ts:70-198` dan `operations.module.ts:582-599`.
   - **Celah Skema untuk Temuan #2 & #4:** `businessProfileSettingsSchema` (`operations.dto.ts:144-151`) saat ini bertipe `.strict()` dan **hanya memiliki 4 kolom** (`storeName`, `outletAddress`, `cashierWhatsapp`, `tagline`) — **belum memiliki** `branchName` (nama cabang), `mapsUrl` / koordinat (`latitude`, `longitude`), ataupun tabel multi-outlet (`outlets`) di DB.
   - **Celah UI Mobile (`AccountBusinessProfileSheet.vue:69`):** Container form hanya memakai `class="p-5 space-y-3.5"` tanpa padding bawah ekstra (`pb-8`), sehingga input terakhir (`WhatsApp Kasir`, baris `100-112`) mepet dengan tombol sticky footer di layar kecil.
   - **Celah Sinkronisasi Admin (`AdminAccountV2View.vue:202, 227, 248, 353`):** Menggunakan `void syncOperationalSettingsToApi(...)` tanpa `await` dan tanpa memeriksa `res.synced`. Jika backend menolak/offline, UI tetap menampilkan toast hijau `"disimpan"`.

---

### Temuan #5 — Split-Brain Order (`AdminV2View` = `1`, `AdminOrdersV2View` = `0`, & Tanpa Suara Notifikasi)

Pelacakan langkah-demi-langkah membuktikan **rantai kegagalan 4 lapis**:

1. **Lapis 1 (Produk dari `localStorage` ber-ID Palsu):**
   - User menambah produk dari `HomeV2View.vue` / `MenuV2View.vue` yang memuat `loadV2Products()` (`v2CatalogStorage.ts:865`). Produk buatan Admin memiliki ID `prod-<timestamp>-<rand>` (`v2CatalogStorage.ts:947`), bukan UUID PostgreSQL.
2. **Lapis 2 (Checkout Gagal ke DB lalu Silent Fallback ke `localStorage`):**
   - `CheckoutV2View.vue:812-826` mengirim `POST /api/v1/checkout`. Backend menolak karena `productId` tidak valid/tidak ada di tabel `products` PostgreSQL.
   - `CheckoutV2View.vue:840-842` menelan error dengan `catch {}` kosong, lalu tetap menulis snapshot order lokal (`#SG-YYYYMMDD-rand4`) ke `localStorage` (`sangray_v2_pending_payment_<id>` dan `sangray_v2_user_orders` di baris `915-939`).
3. **Lapis 3 (Dashboard Admin = `1`, Halaman Pesanan Admin = `0`):**
   - `AdminV2View.vue:109` membaca `orders.value = getStoredUserOrders()` (langsung dari `localStorage` browser yang sama) → menampilkan **`1` Perlu Disiapkan**.
   - `AdminOrdersV2View.vue:55, 74` menginisialisasi `orders = ref([])` (karena `USE_ADMIN_ORDERS_DEMO = false`), dan di `onMounted` (`AdminOrdersV2View.vue:350-354`) **hanya memanggil `syncStoreOperations()`**. **TIDAK ADA pemanggilan `request('/admin/orders')` sama sekali** (berbeda dari dugaan awal di testing notes — kode fetch API-nya memang belum ditulis di `AdminOrdersV2View.vue`, padahal di `CourierV2View.vue:404` dan `AdminOrderDetailV2View.vue:181` sudah ada!). Akibatnya `AdminOrdersV2View.vue` **selalu menampilkan `0`**.
4. **Lapis 4 (Kenapa Notifikasi Suara Tidak Berbunyi):**
   - Hasil grep seluruh `frontend/src/` membuktikan `playNotificationBeep()` (didefinisikan di `v2OperationalStorage.ts:617`) **HANYA** dipanggil di:
     - `CourierV2View.vue:104` (polling 25 detik di baris `670`), dan
     - `AccountNotificationSection.vue:86` (tombol tes bunyi).
   - **`AdminOrdersV2View.vue` TIDAK mengimpor `playNotificationBeep`, TIDAK membaca `loadNotificationSettings()`, dan TIDAK memiliki timer polling (`setInterval`) sama sekali!** Jadi bahkan jika order berhasil masuk PostgreSQL, suara notifikasi di Halaman Pesanan Admin tetap tidak akan pernah berbunyi.

---

### Temuan #6 — Catatan Visual Tambahan

1. **Tracking Topbar (`TrackingV2View.vue:576-606`):**
   - Header adalah `flex items-center gap-3` pada layar sempit (`max-w-md`): tombol back (`w-9`) + judul `<h1 class="... truncate">Lacak Pesanan</h1>` (`baris 587`) + badge status `<span class="... whitespace-nowrap shrink-0">` (`baris 595-605`).
   - Saat teks badge panjang seperti `"Menunggu Verifikasi Kasir"` tampil dengan `shrink-0 whitespace-nowrap`, ia memakan >55% lebar header dan menekan blok judul `flex-1 min-w-0` sehingga `"Lacak Pesanan"` terpotong menjadi `"Lacak Pesa..."`.
2. **Staff Bottom Nav (`V2StaffBottomNav.vue:10`):**
   - Terkonfirmasi persis di baris `10`: `{ label: 'Orderan', path: '/admin/orders', icon: ReceiptText }`.
   - Tidak konsisten dengan judul halaman `AdminOrdersV2View.vue:619` yang sudah memakai `"Pesanan"`.

---

## 3. Rekomendasi Urutan Perbaikan (Phase-Gating)

Mengingat skala perbaikan menyentuh >3 file dan lintas lapisan, disarankan dipecah menjadi 4 fase terpisah:
1. **Fase 1 (Katalog & Promo/Banner → 100% PostgreSQL DB):** Hubungkan `v2CatalogStorage.ts` / Admin Menu / Admin Product Form / Home / Menu / ProductDetail ke `GET /catalog` & `/admin/catalog/*`, serta Admin Promo & Banner ke `/admin/promotions` & `/admin/banners` + hapus *silent fallback* `localStorage` untuk data master.
2. **Fase 2 (Transaksi Order, Pembayaran, Tracking, Dashboard, & Admin Orders + Suara Notif → 100% PostgreSQL DB):**
   - Hapus `catch {}` *silent fallback* di `CheckoutV2View.vue` & `PaymentV2View.vue` (tampilkan error nyata bila gagal).
   - Hubungkan `TrackingV2View.vue`, `AdminV2View.vue`, dan `AdminOrdersV2View.vue` ke API `/orders/:orderNumber` & `/admin/orders` + mutasi status/pembayaran ke backend.
   - Tambahkan polling berkala + `playNotificationBeep()` (menghormati `loadNotificationSettings()`) di `AdminOrdersV2View.vue`.
3. **Fase 3 (Sinkronisasi Operasional, Outlet, & Jadwal 7 Hari):**
   - Perluas skema `businessProfile` (tambah `branchName`, `mapsUrl` / atau tabel `outlets` jika multi-outlet) di backend & frontend.
   - Sambungkan `V2Header.vue` dan `V2OutletDrawer.vue` ke `GET /operations/settings` (status buka/tutup dinamis + indikator warna + jadwal 7 hari lengkap).
   - Tambahkan `await` & validasi error pada `syncOperationalSettingsToApi` di `AdminAccountV2View.vue` & `AdminV2View.vue`, serta tambah padding bawah di `AccountBusinessProfileSheet.vue`.
4. **Fase 4 (Polishing Visual Temuan #6):**
   - Perbaiki layout header `TrackingV2View.vue:576-606` agar judul `"Lacak Pesanan"` tidak terpotong (misal: persingkat label badge di header atau pindahkan badge ke kartu status utama).
   - Ubah label `'Orderan'` → `'Pesanan'` di `V2StaffBottomNav.vue:10`.
