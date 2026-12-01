# Laporan Audit Autentikasi & Per-Loginan — Sangray App

- **Tanggal Audit:** 2026-11-24
- **Peran:** `role-inspektur` (**MODE AUDIT SAJA / READ-ONLY**)
- **Ruang Lingkup:** Backend Auth & Cookie, Cakupan Guard & RBAC seluruh Controller, Transport/Proxy/API Client, Frontend Auth Store/Router/Login/Logout, serta Guest Order Access (`order_access_token`).
- **Profil Risiko Proyek:** Ketat (`docs/project-brief.md:37`).
- **Acuan Standar Terbuka:** OWASP API Security Top 10 (2023) & konvensi proyek (`docs/conventions.md`).

---

## 1. Ringkasan Eksekutif

**Status Kelayakan Produksi: TIDAK SIAP RILIS (Perlu Perbaikan Kritis Segera)**

Sistem migrasi autentikasi ke HttpOnly cookie (`sangray_staff_session`) sudah memiliki fondasi yang baik (scrypt + salt, `timingSafeEqual`, `httpOnly` + `sameSite: 'lax'`, `credentials: 'include'`, dan `resolveSafeRedirect` anti open-redirect). Namun audit menyeluruh menemukan **4 celah `CRITICAL`**, **6 celah `HIGH`**, **6 temuan `MEDIUM`**, dan **4 temuan `LOW`** yang secara langsung memicu:
1. **IDOR & kebocoran PII pelanggan** pada endpoint publik order karena `verifyOptionalAccessToken` mengabaikan validasi saat token kosong.
2. **Halaman Detail Pesanan Admin 100% tidak dapat dibuka/digunakan** karena masih memeriksa `authStore.token` yang kini selalu `''`.
3. **Kegagalan membaca `AUTH_SECRET` dari file `.env`** karena ter-strip oleh `validateEnv` (Zod), ditambah **CORS wildcard reflect + `credentials: true`**.
4. **Privilege escalation role `courier`** pada endpoint admin Pre-Order, Pricing, dan mutasi status order, serta constraint DB lama yang masih menolak role `'courier'`.
5. **UX sesi error ("Sesi autentikasi wajib disertakan")** akibat tombol "Masuk Demo Cepat" tidak menerbitkan cookie backend dan tidak adanya penanganan global `401 Unauthorized` untuk mereset sesi stale.

| Tingkat Keparahan | Jumlah | Ringkasan Fokus |
| :--- | :---: | :--- |
| **CRITICAL** | 4 | IDOR + PII leak (`verifyOptionalAccessToken`), `AdminOrderDetailV2View` rusak total, `AUTH_SECRET` ter-strip dari `.env`, CORS reflect + credentials |
| **HIGH** | 6 | RBAC bocor di `preorder` & `pricing`, `courier` bebas ubah status order, constraint DB tolak `courier`, tanpa rate limit login, `loginDevDemo` tanpa cookie, stale session tanpa handler 401 |
| **MEDIUM** | 6 | `accessTokenHash` bocor di response, kebocoran profil staf di `localStorage` lintas-akun, logout tanpa revokasi server-side, default owner seed di prod + log password, `/login` tidak auto-redirect, replay checkout tanpa `rawAccessToken` |
| **LOW** | 4 | Header `Bearer ` kosong di `CourierV2View`, non-constant-time hash check di `PaymentsService`, 403 noise di `AdminAccountV2View` untuk kurir, `.env.example` belum lengkap |

---

## 2. Matriks Cakupan Guard & RBAC Seluruh Backend Controller

Semua endpoint berada di bawah global prefix `/api/v1` (`src/main.ts:30`).

| Modul & Controller | Endpoint | Guard | `@Roles(...)` | Status Audit |
| :--- | :--- | :--- | :--- | :--- |
| `AppModule` (`app.module.ts:33`) | `GET /health` | Publik | - | Aman |
| `AdminAuthController` (`auth.module.ts:326`) | `POST /admin/auth/login` | Publik | - | **HIGH [H-04]**: Tanpa rate limit/throttler |
| `AdminAuthController` (`auth.module.ts:361`) | `POST /admin/auth/logout` | Publik | - | **MEDIUM [M-03]**: Hanya clear cookie, tanpa revokasi token |
| `AdminAuthController` (`auth.module.ts:368`) | `GET /admin/auth/me` | `AdminAuthGuard` | Semua staf aktif | Aman |
| `BannersController` (`banners.controller.ts:31,36`) | `GET /banners`, `GET /banners/:slug` | Publik | - | Aman |
| `BannersController` (`banners.controller.ts:45-74`) | `GET/POST/PATCH/DELETE /admin/banners*` | `AdminAuthGuard, RolesGuard` | `owner, manager, staff` | Aman |
| `CatalogController` (`catalog.module.ts:241-250`) | `GET /catalog`, `GET /catalog/:slug` | Publik | - | Aman |
| `AdminCatalogController` (`catalog.module.ts:256-380`) | Seluruh CRUD `/admin/catalog/*` (17 endpoint) | `AdminAuthGuard, RolesGuard` | `owner, manager, staff` | Aman |
| `OperationsController` (`operations.module.ts:576-590`) | `GET /operations/status`, `delivery-slots`, `settings` | Publik | - | Aman |
| `AdminOperationsController` (`operations.module.ts:596-644`) | `PUT settings`, `POST toggle-emergency`, `hours`, `exceptions`, `pickup-rules` | `AdminAuthGuard, RolesGuard` | `owner, manager, staff` | Aman |
| `PublicOrdersController` (`orders.module.ts:46,71`) | `POST /checkout`, `GET /orders/rating-summary` | Publik | - | **HIGH [H-04]**: Checkout tanpa rate limit; **MEDIUM [M-06]**: Idempotent replay tanpa `rawAccessToken` |
| `PublicOrdersController` (`orders.module.ts:76,86,94`) | `POST/GET /orders/:orderNumber/review`, `POST /orders/:orderNumber/payment-proof` | `verifyOptionalAccessToken` | - | **CRITICAL [C-01]**: Token opsional (bypass 100% jika kosong) + PII leak |
| `PublicOrdersController` (`orders.module.ts:104`) | `GET /orders/:orderNumber` | Token wajib (`safeTimingEqual`) | - | **MEDIUM [M-01]**: `accessTokenHash` ikut terekspos di response |
| `AdminOrdersController` (`orders.module.ts:132-157`) | `GET /admin/orders`, `GET /admin/orders/:id` | `AdminAuthGuard, RolesGuard` | `owner, manager, staff, courier` | Catatan: kurir bisa melihat semua order (termasuk pickup/GoSend), bukan hanya `cafe_courier` |
| `AdminOrdersController` (`orders.module.ts:143`) | `GET /admin/orders/rating-summary` | `AdminAuthGuard, RolesGuard` | `owner, manager, staff` | Aman |
| `AdminOrdersController` (`orders.module.ts:159`) | `PATCH /admin/orders/:id/status` | `AdminAuthGuard, RolesGuard` | `owner, manager, staff, courier` | **HIGH [H-02]**: Kurir bebas ubah status apa saja (batal/konfirmasi/non-kurir) |
| `PublicPaymentsController` (`payments.module.ts:262,267`) | `GET /payments/channels`, `GET /payments/instructions/:orderNumber` | Publik / Token wajib | - | **LOW [L-02]**: Bandingkan hash dengan `!==` (bukan `safeTimingEqual`) |
| `AdminPaymentsController` (`payments.module.ts:279-305`) | `GET/PUT /admin/payments/settings`, `POST /admin/payments/:orderId/confirm` | `AdminAuthGuard, RolesGuard` | `owner, manager, staff` | Aman |
| `PreorderController` (`preorder.controller.ts:29`) | `GET /preorder/active-batch` | Publik | - | Aman |
| `PreorderController` (`preorder.controller.ts:37-65`) | `GET/POST/PATCH/DELETE /admin/preorder/batches*` | **`AdminAuthGuard` SAJA** | **TIDAK ADA** | **HIGH [H-01]**: Role `courier` bisa CRUD batch PO |
| `PricingController` (`pricing.module.ts:24-36`) | `POST /pricing/delivery-quote`, `GET /pricing/cafe-location` | Publik | - | Aman |
| `AdminPricingController` (`pricing.module.ts:42-70`) | `GET/POST /admin/pricing/rules`, `GET/POST /admin/pricing/zones` | **`AdminAuthGuard` SAJA** | **TIDAK ADA** | **HIGH [H-01]**: Role `courier` bisa ubah tarif & zona ongkir |
| `PromotionsController` (`promotions.controller.ts:27-52`) | `GET active`, `POST validate`, `evaluate`, `auto-applicable` | Publik | - | Aman |
| `AdminPromotionsController` (`promotions.controller.ts:66-93`) | `GET/POST/PATCH/DELETE /admin/promotions*` | `AdminAuthGuard, RolesGuard` | `owner, manager, staff` | Aman |

---

## 3. Daftar Temuan Audit (Berurutan `CRITICAL` → `LOW`)

### CRITICAL

#### [C-01] Bypass Validasi Token (IDOR) & Eksposur PII Pelanggan pada Endpoint Publik Order
- **Lokasi:**
  - `src/modules/orders/orders.repository.ts:545-557` (`verifyOptionalAccessToken`)
  - `src/modules/orders/orders.repository.ts:752, 791` (`submitPaymentProof`)
  - `src/modules/orders/orders.repository.ts:808` (`createOrderReview`)
  - `src/modules/orders/orders.repository.ts:858` (`getOrderReview`)
- **Bukti Kode:**
  ```ts
  // src/modules/orders/orders.repository.ts:545-548
  private verifyOptionalAccessToken(accessTokenHash: string, rawToken?: string): void {
    if (!rawToken || rawToken.trim().length === 0) {
      return;
    }
  ```
  ```ts
  // src/modules/orders/orders.repository.ts:791
  return this.findOrderById(order.id);
  ```
- **Dampak:** Jika pemanggil tidak mengirimkan `token` (baik di query `?token=` maupun body `accessToken`), validasi dilewati sepenuhnya. Penyerang yang mengetahui/menebak `orderNumber` dapat:
  1. Memanggil `POST /api/v1/orders/:orderNumber/payment-proof` tanpa token untuk memalsukan bukti pembayaran **sekaligus menerima seluruh data order termasuk PII pelanggan** (nama, telepon, alamat antar, koordinat, daftar item, dan `accessTokenHash`) dari respons `findOrderById`.
  2. Memanggil `POST /api/v1/orders/:orderNumber/review` tanpa token untuk merusak rating kafe atau memblokir ulasan pelanggan asli.
  3. Memanggil `GET /api/v1/orders/:orderNumber/review` tanpa token untuk mengenumerasi nomor pesanan dan membaca ulasan orang lain.

#### [C-02] Halaman Detail Pesanan Admin (`AdminOrderDetailV2View`) 100% Rusak Akibat Sisa Cek `authStore.token`
- **Lokasi:**
  - `frontend/src/stores/auth.ts:86`
  - `frontend/src/views/AdminOrderDetailV2View.vue:173-176, 181-183, 186, 229, 241, 294, 299, 343, 348`
- **Bukti Kode:**
  ```ts
  // frontend/src/stores/auth.ts:86
  const token = computed(() => '');
  ```
  ```ts
  // frontend/src/views/AdminOrderDetailV2View.vue:173-176
  if (!authStore.isAuthenticated || !authStore.token) {
    router.replace('/v2/admin');
    return;
  }
  ```
  ```ts
  // frontend/src/views/AdminOrderDetailV2View.vue:229, 294, 343
  if (!authStore.token) return;
  ```
- **Dampak:** Karena `authStore.token` selalu string kosong `''` pasca migrasi ke HttpOnly cookie, setiap kali admin membuka `/admin/orders/:id`, `fetchOrderDetail()` langsung menendang pengguna kembali ke `/admin` (lewat `/v2/admin`). Seluruh handler mutasi (`updateStatus`, `handleConfirmCancel`, `confirmPayment`) juga langsung `return` tanpa memanggil API. Selain itu, baris `:186` mengecek `err?.status === 401`, padahal `ApiError` di `frontend/src/api/client.ts:4` memakai properti `statusCode` (bukan `status`).

#### [C-03] `AUTH_SECRET` di File `.env` Ter-strip oleh `validateEnv` (Zod)
- **Lokasi:**
  - `src/database/database.module.ts:12-31`
  - `src/app.module.ts:45-48`
  - `src/modules/auth/auth.module.ts:117-130`
  - `node_modules/@nestjs/config/dist/config.module.js:87-91`
- **Bukti Kode:**
  ```ts
  // src/database/database.module.ts:12-18
  export const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL wajib diisi'),
    APP_TIMEZONE: z.string().min(1).default('Asia/Jakarta'),
    CORS_ORIGIN: z.string().default('*'),
  });
  ```
- **Dampak:** `z.object(...)` secara default men-strip semua key yang tidak dideklarasikan. `@nestjs/config` menyimpan hasil return `validateEnv(config)` sebagai `validatedEnvConfig` dan hanya menuliskan key hasil validasi ke `process.env`. Akibatnya, jika `AUTH_SECRET` dikonfigurasi melalui file `.env` (tanpa di-export di shell OS):
  - Di `NODE_ENV=production`, `AuthService` gagal boot dengan error `AUTH_SECRET wajib diatur...` meskipun `.env` sudah mengisinya.
  - Di `NODE_ENV=development`, `AUTH_SECRET` di `.env` diam-diam diabaikan dan selalu jatuh ke `DEFAULT_DEV_AUTH_SECRET` (`sangray-default-secure-auth-secret-key-2026`).

#### [C-04] CORS Wildcard Reflect + `credentials: true` Membuka Cross-Origin Credentialed Request / CSRF
- **Lokasi:**
  - `src/main.ts:16-28`
  - `src/database/database.module.ts:17`
- **Bukti Kode:**
  ```ts
  // src/main.ts:16-28
  const corsOriginRaw = config.get<string>('CORS_ORIGIN', '*').trim();
  const corsOrigin =
    corsOriginRaw === '*' || corsOriginRaw === ''
      ? true
      : corsOriginRaw.split(',').map((o) => o.trim()).filter(Boolean);

  app.enableCors({
    origin: corsOrigin,
    credentials: true,
  });
  ```
- **Dampak:** Ketika `CORS_ORIGIN` tidak diset atau bernilai `'*'` (nilai default di `envSchema`), Express/NestJS CORS dengan `origin: true` dan `credentials: true` akan memantulkan **origin apa pun** pada header `Access-Control-Allow-Origin` disertai `Access-Control-Allow-Credentials: true`. Situs berbahaya pihak ketiga dapat melakukan permintaan lintas-origin dengan cookie sesi staf (untuk GET/simple request maupun jika `sameSite` tidak menahan konteks tertentu) dan membaca respons data sensitif.

---

### HIGH

#### [H-01] Celah Privilege Escalation RBAC: Role `courier` Bisa Mengakses & Mengubah Admin Pre-Order & Pricing
- **Lokasi:**
  - `src/modules/preorder/preorder.controller.ts:37-65` (`GET/POST/PATCH/DELETE admin/preorder/batches`)
  - `src/modules/pricing/pricing.module.ts:42-70` (`GET/POST admin/pricing/rules` & `zones`)
- **Bukti:** Kedua controller hanya memasang `@UseGuards(AdminAuthGuard)` tanpa `RolesGuard` dan tanpa `@Roles('owner', 'manager', 'staff')`.
- **Dampak:** Akun kurir dapat membuat, mengubah, atau menghapus jadwal/kuota Pre-Order serta memanipulasi tarif ongkir dan zona pengiriman.

#### [H-02] `PATCH /admin/orders/:id/status` Tidak Membatasi Hak Mutasi untuk Role `courier`
- **Lokasi:**
  - `src/modules/orders/orders.module.ts:159-167`
  - `src/modules/orders/orders.repository.ts:649-691`
- **Bukti:** `AdminOrdersController.updateStatus` mengizinkan `@Roles('owner', 'manager', 'staff', 'courier')`, tetapi hanya meneruskan `req.user?.id` ke `ordersRepo.updateOrderStatus(id, dto, req.user?.id)` tanpa memeriksa role atau `fulfillmentType`.
- **Dampak:** Akun `courier` dapat membatalkan pesanan (`cancelled`), mengonfirmasi pesanan (`confirmed`), mengubah status pesanan `pickup` / `gosend_estimate`, menandai COD lunas (`completed` di baris `:672-674`), dan tercatat sebagai `actorType: 'admin'` di riwayat status (`:686`).

#### [H-03] Constraint DB Lama `admin_users_role_check` Tidak Terhapus Sehingga Menolak Role `'courier'`
- **Lokasi:**
  - `src/database/migrations/0000_initial.sql:7`
  - `src/database/migrations/0007_v2_schema_alignment.sql:11, 49`
- **Bukti:** `0000_initial.sql:7` mendefinisikan inline constraint `CHECK (role IN ('owner','manager','staff'))` yang otomatis dinamai PostgreSQL `admin_users_role_check`. Migrasi `0007_v2_schema_alignment.sql:11` hanya menjalankan `DROP CONSTRAINT IF EXISTS "admin_users_role_ck"` (nama baru), sehingga `admin_users_role_check` tetap tersisa.
- **Dampak:** Pada database yang diinisialisasi dari `0000_initial.sql`, operasi INSERT/UPDATE user dengan `role = 'courier'` akan gagal karena melanggar `admin_users_role_check`. Selain itu, terdapat dua file migrasi dengan nomor prefix sama (`0007_promotions_po_courier.sql` dan `0007_v2_schema_alignment.sql`).

#### [H-04] Tidak Ada Rate Limiting / Throttling pada Login Admin dan Checkout
- **Lokasi:**
  - `src/app.module.ts:43-62`
  - `src/modules/auth/auth.module.ts:330-359`
  - `src/modules/orders/orders.module.ts:46-69`
- **Bukti:** Tidak ada `ThrottlerModule` / `@Throttle` di seluruh backend, meskipun `docs/conventions.md:34` mewajibkannya dan frontend (`frontend/src/views/StaffLoginV2View.vue:95`) sudah menangani respons `429`.
- **Dampak:** Endpoint `POST /api/v1/admin/auth/login` rentan terhadap serangan brute-force credential stuffing tanpa batas.

#### [H-05] Tombol "Masuk Demo Cepat" (`loginDevDemo`) Membuat Sesi Palsu Tanpa Cookie Backend
- **Lokasi:**
  - `frontend/src/stores/auth.ts:185-206`
  - `frontend/src/views/StaffLoginV2View.vue:110-147`
- **Bukti:** `loginDevDemo()` hanya mengisi `adminUser.value` di state Pinia (`isDevDemoSession.value = true`) tanpa memanggil `POST /api/v1/admin/auth/login` sehingga browser tidak menerima cookie `sangray_staff_session`.
- **Dampak:** Pengguna lolos dari `router.beforeEach` dan masuk ke `/admin` atau `/kurir`, namun seluruh permintaan API ke `/api/v1/admin/*` langsung gagal dengan `401 Unauthorized: Sesi autentikasi wajib disertakan`.

#### [H-06] Tidak Ada Penanganan Global `401 Unauthorized` & Sesi Stale Ter-cache Permanen di `authStore`
- **Lokasi:**
  - `frontend/src/api/client.ts:31-40`
  - `frontend/src/stores/auth.ts:88-91`
  - `frontend/src/router/index.ts:207`
- **Bukti:**
  - `hydrateSession()` di `auth.ts:89-91` langsung mengembalikan cache `isAuthenticated.value` jika `isHydrated.value === true` (selama tab belum di-reload).
  - `request()` di `api/client.ts:31-40` langsung melempar `ApiError` tanpa mereset sesi `authStore` maupun mengarahkan pengguna ke `/login` saat menerima `401` dari endpoint `/admin/*`.
- **Dampak:** Jika cookie kedaluwarsa, dihapus, atau akun staf dinonaktifkan (`isActive = false`) di tengah sesi, navigasi antar-halaman admin tetap diizinkan oleh router guard dan pengguna terjebak error `"Sesi autentikasi wajib disertakan"` / `"Token tidak valid atau telah kedaluwarsa"` pada setiap aksi sampai reload manual.

---

### MEDIUM

#### [M-01] `accessTokenHash` Terekspos dalam Response JSON Order
- **Lokasi:** `src/modules/orders/orders.repository.ts:921-932`, `src/modules/orders/orders.module.ts:128`.
- **Dampak:** `enrichOrderDetails` melakukan spread `...order` mentah sehingga kolom internal `accessTokenHash` ikut dikirim ke klien publik (`GET /orders/:orderNumber`) dan admin.

#### [M-02] Kebocoran Profil Staf Lintas-Akun di `localStorage` (`sangray_v2_staff_profile`)
- **Lokasi:**
  - `frontend/src/views/AdminAccountV2View.vue:56, 84-101, 172-188, 518-529`
  - `frontend/src/stores/auth.ts:30-34, 150-165`
- **Dampak:** Perubahan profil staf hanya disimpan di key tunggal `sangray_v2_staff_profile` (tidak disinkronkan ke tabel `admin_users`, tidak di-scope per `user.id`, dan tidak dihapus saat `logout()`). Jika Admin A mengedit profil lalu logout dan Kurir B login di perangkat yang sama, nama & email Admin A akan menimpa tampilan profil Kurir B.

#### [M-03] Logout Tidak Merevokasi Token Server-Side & `AdminAuthGuard` Masih Menerima Bearer Token
- **Lokasi:** `src/modules/auth/auth.module.ts:270-274, 352-358, 361-366`.
- **Dampak:** Token sesi HMAC bersifat stateless selama 7 hari (`STAFF_SESSION_TTL_SECONDS`). `POST /admin/auth/logout` hanya menghapus cookie di browser; jika token sempat bocor (misalnya dari body response `accessToken` di non-prod atau penyadapan), token tetap dapat dipakai hingga 7 hari ke depan baik via cookie maupun header `Authorization: Bearer`.

#### [M-04] Auto-Seed Akun Owner Default Hardcoded & Password Dicetak ke Log
- **Lokasi:** `src/modules/auth/auth.module.ts:137-160`.
- **Dampak:** Jika tabel `admin_users` kosong di environment mana pun (termasuk `production`), server otomatis membuat `owner@sangray.id` dengan password hardcoded `AdminSangray2026!` dan mencetak password plaintext tersebut ke log aplikasi (`:156-158`).

#### [M-05] Staf yang Sudah Terautentikasi Tidak Di-redirect Otomatis Saat Membuka `/login`
- **Lokasi:** `frontend/src/router/index.ts:201-204`, `frontend/src/views/StaffLoginV2View.vue`.
- **Dampak:** `router.beforeEach` langsung `return true` untuk route tanpa `meta.requiresStaff`. Staf dengan sesi cookie aktif yang membuka `/login` tetap ditampilkan form login alih-alih diarahkan ke `/admin` atau `/kurir`.

#### [M-06] Idempotent Replay `POST /checkout` Tidak Mengembalikan `rawAccessToken`
- **Lokasi:** `src/modules/orders/orders.module.ts:59-66` vs `frontend/src/views/CheckoutV2View.vue:930-932`.
- **Dampak:** Jika terjadi retry jaringan dengan `Idempotency-Key` yang sama, backend mengembalikan `order` tanpa `rawAccessToken` dan `trackingUrl` tanpa `?token=...`. Frontend (`CheckoutV2View.vue:932`) menolak respons tersebut karena mensyaratkan `!rawAccessToken`, sehingga pelanggan gagal diarahkan ke halaman pembayaran/tracking.

---

### LOW

#### [L-01] `CourierV2View.vue` Mengirim Header `Authorization: Bearer ` Kosong
- **Lokasi:** `frontend/src/views/CourierV2View.vue:405, 520`.
- **Detail:** Baris `:520` mengirim `headers: { Authorization: 'Bearer ${authStore.token}' }` saat `PATCH /admin/orders/:id/status`, yang menghasilkan header `Authorization: Bearer ` karena `authStore.token === ''`. Saat ini tertolong karena `AdminAuthGuard` memprioritaskan `cookieToken || bearerToken`, tetapi tetap merupakan residu migrasi yang membingungkan.

#### [L-02] Perbandingan Hash Token Tidak Constant-Time di `PaymentsService.getInstructions`
- **Lokasi:** `src/modules/payments/payments.module.ts:166`.
- **Detail:** Menggunakan `tokenHash !== order.accessTokenHash` alih-alih `safeTimingEqual` seperti di `PublicOrdersController.trackOrder`.

#### [L-03] `AdminAccountV2View.vue` Memanggil `GET /admin/promotions` Saat Login Sebagai `COURIER`
- **Lokasi:** `frontend/src/views/AdminAccountV2View.vue:531-539`.
- **Detail:** `onMounted` memanggil `fetchAdminPromosFromApi()` tanpa mengecek `loggedInRole.value === 'ADMIN'`, menyebabkan request `403 Forbidden` yang tidak perlu setiap kurir membuka halaman Akun.

#### [L-04] `.env.example` Belum Mendokumentasikan Variabel Auth & CORS
- **Lokasi:** `.env.example:1-4`.
- **Detail:** Tidak mencantumkan `AUTH_SECRET` dan `CORS_ORIGIN` (serta catatan keamanan produksi).

---

## 4. Poin yang Sudah Terverifikasi Baik

- **Cookie Middleware & Opsi Cookie:** `cookieParser()` terpasang di `src/main.ts:14`; `buildStaffCookieOptions` (`src/modules/auth/auth.module.ts:44-55`) memakai `httpOnly: true`, `secure: isProd`, `sameSite: 'lax'`, `path: '/'`, `maxAge` 7 hari, dan opsi `clearCookie` konsisten.
- **Kriptografi Password & Verifikasi Akun Aktif:** `hashPassword`/`verifyPassword` memakai `scrypt` + 16-byte random salt + `timingSafeEqual` (`auth.module.ts:57-74`). `AdminAuthGuard` memverifikasi status `isActive` langsung ke DB di tiap request (`auth.module.ts:250, 284`).
- **Vite Proxy & `credentials: 'include'`:** `frontend/vite.config.ts:14-19` mem-proxy `/api` ke `http://127.0.0.1:3000` (same-origin di browser). Seluruh pemanggilan API internal di `frontend/src/` melewati `request()` di `frontend/src/api/client.ts:22-26` yang sudah menyertakan `credentials: 'include'`. (Dua `fetch()` lain di `V2AddressMapSheet.vue:95` dan `location.ts:117` adalah pemanggilan layanan eksternal geocoding).
- **Anti Open-Redirect & Route Guard Frontend:** `resolveSafeRedirect` (`StaffLoginV2View.vue:30-64`) memblokir `//`, `/\`, `\`, CRLF, loop `/login`, dan membatasi redirect kurir ke `/admin/*`. Seluruh route `/admin/*` dan `/kurir` di `frontend/src/router/index.ts:95-148` sudah dilengkapi `meta.requiresStaff` dan `allowedRoles`.

---

## 5. Rekomendasi Perbaikan Terurut (Prioritas Eksekusi)

1. **P0 — `role-backend` (Keamanan Kritis):**
   - Ganti `verifyOptionalAccessToken` menjadi **wajib token** pada `submitPaymentProof`, `createOrderReview`, dan `getOrderReview`; hilangkan `accessTokenHash` dari output `enrichOrderDetails` dan kembalikan payload minimal pada `submitPaymentProof` (`[C-01]`, `[M-01]`).
   - Tambahkan `AUTH_SECRET` ke `envSchema` di `src/database/database.module.ts` (wajib minimal 32 karakter saat `NODE_ENV=production`) dan dokumentasikan di `.env.example` (`[C-03]`, `[L-04]`).
   - Perketat CORS di `src/main.ts`: larang `origin: true` / `*` bersama `credentials: true` di produksi; gunakan daftar origin eksplisit (`[C-04]`).
2. **P0 — `role-frontend` (Fungsionalitas Admin Rusak):**
   - Hapus seluruh cek `!authStore.token` dan header `Authorization: Bearer ...` di `AdminOrderDetailV2View.vue` dan `CourierV2View.vue`; perbaiki `err?.status` menjadi `err?.statusCode` (`[C-02]`, `[L-01]`).
   - Tambahkan handler global `401 Unauthorized` pada `api/client.ts` (khusus endpoint `/admin/*` non-login) untuk mereset sesi `authStore` (`isHydrated = false`, `adminUser = null`) dan redirect ke `/login?redirect=...` (`[H-06]`).
   - Ubah tombol "Masuk Demo Cepat" di `StaffLoginV2View.vue` agar benar-benar memanggil `authStore.login(...)` ke kredensial dev backend (atau hapus `loginDevDemo` mock agar selalu mendapat cookie valid) (`[H-05]`).
3. **P1 — `role-backend` & `role-database` (RBAC, DB Constraint, Rate Limit):**
   - Tambahkan `RolesGuard` + `@Roles('owner', 'manager', 'staff')` di `PreorderController` (`/admin/preorder/*`) dan `AdminPricingController` (`/admin/pricing/*`) (`[H-01]`).
   - Teruskan `req.user.role` ke `OrdersRepository.updateOrderStatus` dan batasi role `courier` hanya boleh mengubah order `cafe_courier` untuk transisi `ready -> delivering -> completed` (serta catat `actorType: 'courier'`) (`[H-02]`).
   - Buat migrasi maju baru (`0008_fix_admin_users_role_constraint.sql`) yang men-drop `admin_users_role_check` (inline constraint lama dari `0000_initial.sql`) agar role `'courier'` dapat disimpan di PostgreSQL (`[H-03]`).
   - Pasang `@nestjs/throttler` pada `POST /admin/auth/login` dan `POST /checkout` (`[H-04]`).
4. **P2 — Hardening & Polish (`role-backend` & `role-frontend`):**
   - Scope `sangray_v2_staff_profile` per `user.id` atau hapus saat `logout()` (idealnya sinkron ke endpoint profil backend) (`[M-02]`).
   - Nonaktifkan auto-seed password default hardcoded di `NODE_ENV=production` dan jangan cetak password ke log (`[M-04]`).
   - Tambahkan redirect otomatis di `router.beforeEach` jika user terautentikasi membuka `/login` (`[M-05]`), gunakan `safeTimingEqual` di `PaymentsService.getInstructions` (`[L-02]`), dan cegah `Courier` memanggil `fetchAdminPromosFromApi` di `AdminAccountV2View.vue` (`[L-03]`).
   - Evaluasi mekanisme revokasi sesi server-side (mis. `tokenVersion` di tabel `admin_users` atau tabel `admin_sessions`) untuk logout sejati (`[M-03]`) dan perbaiki kontrak replay idempotency checkout (`[M-06]`).
