# Laporan Audit-5 — Operasional Toko, Jadwal 7 Hari, Banner, Review/Rating & Privasi/XSS

- **Tanggal Audit:** 2026-11-24
- **Peran:** `role-inspektur` (Mode Audit Saja — *ZERO CODE CHANGE*)
- **Ruang Lingkup:** Operasional Toko & Jadwal 7 Hari (`operations` + `app_settings`), Manajemen Banner (`banners`), Sistem Review & Rating (`order_reviews` + rating produk), serta Keamanan Aplikasi, Privasi/PII & XSS lintas `src/` dan `frontend/src/`.
- **Standar Acuan (Open Attribution):**
  - OWASP Top 10:2021 (<https://owasp.org/Top10/>)
  - OWASP API Security Top 10:2023 (<https://owasp.org/API-Security/>)
  - OWASP Application Security Verification Standard (ASVS) v4.0.3 (<https://owasp.org/www-project-application-security-verification-standard/>)
  - Vercel Web Interface Guidelines (untuk aksesibilitas & sinkronisasi UI)

---

## Ringkasan Eksekutif

**Status Rilis:** **TIDAK SIAP RILIS (PERLU PERBAIKAN KRITIS)**

Audit end-to-end (Frontend → API/DTO → Service/Repository → Skema PostgreSQL) menemukan **21 temuan** (**3 CRITICAL**, **7 HIGH**, **7 MEDIUM**, **4 LOW**). Masalah paling mendesak meliputi celah **Broken Access Control (Review Hijacking & IDOR)** akibat verifikasi token opsional pada endpoint ulasan, **Split-Brain & Bypass Status Tutup Toko** di mana checkout tetap menerima pesanan saat toko ditutup darurat, serta **Tabrakan Skema `payment_settings`** di `app_settings` antara `OperationsService` dan `PaymentsService` yang merusak instruksi pembayaran pelanggan. Di sisi keamanan lintas aplikasi, server belum memiliki HTTP security headers (`helmet`), rate limiting, dan menggunakan konfigurasi CORS wildcard dengan `credentials: true`.

| Severitas | Jumlah | Kode Temuan |
| :--- | :---: | :--- |
| **CRITICAL** | 3 | `C-01`, `C-02`, `C-03` |
| **HIGH** | 7 | `H-01`, `H-02`, `H-03`, `H-04`, `H-05`, `H-06`, `H-07` |
| **MEDIUM** | 7 | `M-01`, `M-02`, `M-03`, `M-04`, `M-05`, `M-06`, `M-07` |
| **LOW** | 4 | `L-01`, `L-02`, `L-03`, `L-04` |
| **Total** | **21** | — |

---

## Matriks Sinkronisasi Alur Data (UI ➔ API ➔ DB)

| Elemen UI / Fitur | Endpoint Backend | Tabel & Kolom DB | Status Alur Data |
| :--- | :--- | :--- | :--- |
| Toggle Buka/Tutup & Jadwal 7 Hari Admin (`AdminAccountV2View.vue`, `AccountWeeklyScheduleSheet.vue`) | `PUT /api/v1/admin/operations/settings` | `app_settings` (`key = 'store_operations'`) | **SPLIT-BRAIN** (`GET /operations/status` membaca `business_hours` & `business_exceptions`, bukan `app_settings`; `POST /checkout` tidak mengecek keduanya) |
| Pengaturan Metode Pembayaran Admin (`AccountPaymentChannelsSheet.vue`) | `PUT /api/v1/admin/operations/settings` | `app_settings` (`key = 'payment_settings'`) | **TABRAKAN SKEMA** (menimpa format nested milik `PaymentsService` dengan format flat; upload QRIS >100KB gagal `413`) |
| Manajemen Banner Admin (`AdminBannerManagerSection.vue`) | `GET/POST/PATCH/DELETE /api/v1/admin/banners` | `banners` (`title`, `slug`, `subtitle`, `content`, `image_url`, `starts_at`, `ends_at`, `target_path`, dll.) | **TERPOTONG** (form admin menyunat `imageUrl`, `content`, `startsAt`, `endsAt`, `productIds`, `promotionIds`) |
| Carousel Banner Beranda (`V2HomeBannerCarousel.vue`) | `GET /api/v1/banners` | `banners` (filter `is_active`, `starts_at`, `ends_at`) | **SINKRON PARSIAL** (`GET /banners/:slug` lupa filter `starts_at`/`ends_at`) |
| Kirim Ulasan Pesanan (`V2OrderReviewModal.vue`) | `POST /api/v1/orders/:orderNumber/review` | `order_reviews` (`order_id`, `rating`, `tags`, `comment`) | **RAWAN HIJACK & SILENT LOSS** (`token` opsional di BE; FE menelan gagal API & mengunci `localStorage`) |
| Rating Toko Cold-Start (`GET /orders/rating-summary`) | `GET /api/v1/orders/rating-summary` | `order_reviews` (agregat `count` & `sum`) | **SINKRON** (Bayesian blend `MIN_REAL_REVIEWS=5`, `BASELINE=4.8`) |
| Rating Produk Admin (`ProductReviewSection.vue`) | `POST/PATCH /api/v1/admin/products` | `products` (`rating`, `review_count`) | **TERPUTUS** (input manual slider admin, tidak dihitung dari `order_reviews`) |

---

## Daftar Temuan

### CRITICAL

#### C-01 — Broken Access Control: Review Hijacking & IDOR akibat Token Akses Opsional pada Endpoint Ulasan
- **Lokasi Bukti:**
  - `src/modules/orders/orders.repository.ts:545-557` (`verifyOptionalAccessToken`)
  - `src/modules/orders/orders.repository.ts:794-808` (`createOrderReview`)
  - `src/modules/orders/orders.repository.ts:848-858` (`getOrderReview`)
  - `src/modules/orders/orders.module.ts:76-92`
- **Bukti Kode / Perilaku:**
  ```ts
  // src/modules/orders/orders.repository.ts:545-548
  private verifyOptionalAccessToken(accessTokenHash: string, rawToken?: string): void {
    if (!rawToken || rawToken.trim().length === 0) {
      return; // <-- LOLOS TANPA OTENTIKASI JIKA TOKEN TIDAK DIKIRIM!
    }
  ```
  Baik `POST /api/v1/orders/:orderNumber/review` maupun `GET /api/v1/orders/:orderNumber/review` hanya memanggil `verifyOptionalAccessToken()`. Jika klien mengosongkan parameter `token` di query dan body, verifikasi dilewati sepenuhnya.
- **Skenario Eksploitasi / Dampak Nyata:**
  1. **Review Hijacking & Review Bombing:** Penyerang mengenumerasi `orderNumber` (`SG-YYYYMMDD-XXXX`, baris `430`) lalu mengirim `POST /api/v1/orders/<orderNumber>/review` tanpa `token` dengan `{ "rating": 1, "comment": "spam" }`. Karena constraint `order_reviews_order_uq` hanya mengizinkan 1 ulasan per pesanan, pelanggan asli kehilangan hak mengulas pesanannya dan skor toko (`GET /orders/rating-summary`) langsung jatuh.
  2. **IDOR & Order Enumeration:** `GET /api/v1/orders/<orderNumber>/review` tanpa token membocorkan isi ulasan pelanggan dan mengonfirmasi keberadaan nomor pesanan (`200` vs `404`).
  - *Standar terkait:* OWASP Top 10:2021 A01 (Broken Access Control); OWASP API Security Top 10:2023 API1 (Broken Object Level Authorization).
- **Arah Perbaikan:** Ganti `verifyOptionalAccessToken` dengan verifikasi wajib (`requireAccessToken`) yang langsung melempar `401 Unauthorized` jika `token` kosong atau tidak cocok, serta terima token melalui header (mis. `X-Order-Token` / `Authorization: Bearer`) daripada query string.

---

#### C-02 — Bypass Status Tutup Toko pada Checkout & Split-Brain Sumber Kebenaran Operasional
- **Lokasi Bukti:**
  - `src/modules/operations/operations.module.ts:106-123` (seed `business_hours` Senin–Minggu 08:00–22:00 buka semua)
  - `src/modules/operations/operations.module.ts:140-216` (`getStoreStatus` hanya membaca `business_hours` & `business_exceptions`)
  - `src/modules/operations/operations.module.ts:424-525` (`getOperationsSettings` & `updateOperationsSettings` hanya membaca/menulis `app_settings`)
  - `src/modules/operations/operations.dto.ts:221-233` (`DEFAULT_STORE_OPERATIONS` Minggu libur, 09:00–22:00)
  - `src/modules/orders/orders.repository.ts` (`createGuestOrder` — 0 referensi ke `store_operations` maupun `getStoreStatus`)
  - `frontend/src/views/CheckoutV2View.vue:129-190` (hanya memuat `deliveryOps`, tidak memblokir checkout saat `storeOps.isOpen === false`)
- **Bukti Kode / Perilaku:**
  1. Ketika admin menutup toko sementara atau mengubah jadwal 7 hari di `AdminAccountV2View.vue`, request dikirim ke `PUT /api/v1/admin/operations/settings` yang hanya memperbarui `app_settings.key = 'store_operations'`. Namun `GET /api/v1/operations/status` hanya membaca `business_hours` dan `business_exceptions`, sehingga keduanya melaporkan status buka/tutup yang bertolak belakang.
  2. `POST /api/v1/checkout` (`OrdersRepository.createGuestOrder`) sama sekali tidak memeriksa apakah toko sedang buka (`store_operations.isOpen` maupun jadwal 7 hari). Di sisi FE, `CheckoutV2View.vue` juga tidak memblokir tombol pesan saat toko tutup sementara atau hari libur.
- **Skenario Eksploitasi / Dampak Nyata:** Saat kasir/owner mengaktifkan "Tutup Toko Sementara" (misal bahan habis atau mati listrik) atau di luar jam buka, pelanggan tetap dapat menyelesaikan checkout dan melakukan transfer pembayaran untuk pesanan yang tidak bisa diproses kafe.
- **Arah Perbaikan:** Satukan sumber kebenaran status operasional toko (sinkronkan `store_operations` dan `business_hours`/`business_exceptions` atau pensiunkan salah satu secara bersih), lalu wajibkan pengecekan `isStoreOpenNow` (WIB) di dalam `POST /api/v1/checkout` (kecuali untuk pesanan Pre-Order jika memang diizinkan) serta blokir UI checkout saat toko tutup.

---

#### C-03 — Tabrakan Skema Key `payment_settings` di `app_settings` Merusak Instruksi Pembayaran
- **Lokasi Bukti:**
  - `src/modules/operations/operations.module.ts:497-499` (menulis struktur flat ke `app_settings.key = 'payment_settings'`)
  - `src/modules/payments/payments.module.ts:76-80, 140-156` (menulis struktur nested ke `app_settings.key = 'payment_settings'`)
  - `src/modules/payments/payments.module.ts:170-183` (`getInstructions` membaca `settings.bankTransfer` & `settings.gopayQris`)
- **Bukti Kode / Perilaku:**
  `OperationsService.updateOperationsSettings()` menimpa row `payment_settings` dengan objek flat `{ qrisEnabled, qrisImageUrl, bankTransferEnabled, bankName, bankAccountNumber, bankAccountHolder, codEnabled }`. Sementara `PaymentsService.getInstructions()` membaca:
  ```ts
  // src/modules/payments/payments.module.ts:170-182
  const settings = await this.getSettings();
  if (order.paymentMethodCodeSnapshot === 'bank_transfer') {
    details = { type: 'bank_transfer', ...settings.bankTransfer }; // undefined!
  } else if (order.paymentMethodCodeSnapshot === 'gopay_qris') {
    details = { type: 'gopay_qris', ...settings.gopayQris }; // undefined!
  }
  ```
- **Skenario Eksploitasi / Dampak Nyata:** Begitu admin menyimpan pengaturan rekening/QRIS lewat halaman Pengaturan (`AdminAccountV2View.vue` → `PUT /admin/operations/settings`), endpoint `GET /api/v1/payments/instructions/:orderNumber` kehilangan seluruh detail rekening bank & QRIS (`settings.bankTransfer` menjadi `undefined`). Sebaliknya, jika `PUT /admin/payments/settings` dipanggil, toggle `qrisEnabled`/`bankTransferEnabled`/`codEnabled` hilang.
- **Arah Perbaikan:** Gunakan satu skema kanonis tunggal untuk `payment_settings` di `app_settings` dan pastikan `PaymentsService.getInstructions()` memakai `normalizePaymentChannelSettings()` (seperti pada `getPaymentChannels()`), atau konsolidasikan endpoint update pembayaran ke satu service.

---

### HIGH

#### H-01 — Absennya HTTP Security Headers (`helmet`) & CORS Wildcard dengan `credentials: true`
- **Lokasi Bukti:**
  - `src/main.ts:11-28`
  - `package.json:19-31` (tidak ada dependensi `helmet`)
- **Bukti Kode / Perilaku:**
  ```ts
  // src/main.ts:16-28
  const corsOriginRaw = config.get<string>('CORS_ORIGIN', '*').trim();
  const corsOrigin = corsOriginRaw === '*' || corsOriginRaw === '' ? true : ...;
  app.enableCors({ origin: corsOrigin, credentials: true });
  ```
  Tidak ada `helmet()` maupun `app.getHttpAdapter().getInstance().disable('x-powered-by')`.
- **Skenario Eksploitasi / Dampak Nyata:**
  1. Jika `CORS_ORIGIN` tidak disetel eksplisit di produksi, server merefleksikan **sembarang** header `Origin` bersama `Access-Control-Allow-Credentials: true`, memungkinkan situs berbahaya melakukan request terotentikasi menggunakan cookie sesi admin/staf.
  2. Absennya header `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, `Referrer-Policy`, dan `Content-Security-Policy` membuka celah clickjacking, MIME-sniffing, dan downgrade HTTPS.
  - *Standar terkait:* OWASP ASVS v4.0.3 V14.4 (HTTP Security Headers) & V14.5 (CORS).
- **Arah Perbaikan:** Pasang `helmet` di `src/main.ts`, matikan `x-powered-by`, dan wajibkan whitelist `CORS_ORIGIN` eksplisit saat `NODE_ENV=production` (fail-fast jika kosong atau `*`).

---

#### H-02 — Tidak Ada Rate Limiting pada Endpoint Publik & Sensitif
- **Lokasi Bukti:**
  - `package.json:19-31` (tidak ada `@nestjs/throttler` atau `express-rate-limit`)
  - `src/app.module.ts`, `src/main.ts`
  - `src/modules/orders/orders.module.ts:46-129` (`POST /checkout`, `POST /orders/:orderNumber/review`, `GET /orders/:orderNumber`)
- **Bukti Kode / Perilaku:** Seluruh endpoint API tidak memiliki pembatasan laju permintaan (*rate limiting*).
- **Skenario Eksploitasi / Dampak Nyata:** Penyerang dapat melakukan brute-force login staf (`/admin/auth/login`), enumerasi nomor pesanan massal (`/orders/:orderNumber/review`), atau membanjiri pesanan palsu (`/checkout`) hingga memicu DoS pada database.
  - *Standar terkait:* OWASP API Security Top 10:2023 API4 (Unrestricted Resource Consumption).
- **Arah Perbaikan:** Pasang `@nestjs/throttler` secara global dengan batas ketat khusus untuk `/admin/auth/login`, `/checkout`, dan `/orders/:orderNumber/review`.

---

#### H-03 — Express JSON Body Limit Default (`100kb`) Mematahkan Upload QRIS Base64 & DTO Banner Tanpa Batas Ukuran
- **Lokasi Bukti:**
  - `src/main.ts:11` (`NestFactory.create(AppModule)` tanpa konfigurasi `json({ limit })`)
  - `src/modules/operations/operations.dto.ts:165` (`qrisImageUrl: z.string().trim().max(500000)`)
  - `src/modules/orders/orders.dto.ts:168` (`paymentProofUrl: z.string().trim().max(2_000_000)`)
  - `src/modules/banners/banners.dto.ts:20-26, 44-50` (`content` dan `imageUrl` tanpa `.max()`)
  - `frontend/src/components/v2/admin/account/AccountPaymentChannelsSheet.vue:40-44` (kompresi WebP `maxWidth: 800, quality: 0.85` ke Base64 Data URL)
- **Bukti Kode / Perilaku:** Express menggunakan limit default `100kb` untuk body JSON. Namun skema Zod di `operations.dto.ts` mengizinkan `qrisImageUrl` hingga 500 KB dan `orders.dto.ts` hingga 2 MB. Di sisi lain, `banners.dto.ts` tidak membatasi panjang `imageUrl` maupun `content` sama sekali.
- **Skenario Eksploitasi / Dampak Nyata:** Admin yang mengunggah gambar QRIS (WebP Base64 >100 KB) dari `AccountPaymentChannelsSheet.vue` akan selalu gagal dengan `413 Payload Too Large` sebelum mencapai validasi Zod. Sebaliknya, jika limit global dinaikkan tanpa `.max()` di `banners.dto.ts`, payload raksasa dapat disimpan ke kolom `text` PostgreSQL (storage bloat / DoS).
- **Arah Perbaikan:** Konfigurasikan limit body parser JSON secara terukur (mis. `2mb` di `src/main.ts` atau per-route) selaras dengan batas Zod, tambahkan `.max()` eksplisit pada `banners.dto.ts` (`imageUrl`, `content`), dan jangka panjang pindahkan penyimpanan gambar ke object storage.

---

#### H-04 — Tidak Ada Validasi Skema URL pada `banners.dto.ts` & `operations.dto.ts` (`qrisImageUrl`)
- **Lokasi Bukti:**
  - `src/modules/banners/banners.dto.ts:21-29, 45-53` (`imageUrl`, `targetPath`)
  - `src/modules/operations/operations.dto.ts:165` (`qrisImageUrl`)
  - `frontend/src/components/v2/admin/promos/AdminBannerManagerSection.vue:256` (`!cleanPath.startsWith('/')`)
  - `frontend/src/utils/v2PromoStorage.ts:365-373` (`normalizeBannerTargetPath`)
- **Bukti Kode / Perilaku:**
  - `banners.dto.ts` menerima sembarang string untuk `imageUrl` dan `targetPath` tanpa pengecekan protokol (`javascript:alert(1)`, `data:text/html;base64,...`, `vbscript:`, atau `//evil.com` semuanya lolos validasi DTO).
  - `operations.dto.ts:165` menerima sembarang string untuk `qrisImageUrl` tanpa validasi `https?://` atau `data:image/(png|jpeg|webp);base64,` (berbeda dengan `submitPaymentProofSchema` di `orders.dto.ts:161` yang sudah memvalidasi prefix).
  - Di FE, `AdminBannerManagerSection.vue:256` hanya mengecek `cleanPath.startsWith('/')`, sehingga URL protocol-relative seperti `//evil.com` tetap lolos.
- **Skenario Eksploitasi / Dampak Nyata:** Akun staf yang disusupi dapat menyuntikkan payload `data:text/html` / `javascript:` pada `imageUrl`, `qrisImageUrl`, atau open redirect `//evil.com` pada `targetPath` yang berdampak ke seluruh pengunjung publik (Stored XSS / Phishing).
  - *Standar terkait:* OWASP Top 10:2021 A03 (Injection / XSS).
- **Arah Perbaikan:** Terapkan regex whitelist ketat di Zod DTO: `imageUrl` & `qrisImageUrl` hanya boleh `https://`, `/`, atau `data:image/(png|jpeg|webp);base64,`; `targetPath` hanya boleh path internal yang diawali `/` tunggal (tolak `//` dan skema protokol apa pun).

---

#### H-05 — Privilege Escalation RBAC: Role `staff` Dapat Mengubah Rekening Bank, QRIS & Profil Bisnis
- **Lokasi Bukti:**
  - `src/modules/operations/operations.module.ts:596-607`
- **Bukti Kode / Perilaku:**
  ```ts
  @Controller('admin/operations')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner', 'manager', 'staff')
  export class AdminOperationsController {
    @Put('settings')
    updateSettings(...) { ... }
  ```
- **Skenario Eksploitasi / Dampak Nyata:** Akun dengan role terendah (`staff` / kasir/barista) dapat memanggil `PUT /api/v1/admin/operations/settings` untuk mengganti nomor rekening bank (`bankAccountNumber`, `bankAccountHolder`) atau gambar QRIS toko ke rekening pribadi (financial diversion / internal fraud).
  - *Standar terkait:* OWASP Top 10:2021 A01 (Broken Access Control — Principle of Least Privilege).
- **Arah Perbaikan:** Pisahkan otorisasi: batasi perubahan `paymentSettings`, `businessProfile`, dan `deliveryOperations` hanya untuk `@Roles('owner', 'manager')`; role `staff` hanya boleh mengakses toggle operasional harian (`storeOperations.isOpen`) jika memang dibutuhkan.

---

#### H-06 — Silent Review Loss & Phantom Lock di Frontend saat API Ulasan Gagal
- **Lokasi Bukti:**
  - `frontend/src/utils/v2OrderReviewStorage.ts:382-411` (`submitOrderReviewToApi`)
  - `frontend/src/components/v2/V2OrderReviewModal.vue:101-117` (`handleSubmit`)
- **Bukti Kode / Perilaku:**
  `submitOrderReviewToApi()` langsung memanggil `saveOrderReview()` ke `localStorage` **sebelum** request `POST /orders/:orderNumber/review`. Bila request gagal (jaringan putus, 400, 401, 500), error ditangkap diam-diam dan mengembalikan `{ review: saved, synced: false }`. Di `V2OrderReviewModal.vue:105-113`:
  ```ts
  const result = await submitOrderReviewToApi(...);
  existingReview.value = result.review; // Tidak mengecek result.synced!
  emit('submitted', result.review);
  emit('update:open', false);
  ```
- **Skenario Eksploitasi / Dampak Nyata:** Pelanggan mendapat feedback seolah ulasan berhasil terkirim dan modal terkunci permanen (`Ulasan sudah tersimpan`) karena sudah tersimpan di `localStorage`, padahal ulasan **tidak pernah sampai ke PostgreSQL** dan tidak bisa dikirim ulang.
- **Arah Perbaikan:** Kirim request ke API terlebih dahulu; hanya tulis cache `localStorage` dan tutup modal jika server merespons `201 Created` (atau `409 Conflict`). Tampilkan pesan error yang jelas bila gagal agar pelanggan dapat mencoba ulang.

---

#### H-07 — Kebocoran Kredensial Default Owner ke Log & Secret Token di Query String / API Response
- **Lokasi Bukti:**
  - `src/modules/auth/auth.module.ts:142-159` (hardcoded default password `AdminSangray2026!` dibuat otomatis dan dicetak plaintext ke `this.logger.warn` tanpa pengecekan `this.prodEnv`)
  - `src/modules/orders/orders.repository.ts:921-922` (`enrichOrderDetails` mengembalikan `...order` termasuk `accessTokenHash`)
  - `frontend/src/utils/v2OrderReviewStorage.ts:395-405` (mengirim `accessToken` di query string `?token=...`)
  - `src/common/http.common.ts:95-98` (`GlobalExceptionFilter` mencatat `request.url` utuh termasuk query string `?token=...` ke log error)
- **Bukti Kode / Perilaku:**
  1. Saat database baru dijalankan di produksi dengan tabel `admin_users` kosong, `AuthService.onModuleInit()` membuat akun `owner@sangray.id` dengan password statis `AdminSangray2026!` dan mencetaknya plaintext ke stdout/log.
  2. `enrichOrderDetails()` mengekspos kolom internal `accessTokenHash` di seluruh respons JSON order (publik maupun admin) dan tersimpan di `localStorage` pelanggan (`CheckoutV2View.vue:941`).
  3. Mengirim `accessToken` melalui query string `?token=...` menyebabkan secret token bocor ke server error logs (`http.common.ts:96`), reverse-proxy access logs, dan browser history.
  - *Standar terkait:* OWASP ASVS v4.0.3 V7.1 (Log Content Requirements) & V3.4 (Token Transmission).
- **Arah Perbaikan:** Blokir pembuatan password default hardcoded saat `NODE_ENV=production` (wajib dari env atau CLI seed interaktif) dan jangan pernah mencetak password ke log; hapus `accessTokenHash` dari projection/DTO respons `enrichOrderDetails()`; sanitasi query parameter `token` di `GlobalExceptionFilter` dan migrasikan pengiriman token pesanan ke header HTTP.

---

### MEDIUM

#### M-01 — Evaluasi Jam Buka & Hari di Frontend Memakai Timezone Lokal Browser (Bukan WIB) & Batas Menit Tutup Inkonsisten
- **Lokasi Bukti:**
  - `frontend/src/utils/v2OperationalStorage.ts:286, 330, 393` (`now.getDay()`, `now.getHours()`, `now.getMinutes()`)
  - `frontend/src/utils/v2OperationalStorage.ts:288` (`currentMinutes <= endMinutes` — inklusif)
  - `src/modules/operations/operations.module.ts:95` (`normCurrent < normClose` — eksklusif)
  - `frontend/src/components/v2/V2OutletDrawer.vue:207, 240` (menampilkan label `"WIB"`)
- **Bukti Kode / Perilaku:** `evaluateStoreLiveStatus()` dan `isTimeWithinOperationalWindow()` membaca jam/hari lokal perangkat pengguna tetapi melabelinya sebagai `"WIB"`. Selain itu, pada menit tutup tepat (mis. `22:00`), FE menganggap toko masih buka (`<=`), sedangkan BE menganggap sudah tutup (`<`).
- **Skenario Eksploitasi / Dampak Nyata:** Pelanggan dengan perangkat di timezone WITA/WIT/UTC/luar negeri melihat status "Buka"/"Tutup" dan sorotan "Hari ini" yang salah 1–12 jam dari waktu Soreang (WIB).
- **Arah Perbaikan:** Konversi `now` ke `Asia/Jakarta` menggunakan `Intl.DateTimeFormat(..., { timeZone: 'Asia/Jakarta', hourCycle: 'h23' })` di `v2OperationalStorage.ts` dan samakan operator batas tutup menjadi `< endMinutes`.

---

#### M-02 — `GET /api/v1/banners/:slug` Abaikan Jadwal `startsAt`/`endsAt`, `:id` Tidak Divalidasi UUID & Rentang Tanggal Tidak Divalidasi
- **Lokasi Bukti:**
  - `src/modules/banners/banners.service.ts:148-161` (`getBannerBySlug` hanya cek `isActive = true`)
  - `src/modules/banners/banners.controller.ts:62-77` (`@Param('id')` tanpa `ZodValidationPipe(uuidParamSchema)`)
  - `src/modules/banners/banners.dto.ts:34-35, 58-59` (tidak ada validasi `startsAt <= endsAt`)
- **Bukti Kode / Perilaku:** `listPublicBanners()` memfilter `startsAt <= now` dan `endsAt >= now`, tetapi `getBannerBySlug(slug, true)` tidak menerapkannya. Selain itu, `PATCH/DELETE /admin/banners/:id` tidak memvalidasi format UUID sehingga ID tidak valid memicu Postgres error `22P02` → HTTP `500`.
- **Skenario Eksploitasi / Dampak Nyata:** Banner promo yang sudah berakhir atau belum rilis tetap dapat diakses langsung lewat URL `/promo/:slug`. Request dengan ID non-UUID menghasilkan unhandled `500 Internal Server Error`.
- **Arah Perbaikan:** Tambahkan filter `startsAt <= now` dan `endsAt >= now` di `getBannerBySlug` saat `publicMode = true`, pasang `ZodValidationPipe(uuidParamSchema)` pada parameter `:id`, dan tambahkan `.refine()` di Zod agar `endsAt >= startsAt`.

---

#### M-03 — Form Admin Banner Menyunat Kolom Skema (Pelanggaran Schema Mirroring) & Absennya Moderasi Ulasan di Admin
- **Lokasi Bukti:**
  - `frontend/src/components/v2/admin/promos/AdminBannerManagerSection.vue:80-94, 577-775`
  - `src/database/schema.ts:276-318` (`banners`, `banner_products`, `banner_promotions`)
  - `src/modules/orders/orders.module.ts:132-168` (`AdminOrdersController` tidak memiliki endpoint list/delete/hide ulasan)
- **Bukti Kode / Perilaku:**
  1. Tabel `banners` mendukung `imageUrl`, `content`, `startsAt`, `endsAt`, `productIds`, dan `promotionIds`, namun form admin di `AdminBannerManagerSection.vue` tidak menyediakan input untuk keenam field tersebut.
  2. Admin tidak memiliki endpoint maupun UI untuk melihat daftar ulasan masuk atau menghapus/menyembunyikan ulasan spam/kata kasar dari `order_reviews`.
- **Skenario Eksploitasi / Dampak Nyata:** Admin tidak bisa menjadwalkan masa tayang banner atau melampirkan gambar/produk promo dari UI, serta tidak memiliki mekanisme moderasi apabila terdapat ulasan tidak pantas di database.
- **Arah Perbaikan:** Lengkapi form banner admin agar mencerminkan kolom skema (`startsAt`, `endsAt`, `imageUrl`, `content`, relasi produk/promo) dan tambahkan endpoint moderasi ulasan (`GET /admin/orders/reviews`, `DELETE /admin/orders/:id/review`) khusus `owner`/`manager`.

---

#### M-04 — Rating Produk di Form Admin (`ProductReviewSection.vue`) Terputus dari Ulasan Nyata (`order_reviews`)
- **Lokasi Bukti:**
  - `frontend/src/components/v2/admin/product-form/ProductReviewSection.vue:47-170`
  - `src/modules/orders/orders.repository.ts:794-877` (`order_reviews` hanya mengagregasi rating toko)
- **Bukti Kode / Perilaku:** `order_reviews` hanya menyimpan rating level pesanan (untuk `GET /orders/rating-summary`), tidak pernah memperbarui kolom rating/jumlah ulasan pada tabel `products`. Sementara itu, `ProductReviewSection.vue` memberi slider manual `0.0–5.0` dan input angka bebas untuk "Total Ulasan" per produk.
- **Skenario Eksploitasi / Dampak Nyata:** Rating dan jumlah ulasan yang tampil pada kartu/detail produk di sisi pelanggan bersifat input manual statis (berpotensi menyesatkan pelanggan dan tidak pernah berubah meski banyak ulasan nyata masuk).
- **Arah Perbaikan:** Tetapkan desain eksplisit: jika rating produk ingin mencerminkan ulasan nyata, tambahkan agregasi dari `order_reviews` (atau tabel `product_reviews`) per produk secara atomik; jika sengaja berupa kurasi/override admin, beri label transparan di UI admin.

---

#### M-05 — `getDeliverySlots()` Hardcoded 09:00–21:00 & Mengabaikan `delivery_operations` serta Hari Libur
- **Lokasi Bukti:**
  - `src/modules/operations/operations.module.ts:325-422`
- **Bukti Kode / Perilaku:** `DELIVERY_START_HOUR = 9`, `DELIVERY_END_HOUR = 21`, dan `BUFFER_MINUTES = 45` di-hardcode di dalam service. Loop 4 hari ke depan (`i = 0..3`) juga tidak memeriksa apakah hari besok/lusa berstatus libur di `business_hours` / `business_exceptions` / `weeklySchedule`.
- **Skenario Eksploitasi / Dampak Nyata:** Endpoint `GET /api/v1/operations/delivery-slots` menawarkan slot pengantaran pada hari libur atau di luar jam kurir yang sudah dikonfigurasi admin di `delivery_operations`.
- **Arah Perbaikan:** Baca jam operasional dari `delivery_operations` serta periksa status buka/tutup setiap tanggal (`i = 0..3`) terhadap jadwal 7 hari dan pengecualian libur.

---

#### M-06 — `window.open(..., '_blank')` Tanpa `noopener,noreferrer` di 7 Titik Frontend
- **Lokasi Bukti:**
  - `frontend/src/views/AdminOrderDetailV2View.vue:502`
  - `frontend/src/views/CourierV2View.vue:570, 576, 610`
  - `frontend/src/components/v2/V2ProfileQuickDrawer.vue:58`
  - `frontend/src/components/v2/V2ShareMenuDrawer.vue:82, 88, 94`
- **Bukti Kode / Perilaku:** Pemanggilan `window.open(url, '_blank')` dilakukan tanpa argumen fitur `'noopener,noreferrer'` (berbeda dengan `AccountV2View.vue:193` dan `OrdersV2View.vue:587` yang sudah menerapkannya).
- **Skenario Eksploitasi / Dampak Nyata:** Pada browser lama atau WebView tertentu, halaman eksternal yang dibuka dapat mengakses `window.opener` (reverse tabnabbing) dan memperoleh informasi referrer halaman admin/kurir.
- **Arah Perbaikan:** Tambahkan `'noopener,noreferrer'` pada seluruh pemanggilan `window.open(..., '_blank', 'noopener,noreferrer')`.

---

#### M-07 — Persistensi PII Staf (`sangray_v2_staff_profile`) Tidak Dibersihkan saat Logout & Token Pesanan di `localStorage`
- **Lokasi Bukti:**
  - `frontend/src/views/AdminAccountV2View.vue:56, 87, 173` (`STAFF_PROFILE_STORAGE_KEY = 'sangray_v2_staff_profile'`)
  - `frontend/src/stores/auth.ts:30-49, 150-165` (`logout()` hanya menghapus `LEGACY_STORAGE_KEYS`, tidak menghapus `sangray_v2_staff_profile`)
  - `frontend/src/views/CheckoutV2View.vue:941-953` (`sangray_v2_user_orders` menyimpan `accessToken` dan `accessTokenHash` pelanggan di `localStorage`)
- **Bukti Kode / Perilaku:** Profil lokal staf (`fullName`, `phone`, `email`) bertahan di `localStorage` meskipun staf sudah logout. Di sisi pelanggan, `sangray_v2_user_orders` menyimpan `accessToken` pelacakan pesanan secara persisten di `localStorage` tanpa masa kadaluarsa.
- **Skenario Eksploitasi / Dampak Nyata:** Pada perangkat kasir/tablet kafe yang dipakai bergantian antar-shift, PII staf sebelumnya tetap muncul dan tercampur ke sesi staf berikutnya. Untuk pelanggan, jika ada celah XSS di masa depan, seluruh `accessToken` pesanan dapat dicuri sekaligus dari `localStorage`.
- **Arah Perbaikan:** Hapus `sangray_v2_staff_profile` di dalam `authStore.logout()` dan `clearLegacyAuthStorage()`, serta pastikan `accessTokenHash` tidak pernah disimpan di client storage.

---

### LOW

#### L-01 — Validasi `weeklySchedule` Tidak Mencegah Duplikat `day` & Edge Case Cross-Midnight di `isTimeInWindow`
- **Lokasi Bukti:**
  - `src/modules/operations/operations.dto.ts:84-90` (`weeklySchedule` hanya `.min(1).max(7)` tanpa cek keunikan `day` 0..6)
  - `src/modules/operations/operations.module.ts:84-98, 148-205` (`closesNextDay: true` dievaluasi terhadap jadwal hari berjalan, bukan carry-over dari hari kemarin saat lewat pukul `00:00`)
- **Bukti Kode / Perilaku:** Payload dengan 7 elemen ber-`day: 1` lolos Zod. Selain itu, jika Jumat buka `20:00–02:00` (`closesNextDay: true`) dan Sabtu libur, pada Sabtu pukul `01:00` `getStoreStatus()` hanya membaca jadwal Sabtu sehingga salah melaporkan tutup.
- **Arah Perbaikan:** Tambahkan `.refine()` keunikan `day` (lengkap 7 hari 0..6) pada `storeOperationsSettingsSchema` dan periksa jadwal hari sebelumnya ketika `closesNextDay` aktif.

---

#### L-02 — Inkonsistensi Data Default Pembayaran & Jam Buka Antar-File
- **Lokasi Bukti:**
  - `src/modules/operations/operations.dto.ts:167-169` (`Bank BCA`, `7750-1234-56`, `Sangray Cafe Indonesia`) vs `src/modules/operations/operations.dto.ts:268-270` (`BCA (Bank Central Asia)`, `139-082-1111`, `Sangray Cafe Soreang`) vs `frontend/src/utils/v2OperationalStorage.ts:162-164` (`Bank BCA`, `7750-1234-56`)
  - `src/modules/operations/operations.dto.ts:224-232` (09:00–22:00, Minggu libur) vs `src/modules/operations/operations.module.ts:112-121` (08:00–22:00, Senin–Minggu buka)
- **Dampak:** Pada kondisi *zero-state* (`app_settings` kosong), pelanggan bisa melihat nomor rekening atau jam buka yang berbeda sebelum dan sesudah data disinkronkan dari server.
- **Arah Perbaikan:** Samakan satu konstanta default tunggal dan hindari rekening dummy berbeda di beberapa file.

---

#### L-03 — `syncOperationalSettingsToApi()` Menulis ke `localStorage` Sebelum Konfirmasi API
- **Lokasi Bukti:**
  - `frontend/src/utils/v2OperationalStorage.ts:919-954`
- **Bukti Kode / Perilaku:** Fungsi langsung menyimpan ke `localStorage` sebelum `PUT /admin/operations/settings` berhasil. Walau `AdminAccountV2View.vue` melakukan rollback manual, caller lain yang memanggil `syncOperationalSettingsToApi()` akan meninggalkan state lokal yang tidak sinkron jika server menolak.
- **Arah Perbaikan:** Tulis ke `localStorage` hanya setelah respons API berhasil (atau lakukan rollback internal di dalam `syncOperationalSettingsToApi`).

---

#### L-04 — Relasi `productIds`/`promotionIds` Tidak Valid pada CRUD Banner Memicu HTTP `500`
- **Lokasi Bukti:**
  - `src/modules/banners/banners.service.ts:381-399, 461-485`
- **Bukti Kode / Perilaku:** `createBanner()` dan `updateBanner()` langsung menyisipkan `productIds` dan `promotionIds` ke `banner_products` / `banner_promotions` tanpa mengecek eksistensi ID atau menangkap Postgres FK violation (`23503`), sehingga menghasilkan `500 Internal Server Error`.
- **Arah Perbaikan:** Validasi eksistensi `productIds`/`promotionIds` (deduplikasi `new Set`) atau tangkap kode error `23503` dan lempar `400 Bad Request`.

---

## Catatan Silang (Cross-Reference Audit-1..4)

1. **`verifyOptionalAccessToken` (`C-01`):** Mekanisme token opsional yang sama juga digunakan pada `POST /api/v1/orders/:orderNumber/payment-proof` (`src/modules/orders/orders.repository.ts:752`), sehingga perbaikan wajib token sebaiknya diterapkan serempak pada seluruh endpoint mutasi order publik.
2. **Express Body Limit (`H-03`):** Batas `100kb` default Express juga berdampak langsung pada endpoint `submitPaymentProof` (`orders.dto.ts:168`, batas Zod 2 MB) dan upload gambar produk Base64 jika dikirim via JSON.
3. **CORS & Auth (`H-01`, `H-02`, `H-07`):** Penguatan `CORS_ORIGIN`, `helmet`, rate limiting, dan penghapusan default password di `AuthService.onModuleInit` melengkapi audit autentikasi & sesi staf sebelumnya.

---

## Checklist Bukti Pemeriksaan

- [x] **Operasional & Jadwal 7 Hari:** `src/modules/operations/operations.module.ts`, `src/modules/operations/operations.dto.ts`, `src/modules/payments/payments.module.ts`, `src/modules/pricing/pricing.service.ts`, `src/database/schema.ts`, `frontend/src/utils/v2OperationalStorage.ts`, `frontend/src/views/AdminAccountV2View.vue`, `frontend/src/components/v2/admin/account/AccountWeeklyScheduleSheet.vue`, `frontend/src/components/v2/admin/account/AccountPaymentChannelsSheet.vue`, `frontend/src/components/v2/V2OutletDrawer.vue`, `frontend/src/views/CheckoutV2View.vue`.
- [x] **Manajemen Banner:** `src/modules/banners/banners.controller.ts`, `src/modules/banners/banners.service.ts`, `src/modules/banners/banners.dto.ts`, `frontend/src/components/v2/V2HomeBannerCarousel.vue`, `frontend/src/components/v2/admin/promos/AdminBannerManagerSection.vue`, `frontend/src/utils/v2PromoStorage.ts`.
- [x] **Review & Rating:** `src/modules/orders/order-rating.helper.ts`, `src/modules/orders/orders.module.ts`, `src/modules/orders/orders.dto.ts`, `src/modules/orders/orders.repository.ts`, `frontend/src/components/v2/V2OrderReviewModal.vue`, `frontend/src/utils/v2OrderReviewStorage.ts`, `frontend/src/components/v2/admin/product-form/ProductReviewSection.vue`.
- [x] **Keamanan, Privasi/PII & XSS:** `src/main.ts`, `src/common/http.common.ts`, `src/modules/auth/auth.module.ts`, `package.json`, `frontend/src/stores/auth.ts`, serta grep menyeluruh atas `v-html`/`innerHTML`/`eval`/`window.open`/`:href`/`:src` di `frontend/src/` (0 temuan `v-html`/`innerHTML`/`eval`), `localStorage`/`sessionStorage` di `frontend/src/`, dan `Logger`/`console`/security headers di `src/`.
- [x] **Verifikasi Runtime Read-Only:** Verifikasi `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', hour12: false })` pada tengah malam UTC `17:00:00Z` di Node.js aktif (`hour: '00'`, aman di Node v22 namun tetap disarankan memakai `hourCycle: 'h23'` eksplisit).
- [x] **Kepatuhan Mode Audit Saja:** **0 file kode aplikasi diubah** (`src/`, `frontend/`, `drizzle/`, `package.json` 100% utuh). Satu-satunya file yang ditulis adalah laporan ini.
