# Laporan Audit-4 — Katalog, Varian, Add-on, Pre-Order & Integritas DB vs Storage

- **Tanggal:** 2026-11-24
- **Peran:** `role-inspektur` (**MODE AUDIT SAJA / READ-ONLY**)
- **Ruang Lingkup:** CRUD Katalog Admin (Kategori, Produk, Varian, Add-on Group/Option), Sistem Pre-Order (`po_batches` & produk PO), Integritas Skema PostgreSQL/Drizzle & Migrasi SQL, Upload Gambar & Media Storage, serta Split-Brain `localStorage` vs PostgreSQL.
- **Standar Acuan (Open Attribution):**
  - *Supabase Postgres Best Practices* (Schema Integrity, Foreign Key Indexing, Migration Hygiene)
  - *OWASP Input Validation & File Upload Cheat Sheet* (URL Scheme Validation, Payload Bounds)
  - *Internal Project Protocol* (`.agents/rules/team-protocol.md` — Schema Mirroring Rule, Anti-Fast-Working)

---

## 1. Ringkasan Eksekutif & Status Kelayakan

**Status Kelayakan Produksi: `TIDAK SIAP RILIS`**

Audit end-to-end (UI ➔ API ➔ Service/Repository ➔ PostgreSQL Schema & Migrasi SQL) menemukan **19 temuan** (**4 CRITICAL**, **6 HIGH**, **5 MEDIUM**, **4 LOW**). Empat temuan **CRITICAL** merupakan blocker produksi mutlak:
1. **Upload foto produk dari Admin UI 100% gagal** karena frontend mengirim Base64 WebP Data URL (~20–160 KB) sementara Zod `catalog.dto.ts` membatasi `imagePath` maksimal **500 karakter** (`400 Bad Request`) dan Express membatasi body **100 KB** (`413 Payload Too Large`).
2. **Rantai migrasi Drizzle rusak untuk fresh DB deploy**: `_journal.json` mereferensikan `0006_overjoyed_rhino` yang tidak ada di disk (di disk: `0006_fluffy_iron_man.sql`), dan migrasi `0007_promotions_po_courier.sql` tidak terdaftar di `_journal.json`.
3. **Ekosistem Pre-Order Batch terputus total**: `poBatchId` hilang dari DTO & UI produk, seluruh 5 endpoint `PreorderController` yatim (tidak pernah dipanggil di frontend), `PreorderV2View.vue` membiarkan `activeBatch = null` selamanya (`isBatchOpen` selalu `true`), serta checkout tidak mengecek `po_batches.is_active` dan hanya mengambil 1 batch acak (`.limit(1)`).
4. **Simpan/Edit Produk di Admin UI tidak atomik**: memecah 1 aksi simpan menjadi puluhan HTTP request `PATCH`/`DELETE`/`POST` terpisah tanpa transaksi DB, sehingga kegagalan di tengah jalan merusak data varian/add-on secara permanen.

| Severity | Jumlah | ID Temuan |
| :--- | :---: | :--- |
| **CRITICAL** | **4** | `C-01`, `C-02`, `C-03`, `C-04` |
| **HIGH** | **6** | `H-01`, `H-02`, `H-03`, `H-04`, `H-05`, `H-06` |
| **MEDIUM** | **5** | `M-01`, `M-02`, `M-03`, `M-04`, `M-05` |
| **LOW** | **4** | `L-01`, `L-02`, `L-03`, `L-04` |
| **Total** | **19** | — |

---

## 2. Matriks Integritas Skema & Katalog (DB vs Migrasi vs Backend vs Frontend)

| Entitas / Fitur | Skema Drizzle (`schema.ts`) | Migrasi SQL (`migrations/`) | Backend API & DTO | Frontend UI & Storage | Status Integritas |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Upload Foto Produk** | `products.image_path` (`text`) | Ada (`0000_initial.sql`) | `catalog.dto.ts:116` `max(500)` + Express limit `100kb` | `ProductIdentitySection.vue:92` kirim Base64 WebP (~20k–160k char) | **PUTUS TOTAL (`C-01`)** |
| **Relasi Produk ➔ PO Batch** | `products.po_batch_id` (FK `po_batches.id`) | Ada (`0005_clever_the_twelve.sql`) | **HILANG** di `createProductSchema` / `updateProductSchema` (`.strict()`) | **HILANG** di `AdminProductFormV2View.vue` & `v2CatalogApi.ts` | **PUTUS TOTAL (`C-03`)** |
| **Manajemen & Tampilan PO Batch** | `po_batches` (tanpa CHECK `max_quota > 0`) | Ada (`0005`), tapi `orders` tanpa `po_batch_id` | 5 endpoint `PreorderController` ada; `getActiveBatch` tak filter `poBatchId` & tak hitung kuota | **0 panggilan API** di seluruh frontend; `activeBatch` selalu `null` | **PUTUS TOTAL (`C-03`, `H-02`)** |
| **Migrasi Drizzle Fresh DB** | 21 tabel di `schema.ts` | `_journal.json` menunjuk `0006_overjoyed_rhino` (hilang); `0007_promotions_po_courier.sql` tidak terdaftar | Runtime query `promotions.po_batch_id` akan gagal di fresh DB | — | **RUSAK (`C-02`)** |
| **Edit Produk + Varian + Add-on** | `products`, `product_variants`, `product_addon_groups`, `product_addon_options` | Ada (`0000`, `0007_v2_schema_alignment`) | `PATCH /products/:id` omit `variants` & `addonGroups` | `saveAdminProductFull` loop puluhan request tanpa transaksi | **NON-ATOMIK (`C-04`)** |
| **Rating, Ulasan & Best Seller Produk** | **TIDAK ADA KOLOM** di `products` | Tidak ada | **TIDAK ADA** di `catalog.dto.ts` | Ada UI lengkap (`ProductReviewSection.vue`) ➔ dibuang saat submit | **SILENT DROP (`H-06`)** |
| **CRUD Kategori Admin** | `categories` (`name`, `slug`, `description`, `image_path`, `sort_order`, `is_active`) | Ada (`0000_initial.sql`) | Semua kolom didukung di DTO | `AdminMenuV2View.vue` hanya input `name`; `mapApiCategory` buang `imagePath` | **TIDAK CERMIN (`H-06`)** |
| **Harga Varian (`priceAdjustment`)** | `bigint` bertanda, tanpa CHECK relatif ke `products.price` | Ada (`0000_initial.sql`) | `signedBigInt` tanpa batas bawah relatif ke `price` | `ProductVariantEditorSheet.vue` izinkan minus berapapun | **RENTAN CRASH 500 (`H-01`)** |
| **Restore Cart / Pesan Lagi** | `order_items` (`product_id` `ON DELETE SET NULL`), `order_item_addons` (`addon_option_id`) | Ada (`0000_initial.sql`) | `POST /checkout` wajib `addonOptionId` valid & produk tersedia | `PaymentV2View.vue:470-503` baca `localStorage`/order lama tanpa revalidasi + salah map `a.optionId \|\| a.id` | **RUSAK (`H-04`)** |
| **Banner Junction (`banner_products`, `banner_promotions`)** | Tanpa PK / Unique `(banner_id, product_id)` | Sama di `0006_fluffy_iron_man.sql` | Mengandalkan aplikasi | — | **RENTAN DUPLIKAT (`M-01`)** |

---

## 3. Daftar Temuan Audit

### A. CRITICAL

#### [C-01] Upload Foto Produk dari Admin UI 100% Gagal (`400 Bad Request` / `413 Payload Too Large`), Tanpa Media Storage, & Tanpa Validasi Skema URL
- **Lokasi:**
  - `frontend/src/components/v2/admin/product-form/ProductIdentitySection.vue:92-93`
  - `frontend/src/utils/imageWebp.ts:53-115`
  - `src/modules/catalog/catalog.dto.ts:42, 116`
  - `src/main.ts:11-39`
  - `src/modules/banners/banners.dto.ts:21-26, 45-50`
- **Deskripsi Masalah:**
  1. Saat admin mengunggah foto produk dari perangkat, `ProductIdentitySection.vue:92` memanggil `compressImageToWebpDataUrl(file, { maxWidth: 1000, quality: 0.82 })` yang menghasilkan string Data URL Base64 (`data:image/webp;base64,...`) dengan panjang umumnya **20.000–160.000 karakter** (15–120 KB), lalu mengirimkannya di field `imagePath`.
  2. Di backend, `createProductSchema` dan `updateProductSchema` (`src/modules/catalog/catalog.dto.ts:116`) mendefinisikan `imagePath: z.string().trim().max(500).nullable().optional()`. String Data URL pasti melampaui 500 karakter dan **ditolak 100% dengan `400 Bad Request`**.
  3. Kalaupun batas `max(500)` diperbesar, `src/main.ts` tidak mengatur limit body parser Express (default **100 KB**), sehingga foto > ~70 KB tetap akan gagal **`413 Payload Too Large`** (`[Irisan Audit-3 C-03]`).
  4. Backend tidak memiliki modul upload file / object storage (0 penggunaan `multer`/storage di `src/`). Menyimpan Base64 langsung ke kolom `TEXT` akan membengkakkan respons `GET /catalog?limit=100` hingga puluhan MB per request.
  5. Baik `catalog.dto.ts:42, 116` maupun `banners.dto.ts:21-26, 45-50` tidak memvalidasi protokol URL — menerima string berbahaya seperti `javascript:...`, `data:image/svg+xml,...`, atau `data:text/html,...`.
- **Skenario Eksploitasi / Reproduksi:**
  1. Buka `/admin/menu/new`, klik bingkai unggah foto, pilih file JPG/PNG apapun.
  2. Frontend menampilkan toast sukses `"Foto dikonversi ke WebP (42 KB)"`.
  3. Klik **Simpan Menu** ➔ `POST /api/v1/admin/catalog/products` gagal dengan `400 Bad Request` (`imagePath` melebihi 500 karakter).
- **Dampak:** Fitur utama unggah foto menu di Admin benar-benar tidak dapat digunakan di produksi; potensi payload bloat fatal dan injeksi skema URL berbahaya.
- **Rekomendasi Perbaikan:** Bangun endpoint upload media terdedikasi (`POST /api/v1/admin/media/upload` via `multipart/form-data` dengan validasi MIME + magic bytes JPEG/PNG/WebP, limit ukuran eksplisit, penyimpanan ke GCS/S3/R2 atau disk terisolasi + pembersihan orphan file), dan simpan hanya URL `https://` / path relatif tervalidasi di `imagePath` dan `banners.imageUrl`.

---

#### [C-02] Rantai Migrasi Drizzle Rusak untuk Fresh DB Deploy (`ENOENT 0006_overjoyed_rhino.sql` & Migrasi Yatim `0007_promotions_po_courier.sql`)
- **Lokasi:**
  - `src/database/migrations/meta/_journal.json:48-60`
  - `src/database/migrations/0006_fluffy_iron_man.sql`
  - `src/database/migrations/0007_promotions_po_courier.sql`
  - `src/database/migrations/0007_v2_schema_alignment.sql:49, 60-61`
- **Deskripsi Masalah:**
  1. `_journal.json:51` mendaftarkan entri `idx: 6` dengan tag `"0006_overjoyed_rhino"`, padahal berkas SQL yang ada di repositori adalah `0006_fluffy_iron_man.sql`. Ketika Drizzle migrator dijalankan pada database kosong (staging/production/CI), migrator langsung crash `ENOENT: no such file or directory, open '.../0006_overjoyed_rhino.sql'`.
  2. Berkas `0007_promotions_po_courier.sql` (yang menambahkan kolom `promotions.po_batch_id`, `promotions.applicable_courier`, `promotions.is_auto_apply`, FK ke `po_batches`, dan constraint `promotions_courier_ck`) **tidak terdaftar di `_journal.json`**, sehingga tidak pernah dieksekusi saat migrasi otomatis.
  3. Di `0007_v2_schema_alignment.sql:49, 60, 61`, perintah `ALTER TABLE ... ADD CONSTRAINT` tidak dibungkus guard `IF NOT EXISTS` (berbeda dari baris 50–58 dan 62–76), sehingga gagal jika migrasi perlu dijalankan ulang. *(Catatan: `[Irisan Audit-1 H-03]` constraint lama `admin_users_role_check` dari `0000_initial.sql:7` juga belum di-drop).*
- **Skenario Eksploitasi / Reproduksi:**
  1. Provision database PostgreSQL kosong baru, lalu jalankan migrasi Drizzle.
  2. Migrasi gagal pada langkah `0006_overjoyed_rhino`.
  3. Jika pun `0006` diperbaiki manual, `0007_promotions_po_courier.sql` terlewati sehingga seluruh query ke tabel `promotions` crash dengan `error: column "po_batch_id" does not exist`.
- **Dampak:** Deployment ke lingkungan baru (production/staging/DR) dan pipeline CI/CD pasti gagal total.
- **Rekomendasi Perbaikan:** Sinkronkan `_journal.json` dengan berkas migrasi aktual (rename/align `0006`, daftarkan `0007_promotions_po_courier` sebagai urutan migrasi sah atau gabungkan secara bersih), bungkus seluruh `ADD CONSTRAINT` agar idempoten, dan uji migrasi dari DB kosong di CI.

---

#### [C-03] Ekosistem Pre-Order Batch Terputus Total End-to-End: `poBatchId` Hilang di DTO/UI Katalog, Seluruh Endpoint `PreorderController` Yatim, & Bypass `isActive` / Lintas-Batch di Checkout
- **Lokasi:**
  - `src/database/schema.ts:43` (`products.po_batch_id`)
  - `src/modules/catalog/catalog.dto.ts:110-137` (`createProductSchema` / `updateProductSchema` `.strict()` tanpa `poBatchId`)
  - `src/modules/preorder/preorder.controller.ts:29-64` (5 endpoint yatim)
  - `src/modules/preorder/preorder.service.ts:25-159` (`getActiveBatch` tidak filter `poBatchId` & tidak hitung `bookedCount`)
  - `src/modules/orders/orders.repository.ts:270-300` (tidak cek `matchedPoBatch.isActive`, `.limit(1)` pada multi-batch)
  - `frontend/src/views/PreorderV2View.vue:41, 100-125, 398` (`activeBatch = ref(null)` selamanya)
  - `frontend/src/views/HomeV2View.vue:125` (`activePoBatch = ref(null)` selamanya)
- **Deskripsi Masalah:**
  1. **Putus Katalog ➔ PO Batch:** `createProductSchema` & `updateProductSchema` menggunakan `.strict()` tanpa menyertakan `poBatchId`. `AdminProductFormV2View.vue` dan `v2CatalogApi.ts` juga tidak memiliki input `poBatchId`. Akibatnya, produk PO buatan admin selalu memiliki `po_batch_id = NULL`, tidak pernah terikat ke jendela waktu `po_batches`, dan tidak pernah cocok dengan promo khusus PO (`orders.repository.ts:390-391`).
  2. **5 Endpoint Pre-Order 100% Yatim:** Tidak ada satu pun panggilan ke `GET /preorder/active-batch` maupun `/admin/preorder/batches` di seluruh `frontend/src/`. `PreorderV2View.vue:41` membiarkan `activeBatch = null`, sehingga `isBatchOpen` (`baris 101`: `if (!activeBatch.value) return true`) **selalu `true`** meski tidak ada batch aktif!
  3. **Query `getActiveBatch` Salah & Tanpa Kuota:** `PreorderService.getActiveBatch()` (`preorder.service.ts:62-68`) hanya memfilter `eq(products.isPreorder, true)` tanpa memfilter `eq(products.poBatchId, batch.id)`, sehingga produk dari batch lain/tutup ikut tampil. Selain itu tidak ada perhitungan `bookedCount`/`remainingQuota`, dan tabel `orders` bahkan tidak punya kolom `po_batch_id` (`[Irisan Audit-2 C-02]`).
  4. **Bypass `isActive` & Lintas-Batch di Checkout:** Di `orders.repository.ts:274-299`, validasi PO **tidak memeriksa `matchedPoBatch.isActive`** — batch yang sudah dinonaktifkan/dibatalkan admin tetap bisa di-checkout selama `now <= orderClosesAt`! Lebih parah, `.limit(1)` pada `inArray(poBatches.id, batchIds)` membuat pesanan berisi 2 produk dari batch berbeda (1 batch buka, 1 batch tutup/nonaktif) hanya memvalidasi 1 batch acak.
- **Skenario Eksploitasi / Reproduksi:**
  1. Admin membuat produk PO lewat `/admin/menu/new` ➔ tidak ada pilihan batch ➔ `po_batch_id = NULL` ➔ pelanggan bebas memesan kapan saja di luar jendela PO.
  2. Admin menonaktifkan batch (`PATCH /admin/preorder/batches/:id` `{ isActive: false }`) sebelum `orderClosesAt` ➔ pelanggan mengirim `POST /checkout` untuk produk batch tersebut ➔ **BERHASIL (201 Created)** karena `isActive` tidak dicek.
  3. Pelanggan mencampur produk dari Batch A (tutup) + Batch B (buka) ➔ karena `.limit(1)`, jika Postgres mengembalikan Batch B terlebih dahulu, produk Batch A yang sudah tutup lolos checkout.
- **Dampak:** Fitur Pre-Order Batch secara fungsional lumpuh di sisi admin & pelanggan, sementara validasi backend dapat di-bypass untuk memesan batch nonaktif/tutup tanpa batas kuota.
- **Rekomendasi Perbaikan:** Tambahkan `poBatchId` (UUID opsional + verifikasi eksistensi batch) ke DTO & form produk; bangun UI manajemen batch PO di admin dan hubungkan `PreorderV2View`/`HomeV2View` ke `GET /preorder/active-batch`; perbaiki `getActiveBatch` agar memfilter `poBatchId` dan menghitung `bookedCount` secara akurat dari `orders` (mengecualikan `cancelled`); tambahkan kolom `orders.po_batch_id`, cek `isActive === true`, dan tolak keranjang lintas-batch di `orders.repository.ts`.

---

#### [C-04] Update Produk Beserta Varian & Add-on di Admin Non-Atomik (Puluhan HTTP Request Tanpa Transaksi) → Korupsi Data & Hilang Varian Permanen
- **Lokasi:**
  - `frontend/src/utils/v2CatalogApi.ts:609-788`
  - `src/modules/catalog/catalog.dto.ts:134-137`
  - `src/modules/catalog/catalog.module.ts:300-382`
- **Deskripsi Masalah:**
  1. Karena `PATCH /admin/catalog/products/:id` (`updateProductSchema`) meng-omit `variants` dan `addonGroups`, `saveAdminProductFull()` di `v2CatalogApi.ts:655-788` melakukan sinkronisasi dari sisi klien lewat **puluhan HTTP request berurutan tanpa transaksi**: `PATCH product` ➔ `DELETE variants` ➔ `PATCH/POST variants` ➔ `DELETE addon-groups` ➔ `PATCH addon-groups` ➔ `DELETE addon-options` ➔ `PATCH/POST addon-options`.
  2. Mode CREATE dengan `visibleVariantIds` (`v2CatalogApi.ts:609-649`) juga non-atomik: membuat produk + varian dulu lewat `POST /products`, lalu loop `POST /addon-groups` satu per satu.
  3. Jika terjadi error di tengah jalan (koneksi terputus, token kedaluwarsa, atau `409 Conflict` saat admin menukar nama dua varian seperti `"Iced"` ↔ `"Hot"` yang menabrak `UNIQUE(product_id, name)`), seluruh `DELETE` dan `PATCH` sebelumnya **sudah ter-commit permanen di PostgreSQL**, meninggalkan data katalog dalam keadaan korup/setengah hilang!
- **Skenario Eksploitasi / Reproduksi:**
  1. Buka produk yang punya varian `Iced` dan `Hot`, serta 2 grup add-on.
  2. Tukar nama `Iced` menjadi `Hot` dan `Hot` menjadi `Iced` (atau hapus 1 varian dan ubah grup add-on hingga melanggar validasi).
  3. Klik **Simpan** ➔ `PATCH` produk dan `DELETE` varian sukses, lalu `PATCH` varian pertama gagal `409 Conflict` (`product_variants_product_name_uq`). Varian yang terhapus tidak bisa kembali dan add-on gagal tersimpan.
- **Dampak:** Korupsi katalog produksi dan hilangnya konfigurasi varian/add-on secara permanen hanya dari kegagalan jaringan atau edit normal admin.
- **Rekomendasi Perbaikan:** Sediakan satu endpoint atomik `PUT /admin/catalog/products/:id` (atau perluas `PATCH`) serta dukung pemetaan `visibleVariantIds` (mis. via temp key/index) di `POST /admin/catalog/products` yang mengeksekusi seluruh diff produk + varian + grup + opsi di dalam **satu `db.transaction()`** di backend.

---

### B. HIGH

#### [H-01] Varian dengan `priceAdjustment` Negatif Berlebih Menghasilkan Harga Unit Negatif & Crash `HTTP 500` (`23514`) Saat Checkout
- **Lokasi:**
  - `src/modules/catalog/catalog.dto.ts:10-12, 53`
  - `src/modules/catalog/catalog.module.ts:118-187`
  - `src/modules/orders/orders.repository.ts:229, 241`
  - `src/database/schema.ts:151` (`order_items_values_ck`)
  - `frontend/src/components/v2/admin/product-form/ProductVariantEditorSheet.vue:70-95`
- **Deskripsi Masalah:** `priceAdjustment` bertipe `signedBigInt` tanpa validasi bahwa `product.price + variant.priceAdjustment >= 0n` (baik saat create/update varian maupun saat admin menurunkan `product.price`). Di `orders.repository.ts:229`, `unitPrice = basePrice + variantAdjustment + addonsPrice` langsung di-insert ke `order_items.unit_price_snapshot` yang memiliki `CHECK (unit_price_snapshot >= 0)`.
- **Skenario Eksploitasi / Reproduksi:**
  1. Admin membuat produk seharga `Rp 20.000` dengan varian `Small` ber-`priceAdjustment = -25000` (atau menurunkan harga produk dari `30.000` ke `15.000` padahal ada varian `-20.000`).
  2. Pelanggan checkout tanpa addon ➔ `unitPrice = -5000n` ➔ PostgreSQL menolak `order_items_values_ck` (`23514`) ➔ **`500 Internal Server Error`**.
  3. Jika pelanggan menambahkan addon `Rp 6.000` ➔ `unitPrice = Rp 1.000` (varian negatif mensubsidi harga addon secara diam-diam!).
- **Dampak:** Crash checkout `HTTP 500` dan kebocoran harga/subsidi tidak disengaja pada add-on.
- **Rekomendasi Perbaikan:** Validasi di `CatalogService` (`createProduct`, `updateProduct`, `createVariant`, `updateVariant`) dan `ProductVariantEditorSheet.vue` bahwa `product.price + variant.priceAdjustment >= 0n`, serta tambahkan guard `basePrice + variantAdjustment >= 0n` di `orders.repository.ts`.

---

#### [H-02] Celah Validasi `PreorderService` & `preorder.dto.ts`: `updatePoBatchSchema` Bypass `orderClosesAt > orderOpensAt`, `deliveryDate` Tidak Divalidasi Kalender/Urutan (`HTTP 500`), & Tanpa `ParseUUIDPipe`
- **Lokasi:**
  - `src/modules/preorder/preorder.dto.ts:3-36`
  - `src/modules/preorder/preorder.service.ts:180-238`
  - `src/modules/preorder/preorder.controller.ts:51-64`
  - `src/database/schema.ts:32, 38`
- **Deskripsi Masalah:**
  1. `updatePoBatchSchema` (`preorder.dto.ts:35`) tidak memiliki `.refine()` dan tanpa `.strict()`. `PreorderService.updateBatch()` tidak membandingkan `nextCloses > nextOpens` (termasuk jika hanya salah satu yang diubah) dan tidak menangkap error PG `23514` (`po_batches_period_ck`) ➔ crash **`HTTP 500`**.
  2. `deliveryDate` hanya divalidasi regex `/^\d{4}-\d{2}-\d{2}$/` sehingga tanggal mustahil seperti `"2026-02-31"` lolos Zod lalu crash PG `22008` **`HTTP 500`**, dan tidak ada validasi bahwa `deliveryDate` harus `>=` tanggal `orderClosesAt`.
  3. `@Param('id')` pada `PATCH`/`DELETE /admin/preorder/batches/:id` tidak divalidasi UUID ➔ ID acak memicu PG `22P02` **`HTTP 500`**.
  4. Kolom `po_batches.max_quota` di `schema.ts:32` tidak memiliki DB constraint `CHECK (max_quota IS NULL OR max_quota > 0)`.
  5. `[Irisan Audit-1 H-01]` `PreorderController` tidak memakai `RolesGuard`/`@Roles`, sehingga role `courier` dapat membuat/mengubah/menghapus batch PO.
- **Skenario Eksploitasi / Reproduksi:** Kirim `PATCH /api/v1/admin/preorder/batches/<id>` dengan `{ "orderClosesAt": "2020-01-01T00:00:00Z" }` atau `{ "deliveryDate": "2026-02-31" }` atau ID `"abc"` ➔ server mengembalikan `500 Internal Server Error`.
- **Dampak:** Instabilitas API admin PO, data batch PO inkonsisten (tanggal kirim sebelum tanggal tutup), dan eskalasi hak akses.
- **Rekomendasi Perbaikan:** Tambahkan `.strict()`, validasi kalender riil & `deliveryDate >= orderClosesAt`, validasi period lintas-field di `updateBatch`, `ParseUUIDPipe`, `CHECK (max_quota IS NULL OR max_quota > 0)` di DB, serta `@Roles('owner', 'manager')`.

---

#### [H-03] Integritas Add-on Group & `visibleVariantIds` Rapuh: Grup Wajib Tanpa Opsi, Hapus Opsi Terakhir, & Orphan `visibleVariantIds`
- **Lokasi:**
  - `src/modules/catalog/catalog.dto.ts:75-108`
  - `src/modules/catalog/catalog.module.ts:189-238`
- **Deskripsi Masalah:**
  1. `createAddonGroupSchema:93` hanya menolak `minSelections >= 1` bila `d.options !== undefined && d.options.length === 0`. Jika klien mengirim grup wajib tanpa properti `options` (`undefined`), validasi lolos dan tercipta grup wajib ber-0 opsi!
  2. `deleteAddonOption` (`catalog.module.ts:234-238`) dan `updateAddonGroup` (`204-214`) tidak memeriksa apakah sisa opsi yang tersedia (`isAvailable = true`) masih `>= minSelections`. Menghapus opsi terakhir pada grup wajib membuat produk **tidak bisa dibeli sama sekali** di `ProductDetailV2View` / `PreorderV2View`.
  3. `visibleVariantIds` (`catalog.dto.ts:81`) menerima array string bebas tanpa validasi UUID maupun verifikasi bahwa varian tersebut milik `productId` terkait. Saat varian dihapus lewat `DELETE /admin/catalog/variants/:id` (`catalog.module.ts:189-193`), backend tidak membersihkan ID varian yang terhapus dari `product_addon_groups.visible_variant_ids` (meninggalkan *orphan ID*).
  4. `displayType: 'radio' | 'tab'` tidak dilarang memiliki `maxSelections > 1`.
- **Skenario Eksploitasi / Reproduksi:** Admin membuat grup `"Level Gula"` (`minSelections: 1, maxSelections: 1`) dengan 1 opsi lalu menghapus opsi tersebut via `DELETE /admin/catalog/addon-options/:id` ➔ sukses `200 OK`, namun tombol "Tambah ke Keranjang" pelanggan terkunci permanen.
- **Dampak:** Produk di katalog publik rusak/tidak dapat dibeli dan grup add-on menunjuk ke varian fiktif/milik produk lain.
- **Rekomendasi Perbaikan:** Wajibkan `options.length >= minSelections` pada `createAddonGroupSchema`, cek sisa opsi pada `updateAddonGroup`/`deleteAddonOption`, validasi `visibleVariantIds` terhadap varian milik produk, dan bersihkan `visibleVariantIds` di dalam transaksi saat `deleteVariant`.

---

#### [H-04] Split-Brain Keranjang & "Pesan Lagi" Tanpa Revalidasi Katalog Server + Bug Mapping `addonOptionId` di `PaymentV2View.vue`
- **Lokasi:**
  - `frontend/src/views/PaymentV2View.vue:470-507`
  - `frontend/src/views/CheckoutV2View.vue` (0 pemanggilan `fetchPublicCatalog`)
  - `frontend/src/stores/cart.ts:63-187`
- **Deskripsi Masalah:**
  1. Saat pelanggan menekan tombol pesan ulang / restore cart di `PaymentV2View.vue:470-503`, item diambil langsung dari `localStorage` (`sangray_v2_pending_payment_*` / `sangray_v2_user_orders`) atau snapshot order lama dan dimasukkan mentah ke `cartStore` **tanpa mencocokkan dengan katalog live PostgreSQL**. Jika produk sudah dihapus (`productId = null`), dinonaktifkan, stok habis, atau harga berubah, data basi masuk ke keranjang.
  2. Di `PaymentV2View.vue:481`: `optionId: String(a.optionId || a.id || '')` **tidak membaca `a.addonOptionId`**. Pada respons order API, `a.id` adalah UUID tabel `order_item_addons`, bukan UUID `product_addon_options`. Saat user checkout ulang, backend pasti menolak dengan `400 Opsi addon tidak ditemukan`.
  3. Di `CheckoutV2View.vue`, tidak ada mekanisme revalidasi item `cartStore` terhadap katalog server saat halaman dibuka (`[Irisan Audit-2 L-03]`). Jika admin menonaktifkan/mengubah harga produk saat pelanggan masih menyimpan item di keranjang, pelanggan baru mendapat error mentah setelah menekan tombol bayar.
- **Skenario Eksploitasi / Reproduksi:**
  1. Buat pesanan berisi kopi + add-on Oatmilk, biarkan pembayaran kedaluwarsa, lalu klik "Pesan Lagi" di `PaymentV2View.vue`.
  2. `cartStore` terisi `optionId = order_item_addons.id`.
  3. Klik Checkout ➔ gagal `400 Opsi addon tidak ditemukan atau sedang tidak tersedia`.
- **Dampak:** Alur "Pesan Lagi" pada pembayaran kedaluwarsa rusak 100% untuk produk ber-addon dan memicu gagal checkout mendadak akibat data katalog basi.
- **Rekomendasi Perbaikan:** Gunakan `a.addonOptionId || a.optionId` dan revalidasi seluruh item terhadap `fetchPublicCatalog()` sebelum mengembalikan ke `cartStore` (serta revalidasi ringan saat masuk `CheckoutV2View.vue`, dengan notifikasi jelas jika ada perubahan harga/ketersediaan).

---

#### [H-05] Hard-Delete Kategori & Produk Tanpa Proteksi Relasi Aktif: Produk Jadi Yatim (`category_id = NULL`) & Referensi Histori Order Hilang (`product_id = NULL`)
- **Lokasi:**
  - `src/modules/catalog/catalog.module.ts:102-106, 160-168`
  - `src/modules/catalog/catalog.repository.ts:61-103`
  - `src/database/schema.ts:42, 145-146, 155`
  - `frontend/src/views/AdminMenuV2View.vue:326-365`
- **Deskripsi Masalah:**
  1. `DELETE /admin/catalog/categories/:id` langsung menghapus baris kategori tanpa memeriksa apakah masih ada produk di dalamnya. Akibat FK `ON DELETE SET NULL` (`schema.ts:42`), semua produk di kategori itu berubah menjadi `category_id = NULL` ("Tanpa Kategori") dan tidak bisa ditemukan via filter kategori pelanggan.
  2. `DELETE /admin/catalog/products/:id` langsung melakukan hard-delete meskipun produk pernah dipesan (`order_items`). Akibat `ON DELETE SET NULL`, `order_items.product_id`, `variant_id`, dan `order_item_addons.addon_option_id` berubah menjadi `NULL` — memutus fitur "Pesan Lagi" (`TrackingV2View` & `PaymentV2View`) serta analitik produk terlaris, padahal kolom `products.is_active` sudah tersedia untuk arsip/soft-delete.
  3. `CatalogRepository.listProducts` (`catalog.repository.ts:61-103`) pada `publicMode = true` tidak memeriksa apakah kategori produk masih `isActive = true`. Produk yang kategorinya dinonaktifkan tetap tampil di katalog publik.
- **Skenario Eksploitasi / Reproduksi:** Admin menghapus kategori "Signature" yang berisi 5 produk ➔ sukses `200 OK`, ke-5 produk kehilangan kategori (`category_id = NULL`). Admin menghapus produk best-seller yang sudah punya 100 order ➔ seluruh `order_items.product_id` menjadi `NULL`.
- **Dampak:** Hilangnya organisasi katalog, rusaknya fitur reorder pelanggan, dan hilangnya integritas analitik penjualan historis.
- **Rekomendasi Perbaikan:** Tolak hapus kategori (`409 Conflict`) jika masih memiliki produk terkait; ubah aksi hapus produk yang sudah pernah dipesan menjadi arsip/soft-delete (`isActive = false`, `isAvailable = false`) atau tolak hard-delete bila ada referensi `order_items`; dan filter `categories.isActive = true` (atau `categoryId IS NULL`) pada katalog publik.

---

#### [H-06] Pelanggaran Schema Mirroring Dua Arah di Admin Form: Silent Drop "Rating & Ulasan" & "Best Seller" Produk + Kategori Admin Hanya Input Nama
- **Lokasi:**
  - `frontend/src/views/AdminProductFormV2View.vue:76, 79-81, 490-513`
  - `frontend/src/components/v2/admin/product-form/ProductReviewSection.vue:1-200`
  - `frontend/src/views/AdminMenuV2View.vue:58-63, 244-319`
  - `frontend/src/utils/v2CatalogApi.ts:179-190`
- **Deskripsi Masalah:**
  1. **Silent Drop (UI ➔ API/DB):** `AdminProductFormV2View.vue` menampilkan section penuh `ProductReviewSection.vue` (slider Rating Bintang `0.0–5.0` & Total Ulasan) serta state `categorySubtitle` dan `isBestSeller`. Namun `handleSubmit()` (`baris 490-513`) **tidak mengirim field-field ini sama sekali**, dan tabel `products` memang tidak memiliki kolomnya. Admin yang mengubah rating/ulasan mendapat toast `"Menu diperbarui"`, padahal data langsung hilang saat reload.
  2. **Sunat Skema Kategori (DB ➔ UI):** Tabel `categories` memiliki `name`, `slug`, `description`, `image_path`, `sort_order`, `is_active`, tetapi BottomSheet Kelola Kategori di `AdminMenuV2View.vue` hanya menyediakan input **`name`**. Admin tidak bisa mengisi deskripsi, gambar kategori, mengurutkan kategori, atau menonaktifkan kategori (`isActive`). Selain itu, `mapApiCategory` (`v2CatalogApi.ts:179-190`) membuang `row.imagePath`.
  3. Saat edit nama kategori (`AdminMenuV2View.vue:306-309`), `slug` otomatis ditimpa (`slugifyV2(name)`), yang rawan bentrok `409 Conflict` jika slug sudah terpakai atau mematahkan tautan.
- **Skenario Eksploitasi / Reproduksi:** Buka `/admin/menu/:id/edit`, geser slider Rating ke `4.9` dan isi Total Ulasan `1400`, klik **Simpan Menu** ➔ toast sukses tampil ➔ buka kembali halaman edit ➔ Rating kembali `0.0` dan Total Ulasan kosong.
- **Dampak:** Menyesatkan operasional admin (data yang diisi hilang diam-diam) dan melumpuhkan pengelolaan metadata kategori.
- **Rekomendasi Perbaikan:** Hapus `ProductReviewSection.vue` dari form produk (karena rating seharusnya dihitung riil dari tabel `order_reviews`, bukan input manual fiktif), dan lengkapi form kategori admin agar mencerminkan seluruh kolom tabel `categories` (`slug` terkunci saat edit, `description`, `imagePath`, `sortOrder`, `isActive`).

---

### C. MEDIUM

#### [M-01] Tabel Junction `banner_products` & `banner_promotions` Tanpa Primary Key / Unique Constraint
- **Lokasi:** `src/database/schema.ts:300-318`, `src/database/migrations/0006_fluffy_iron_man.sql:17-29`
- **Deskripsi Masalah:** Kedua tabel tidak memiliki `PRIMARY KEY (banner_id, product_id)` / `(banner_id, promotion_id)` maupun unique index komposit, sehingga pasangan relasi yang sama dapat tersimpan berulang kali.
- **Skenario Reproduksi:** Kirim `productIds: ["<uuid-A>", "<uuid-A>"]` pada pembuatan/update banner ➔ 2 baris duplikat tersimpan di `banner_products`.
- **Dampak:** Duplikasi tampilan produk/promo pada detail banner dan membengkaknya ukuran tabel.
- **Rekomendasi Perbaikan:** Tambahkan composite primary key atau unique index pada `(banner_id, product_id)` dan `(banner_id, promotion_id)` lewat migrasi baru (bersihkan duplikat terlebih dahulu jika ada).

---

#### [M-02] Hilangnya Index pada Kolom Foreign Key & Filter Panas di Skema PostgreSQL
- **Lokasi:** `src/database/schema.ts:128, 145-146, 155, 190, 204, 227`
- **Deskripsi Masalah:** Kolom yang sering dipakai untuk JOIN, DELETE cascade/set-null check, atau filter belum memiliki index:
  - `order_items(product_id)` dan `order_items(variant_id)`
  - `order_item_addons(addon_option_id)`
  - `order_discounts(promotion_id)` (krusial untuk hitung kuota pemakaian promo)
  - `promotions(po_batch_id)` dan `deliveries(courier_id)`
  - `products(is_preorder, is_active, is_available)`
  - `orders(status)` (saat ini hanya `(created_at, status)` sehingga query `WHERE status = 'placed'` tanpa filter `created_at` tidak optimal).
- **Skenario Reproduksi:** Saat tabel `orders` / `order_items` mencapai puluhan ribu baris, query `DELETE FROM products`, analitik best-seller, atau filter status order memicu sequential scan penuh.
- **Dampak:** Penurunan performa database dan lock contention saat trafik meningkat.
- **Rekomendasi Perbaikan:** Tambahkan migrasi `CREATE INDEX CONCURRENTLY IF NOT EXISTS` (atau standar migrasi) untuk seluruh FK dan kolom filter panas tersebut.

---

#### [M-03] Inkonsistensi Case-Sensitivity Nama Varian & `originalPrice <= price` Tidak Divalidasi di Backend
- **Lokasi:** `src/database/schema.ts:61, 70`, `src/modules/catalog/catalog.module.ts:123-132, 170-187`, `src/modules/catalog/catalog.dto.ts:118`
- **Deskripsi Masalah:**
  1. `createProduct` mengecek duplikat nama varian secara case-insensitive (`toLowerCase()`), tetapi constraint DB `product_variants_product_name_uq` (`schema.ts:70`) bersifat case-sensitive dan `createVariant`/`updateVariant` tidak melakukan pengecekan case-insensitive.
  2. Backend tidak memvalidasi `originalPrice > price` (baik di `catalog.dto.ts` maupun `schema.ts`), sehingga admin/API client bisa menyimpan harga coret lebih rendah dari harga jual.
- **Skenario Reproduksi:** Panggil `POST /admin/catalog/products/:id/variants` dengan `{ "name": "Iced" }` lalu `{ "name": "iced" }` ➔ keduanya sukses tersimpan.
- **Dampak:** Varian duplikat membingungkan pelanggan dan tampilan diskon coret tidak masuk akal.
- **Rekomendasi Perbaikan:** Gunakan functional unique index `lower(name)` pada `product_variants(product_id, lower(name))` dan tambahkan validasi `originalPrice > price` di Zod DTO + `CatalogService`.

---

#### [M-04] Reorder Produk di `AdminMenuV2View.vue` Mengirim N Request `PATCH` Paralel Tanpa Batch Endpoint / Transaksi
- **Lokasi:** `frontend/src/views/AdminMenuV2View.vue:120-147`, `frontend/src/utils/v2CatalogApi.ts:450-459`
- **Deskripsi Masalah:** `saveReorder()` mengirim `Promise.all(changes.map((item) => updateAdminProductSortOrder(item.id, item.nextOrder)))`. Mengubah urutan 30 produk menembakkan 30 request HTTP paralel tanpa atomisitas.
- **Skenario Reproduksi:** Ubah urutan 15 produk lalu koneksi terputus di tengah jalan ➔ sebagian produk ter-update, sisanya tidak, menghasilkan `sortOrder` duplikat/acak.
- **Dampak:** Beban request tinggi (rawan terkena rate limit di masa depan) dan urutan menu tidak konsisten saat kegagalan parsial.
- **Rekomendasi Perbaikan:** Buat endpoint `PATCH /admin/catalog/products/reorder` yang menerima array `{ id, sortOrder }[]` dan memperbaruinya dalam satu `db.transaction()`.

---

#### [M-05] Penanganan Error DB Tidak Merata di `CatalogService` & `PreorderService` (`23514` CHECK Violation → HTTP 500)
- **Lokasi:** `src/modules/catalog/catalog.module.ts:49-60, 102-106, 189-193, 204-238`, `src/modules/preorder/preorder.service.ts:180-238`
- **Deskripsi Masalah:** `mapDbError` hanya memetakan kode Postgres `23505` dan `23503`, tidak memetakan `23514` (CHECK violation) atau `22P02` (invalid syntax), dan tidak dipanggil di `deleteCategory`, `deleteVariant`, `updateAddonGroup`, `createAddonOption`, `updateAddonOption`, `deleteAddonOption`, maupun seluruh `PreorderService`.
- **Skenario Reproduksi:** Setiap pelanggaran constraint CHECK atau input tipe DB invalid pada method-method tersebut melempar `500 Internal Server Error` mentah.
- **Dampak:** Respon API tidak deterministik dan berisiko membocorkan detail skema internal di log/error handler.
- **Rekomendasi Perbaikan:** Sentralisasi pemetaan PG error (`23505` ➔ `409`, `23503`/`23514`/`22P02`/`22008` ➔ `400`) di `GlobalExceptionFilter` atau helper bersama tanpa membocorkan `detail` mentah Postgres ke klien publik.

---

### D. LOW

#### [L-01] Residu Dead Code & Seed Dummy 750+ Baris di `v2CatalogStorage.ts` + Favorit `localStorage` Tidak Sinkron Saat Slug Berubah
- **Lokasi:** `frontend/src/utils/v2CatalogStorage.ts:10, 97-1056`
- **Deskripsi Masalah:** Meskipun `USE_LOCAL_DEFAULT_CATALOG_SEEDS = false`, berkas ini masih menyimpan 12 produk dummy lengkap dengan URL Unsplash & rating palsu serta seluruh fungsi CRUD `localStorage` katalog (~750+ baris dead code). Selain itu, favorit pelanggan disimpan menggunakan `slug` di `localStorage` (`sangray_v2_favorite_products`), sehingga favorit langsung hilang jika admin mengubah slug produk.
- **Dampak:** Membebani bundle/keterbacaan kode dan membuat fitur favorit rapuh terhadap perubahan slug.
- **Rekomendasi Perbaikan:** Pecah tipe & preset (`createDefaultDrinkVariants`, `slugifyV2`) ke modul ringan, hapus seluruh dead code CRUD `localStorage` & array `DEFAULT_V2_*`, serta pertimbangkan menyimpan favorit berdasarkan `product.id` (UUID).

---

#### [L-02] `seed.ts` Menjalankan `TRUNCATE TABLE ... orders ... CASCADE` Tanpa Guard `NODE_ENV`
- **Lokasi:** `src/database/seed.ts:20-43`
- **Deskripsi Masalah:** Skrip seeding langsung menghapus seluruh data pesanan, pembayaran, katalog, dan batch PO tanpa memeriksa apakah `process.env.NODE_ENV === 'production'`.
- **Dampak:** Risiko kehilangan seluruh data produksi jika skrip seeding tidak sengaja dieksekusi di server produksi.
- **Rekomendasi Perbaikan:** Tambahkan guard keras di awal `seed()` yang menolak eksekusi bila `NODE_ENV === 'production'` (kecuali dengan flag eksplisit `ALLOW_DESTRUCTIVE_SEED=true`).

---

#### [L-03] Wildcard `%` dan `_` pada Pencarian Katalog (`ILIKE`) Tidak Di-escape
- **Lokasi:** `src/modules/catalog/catalog.repository.ts:72-75`
- **Deskripsi Masalah:** Input `query.search` langsung disisipkan ke `` `%${query.search}%` `` tanpa meng-escape karakter `%`, `_`, dan `\`.
- **Dampak:** Pencarian karakter `%` atau `_` mengembalikan seluruh katalog secara tidak terduga.
- **Rekomendasi Perbaikan:** Escape karakter `\`, `%`, dan `_` sebelum membangun pola `ILIKE`.

---

#### [L-04] God-Views pada Seluruh Layar Katalog & Pre-Order (851–1.133 Baris per File)
- **Lokasi:** `frontend/src/views/MenuV2View.vue` (1.133 baris), `ProductDetailV2View.vue` (1.122 baris), `AdminMenuV2View.vue` (1.098 baris), `AdminProductFormV2View.vue` (907 baris), `PreorderV2View.vue` (851 baris).
- **Deskripsi Masalah:** Logika fetch, kalkulasi harga/add-on (yang juga terduplikasi antara `ProductDetailV2View` dan `PreorderV2View`), modal, dan template menumpuk di satu file besar.
- **Dampak:** Duplikasi bug (mis. kalkulasi `modalUnitPrice` & validasi add-on terpisah di 2 view) dan sulit dirawat.
- **Rekomendasi Perbaikan:** Ekstrak composable bersama (`useProductConfigurator`) dan komponen drawer terpisah pada fase refactoring (`role-simplifier`).

---

## 4. Verifikasi Zero Code Change

Audit dilakukan 100% dalam **MODE AUDIT SAJA (READ-ONLY)**.
- **File kode aplikasi diubah (`src/`, `frontend/`, `drizzle/`):** `0` file.
- **File laporan dibuat:** `docs/reports/2026-11-24-inspektur-audit-4-catalog-preorder-db.md` (1 file).
