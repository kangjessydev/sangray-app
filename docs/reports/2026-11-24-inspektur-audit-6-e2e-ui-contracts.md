# Laporan Audit-6 — Integrasi UI/UX, Kontrak API End-to-End, Error Handling & Polling

**Tanggal:** 2026-11-24  
**Peran:** `role-inspektur` (Mode Audit Saja / *Audit-Only Mode* — **ZERO CODE CHANGE**)  
**Ruang Lingkup:** Seluruh `frontend/src/` (22 Views V2, 43 Komponen V2, Router, Stores, API Client, Utils) vs Kontrak Endpoint & DTO di `src/modules/**`  
**Acuan Standar Terbuka (*Open Attribution*):**
- Vercel Web Interface Guidelines (aksesibilitas keyboard, `focus-visible`, larangan `transition: all`, semantik interaksi)
- W3C WCAG 2.1 Level AA (SC 2.1.1 Keyboard, SC 2.4.7 Focus Visible)
- OWASP Top 10 / REST API Security & Resilience Practices (penanganan sesi 401, idempotensi, privasi token)

---

## Ringkasan Eksekutif

**Status Kelayakan Produksi:** **TIDAK SIAP RILIS (BLOCKED — 4 Temuan CRITICAL, 6 HIGH)**

Secara visual sebagian besar antarmuka V2 sudah lengkap, tetapi penelusuran *end-to-end* (UI → Store/API Client → Controller/DTO/Service NestJS) menemukan beberapa pemutusan kontrak fatal yang membuat fitur inti **100% tidak dapat digunakan** atau **memberi konfirmasi palsu**:
1. **Halaman Detail Pesanan Admin (`/admin/orders/:id`) mati total** — guard `if (!authStore.token)` selalu bernilai *falsy* karena migrasi ke HttpOnly cookie mengunci `authStore.token = ''`, sehingga admin selalu di-redirect balik ke `/admin`.
2. **Kontrak idempotent replay `POST /api/v1/checkout` pecah** — backend tidak mengembalikan `rawAccessToken` saat replay, sedangkan frontend memperlakukannya sebagai error fatal.
3. **Kontrak `app_settings.payment_settings` pecah** antara `PUT /admin/operations/settings` (format *flat*) dan `GET /payments/instructions/:orderNumber` (membaca format *nested* legacy).
4. **Fitur "Kirim Struk ke Email"** di sisi pelanggan dan admin adalah simulasi palsu (`setTimeout`), dan halaman `InvoiceV2View` tidak pernah mengambil data dari server (hanya `localStorage`).

### Ringkasan Jumlah Temuan

| Severitas | Jumlah | Kode Temuan |
| :--- | :---: | :--- |
| **CRITICAL** | **4** | `C-01`, `C-02`, `C-03`, `C-04` |
| **HIGH** | **6** | `H-01`, `H-02`, `H-03`, `H-04`, `H-05`, `H-06` |
| **MEDIUM** | **7** | `M-01`, `M-02`, `M-03`, `M-04`, `M-05`, `M-06`, `M-07` |
| **LOW** | **4** | `L-01`, `L-02`, `L-03`, `L-04` |
| **TOTAL** | **21** | — |

---

## Matriks Ringkas Sinkronisasi Alur Data (UI ➔ API ➔ DB)

| Alur / Fitur UI | Endpoint Backend | Status Alur Data | Catatan |
| :--- | :--- | :--- | :--- |
| Detail Pesanan Admin (`/admin/orders/:id`) | `GET /admin/orders/:id`, `PATCH /admin/orders/:id/status`, `POST /admin/payments/:orderId/confirm` | **PUTUS TOTAL** (`C-01`) | Guard `!authStore.token` selalu true karena `token = ''` |
| Checkout Retry / Idempotent Replay | `POST /checkout` (`Idempotency-Key`) | **PECAH** (`C-02`) | Replay tidak mengembalikan `rawAccessToken` yang diwajibkan FE |
| Instruksi Pembayaran (`/pembayaran/:id`) | `GET /payments/instructions/:orderNumber` ↔ `PUT /admin/operations/settings` | **PECAH** (`C-03`) | Format JSON `payment_settings` *flat* vs *nested* |
| Struk / Invoice Pelanggan (`/invoice/:id`) | *(Tidak memanggil API)* | **PUTUS (LocalStorage Only)** (`C-04`) | Tidak pernah memanggil `GET /orders/:orderNumber` |
| Kirim Struk via Email (Customer & Admin) | *(Tidak ada endpoint)* | **PALSU (Mock `setTimeout`)** (`C-04`) | Menampilkan sukses palsu setelah 450–550ms |
| Batch Pre-Order (`/preorder` & Home) | `GET /preorder/active-batch`, `/admin/preorder/batches` | **PUTUS TOTAL** (`H-01`) | `activeBatch` selalu `null`; 5 endpoint BE tidak dipakai |
| Pusat Notifikasi (`/notifikasi`) | *(Tidak ada endpoint / producer)* | **DEAD SHELL** (`H-05`) | `addNotification()` tidak pernah dipanggil di mana pun |
| Edit Profil Staf (`/admin/account`) | *(Tidak ada endpoint)* | **LOKAL ONLY** (`H-05`) | Hanya menulis `localStorage` & Pinia store |
| Kirim Ulasan Pesanan (`V2OrderReviewModal`) | `POST /orders/:orderNumber/review` | **SILENT FAILURE** (`H-04`) | `synced: false` diabaikan; modal tetap menutup sukses |
| Katalog, Promo & Banner CRUD | `/catalog`, `/admin/catalog/*`, `/promotions/*`, `/banners/*` | **SINKRON** | Sudah terhubung ke PostgreSQL via `v2CatalogApi` & `v2PromoStorage` |

---

## Daftar Temuan

### CRITICAL

#### `C-01` — Halaman Detail Pesanan Admin (`/admin/orders/:id`) 100% Tidak Dapat Diakses & Seluruh Aksi Mutasi Mati Total
- **Lokasi Bukti:**
  - `frontend/src/stores/auth.ts:86`
  - `frontend/src/views/AdminOrderDetailV2View.vue:173-176, 182, 229, 241, 294, 299, 343, 348`
- **Bukti Kode / Perilaku:**
  - Di `auth.ts:86`, `const token = computed(() => '');` selalu mengembalikan string kosong karena autentikasi staf telah bermigrasi ke HttpOnly cookie.
  - Di `AdminOrderDetailV2View.vue:173-176`:
    ```ts
    if (!authStore.isAuthenticated || !authStore.token) {
      router.replace('/v2/admin');
      return;
    }
    ```
  - Di `AdminOrderDetailV2View.vue:229` (`updateStatus`), `:294` (`handleConfirmCancel`), dan `:343` (`confirmPayment`), ketiganya juga memiliki guard `if (!authStore.token) return;`.
- **Skenario Dampak Nyata:** Setiap kali admin mengklik pesanan dari daftar KDS (`AdminOrdersV2View.vue:266`) untuk melihat detail, mencetak struk, memverifikasi bukti bayar, atau membatalkan pesanan, browser langsung menendang admin kembali ke `/admin`. Halaman detail pesanan admin 100% tidak dapat diakses di produksi.
- **Arah Perbaikan:** Hapus seluruh pemeriksaan `!authStore.token` dan header `Authorization: Bearer ${authStore.token}` di `AdminOrderDetailV2View.vue`; cukup bergantung pada `authStore.isAuthenticated` dan cookie `credentials: 'include'` yang sudah dikirim otomatis oleh `request()`.

---

#### `C-02` — Kontrak Idempotent Replay `POST /api/v1/checkout` Pecah (`rawAccessToken` Hilang Saat Replay)
- **Lokasi Bukti:**
  - `src/modules/orders/orders.module.ts:59-66`
  - `frontend/src/views/CheckoutV2View.vue:928-934`
- **Bukti Kode / Perilaku:**
  - Saat `Idempotency-Key` yang sama dikirim ulang, `PublicOrdersController.checkout()` (`orders.module.ts:59-66`) mengembalikan:
    ```ts
    return {
      message: 'Pesanan telah diproses sebelumnya (Idempotent replay)',
      order: existing,
      trackingUrl: `/orders/${existing.orderNumber}`,
    };
    ```
    **tanpa properti `rawAccessToken`**.
  - Sementara `CheckoutV2View.vue:930-934` mewajibkan `rawAccessToken`:
    ```ts
    const rawAccessToken = apiRes?.rawAccessToken?.trim();
    if (!serverOrder || !orderId || !rawAccessToken) {
      throw new Error('Respons server tidak lengkap saat membuat pesanan. Silakan coba lagi.');
    }
    ```
- **Skenario Dampak Nyata:** Ketika koneksi pelanggan sempat terputus setelah server menyimpan pesanan lalu FE melakukan retry dengan `Idempotency-Key` yang sama, FE justru melempar error, tidak mengosongkan keranjang, dan tidak mengarahkan pelanggan ke halaman pembayaran/tracking. Pelanggan mengira checkout gagal dan berpotensi membuat pesanan ganda.
- **Arah Perbaikan:** Selaraskan kontrak idempotent replay: simpan atau kembalikan token akses yang diperlukan untuk replay sesi idempotensi yang sah (atau tangani replay gracefully di FE bila pesanan sudah ada di indeks lokal/response replay).

---

#### `C-03` — Kontrak Skema `app_settings.payment_settings` Pecah antara `PUT /admin/operations/settings` vs `GET /payments/instructions/:orderNumber`
- **Lokasi Bukti:**
  - `src/modules/operations/operations.module.ts:498`
  - `src/modules/payments/payments.module.ts:84-91, 170-183`
  - `frontend/src/views/PaymentV2View.vue:336-352`
- **Bukti Kode / Perilaku:**
  - Saat admin menyimpan pengaturan kanal pembayaran dari `/admin/account`, `operations.module.ts:498` menulis `dto.paymentSettings` dengan skema **flat** (`bankName`, `bankAccountNumber`, `bankAccountHolder`, `qrisImageUrl`, `qrisEnabled`, `bankTransferEnabled`, `codEnabled`) ke `app_settings` key `payment_settings`.
  - Namun `PaymentsService.getSettings()` (`payments.module.ts:84-91`) dan `getInstructions()` (`payments.module.ts:173-182`) membaca key yang sama dan men-spread `...settings.bankTransfer` serta `...settings.gopayQris` (skema **nested** legacy) tanpa melewati `normalizePaymentChannelSettings()`.
  - Di `PaymentV2View.vue:343`, kegagalan endpoint instruksi juga ditelan diam-diam dengan `.catch(() => null)`.
- **Skenario Dampak Nyata:** Segera setelah admin memperbarui nomor rekening atau gambar QRIS melalui `/admin/account`, `GET /api/v1/payments/instructions/:orderNumber` mengembalikan `instructions: { type: 'bank_transfer' }` atau `{ type: 'gopay_qris' }` **kosong tanpa nomor rekening/QRIS**. Pelanggan di `/pembayaran/:id` tidak menerima instruksi pembayaran terbaru dari server.
- **Arah Perbaikan:** Normalisasi bacaan `payment_settings` di `PaymentsService.getSettings()` / `getInstructions()` menggunakan `normalizePaymentChannelSettings()` (satu skema kanonis), dan tampilkan peringatan di `PaymentV2View.vue` bila instruksi gagal dimuat. *(Cross-ref Audit-3 & Audit-5)*

---

#### `C-04` — Fitur "Kirim Struk ke Email" adalah Simulasi Palsu (`setTimeout` Mock) & `InvoiceV2View` Tidak Terhubung ke Backend API
- **Lokasi Bukti:**
  - `frontend/src/views/InvoiceV2View.vue:236-257, 306-360`
  - `frontend/src/components/v2/admin/orders/AdminOrderReceiptSheet.vue:64-77`
- **Bukti Kode / Perilaku:**
  - `InvoiceV2View.vue:251-256`: `handleSendEmail()` hanya menjalankan `window.setTimeout(..., 550)` lalu menetapkan `emailSentTo.value = trimmed` tanpa satu pun panggilan API.
  - `AdminOrderReceiptSheet.vue:72-76`: `handleSendEmailReceipt()` hanya menjalankan `window.setTimeout(..., 450)` lalu menampilkan `toastStore.success('Struk #... dikirim ke ...')`.
  - `InvoiceV2View.vue:306-360`: `loadInvoice()` **hanya** memanggil `findStoredV2Order(lookupKey)` (dari `localStorage`), tidak pernah memanggil `GET /api/v1/orders/:orderNumber?token=...`.
- **Skenario Dampak Nyata:**
  1. Pelanggan dan admin ditipu oleh status "Terkirim" palsu padahal tidak ada email struk yang pernah dikirimkan.
  2. Tautan struk `/invoice/:id?t=...` yang dibuka di perangkat lain, mode incognito, atau setelah clear browser storage selalu gagal ("Struk pesanan tidak ditemukan"). Status pembayaran di struk juga basi (*stale*) terhadap status terbaru di server.
- **Arah Perbaikan:** Sambungkan `InvoiceV2View.loadInvoice()` ke `GET /api/v1/orders/:orderNumber?token=...` (seperti `TrackingV2View`). Untuk pengiriman email struk, hubungkan ke layanan email backend nyata atau nonaktifkan/sembunyikan tombol kirim email sampai endpoint pengiriman tersedia.

---

### HIGH

#### `H-01` — Modul Pre-Order Batch (`GET /preorder/active-batch` & `/admin/preorder/batches`) 100% Terputus dari Frontend
- **Lokasi Bukti:**
  - `src/modules/preorder/preorder.controller.ts:29-65`
  - `frontend/src/views/PreorderV2View.vue:41, 100-125, 398, 496-532`
  - `frontend/src/views/HomeV2View.vue:125, 888-920`
- **Bukti Kode / Perilaku:**
  - Backend sudah menyediakan 5 endpoint penuh (`GET /preorder/active-batch` dan CRUD `/admin/preorder/batches`), tetapi `PreorderV2View.vue` dan `HomeV2View.vue` hanya menginisialisasi `ref<PoBatch | null>(null)` tanpa pernah memanggil endpoint tersebut.
  - `isBatchOpen` (`PreorderV2View.vue:101`) mengembalikan `true` bila `activeBatch.value === null`, dan `poBatchId` di keranjang (`PreorderV2View.vue:398`) selalu `null`.
- **Skenario Dampak Nyata:** Pelanggan tidak pernah melihat nama batch PO, batas waktu tutup PO, maupun tanggal pengiriman PO; guard penutupan PO di UI tidak pernah bekerja; dan admin tidak memiliki UI untuk mengelola batch PO.
- **Arah Perbaikan:** Panggil `GET /preorder/active-batch` di `PreorderV2View.vue` dan `HomeV2View.vue`, serta tambahkan manajemen batch PO di panel admin (atau dokumentasikan penundaannya secara eksplisit). *(Cross-ref Audit-4)*

---

#### `H-02` — Tidak Ada Penanganan `401 Unauthorized` Terpusat, Bug `err?.status` vs `err.statusCode`, dan Silent Polling Terus Menembak API Saat Sesi Habis
- **Lokasi Bukti:**
  - `frontend/src/api/client.ts:4, 31-40`
  - `frontend/src/views/AdminOrderDetailV2View.vue:186`
  - `frontend/src/views/AdminOrdersV2View.vue:234-239, 512-515`
  - `frontend/src/views/CourierV2View.vue:411-418, 670-674`
  - `frontend/src/views/TrackingV2View.vue:216-229`
- **Bukti Kode / Perilaku:**
  - `ApiError` di `client.ts:4` menggunakan properti `statusCode: number`, namun `AdminOrderDetailV2View.vue:186` mengecek `err?.status === 401` (selalu `false`).
  - Tidak ada handler global `401` di `client.ts` untuk membersihkan `authStore` dan mengarahkan staf ke `/login`.
  - Pada `AdminOrdersV2View.vue:237` dan `CourierV2View.vue:414`, saat silent polling mendapat `401`, error ditelan (`if (!isSilent)` / `if (!silent)` = `false`) dan `setInterval` tidak dihentikan.
  - Pada `TrackingV2View.vue:224-228`, saat silent polling mendapat `401` atau `404`, `stopPolling()` tidak pernah dipanggil.
- **Skenario Dampak Nyata:** Ketika sesi cookie staf habis di tengah jam operasional, admin/kurir terus melihat daftar pesanan lama (stale) tanpa tahu sesi mereka sudah mati, sementara browser terus membanjiri server dengan request `401`.
- **Arah Perbaikan:** Perbaiki pengecekan menjadi `err instanceof ApiError && err.statusCode === 401`; tambahkan mekanisme penanganan 401 terpusat untuk rute staf (clear session + stop polling + redirect `/login?redirect=...`); hentikan polling `TrackingV2View` saat menerima `401`/`404`.

---

#### `H-03` — Overlapping Polling & Background Polling Tanpa Guard pada KDS Admin (`AdminOrdersV2View`) dan Kurir (`CourierV2View`)
- **Lokasi Bukti:**
  - `frontend/src/views/AdminOrdersV2View.vue:201-207, 503-515`
  - `frontend/src/views/CourierV2View.vue:385-402, 670-674`
- **Bukti Kode / Perilaku:**
  - Di `AdminOrdersV2View.vue:201-207`:
    ```ts
    if (isLoadingOrders.value) return;
    const isSilent = Boolean(options.silent);
    if (!isSilent) {
      isLoadingOrders.value = true;
    ```
    Saat dipanggil oleh polling atau `window.focus` (`isSilent = true`), `isLoadingOrders` tidak pernah di-set `true`, sehingga request paralel bisa saling tumpang tindih (*overlapping*).
  - Di `CourierV2View.vue:670-674`, `setInterval` 30 detik tidak mengecek `document.visibilityState === 'hidden'` dan `fetchCourierOrders(true)` tidak memiliki guard `isFetching` maupun `AbortController`.
- **Skenario Dampak Nyata:** Pada koneksi seluler kurir yang lambat, beberapa request `GET /admin/orders` berjalan bersamaan dan respons lama dapat menimpa data terbaru; tab kurir di background terus menembak API dan menguras baterai/kuota.
- **Arah Perbaikan:** Gunakan flag `isFetching` terpisah (di-set `true` untuk silent maupun non-silent) + `AbortController` pada unmount, serta tambahkan guard `if (document.visibilityState === 'hidden') return;` di `CourierV2View.vue`.

---

#### `H-04` — Silent Error Swallowing & Optimistic `localStorage` Write Tanpa Rollback pada Ulasan Pesanan & Pengaturan Operasional
- **Lokasi Bukti:**
  - `frontend/src/utils/v2OrderReviewStorage.ts:382-411`
  - `frontend/src/components/v2/V2OrderReviewModal.vue:101-116`
  - `frontend/src/utils/v2OperationalStorage.ts:919-954`
- **Bukti Kode / Perilaku:**
  - `submitOrderReviewToApi()` menulis ulasan ke `localStorage` terlebih dahulu lalu menelan error API di `catch` (baris 408) dan mengembalikan `{ review: saved, synced: false }`.
  - Pemanggilnya (`V2OrderReviewModal.vue:105-113`) **tidak memeriksa `result.synced`**: langsung menandai `existingReview`, meng-emit `'submitted'`, dan menutup modal.
  - `syncOperationalSettingsToApi()` (`v2OperationalStorage.ts:922-934`) juga menulis ke `localStorage` sebelum `PUT /admin/operations/settings` tanpa mekanisme rollback internal saat gagal (sehingga setiap pemanggil selain yang melakukan rollback manual akan meninggalkan `localStorage` dalam kondisi *dirty*).
- **Skenario Dampak Nyata:** Pelanggan mengira ulasannya berhasil tersimpan di server padahal gagal (misal 401/409/500/offline), dan ulasan terkunci lokal tanpa bisa dikirim ulang.
- **Arah Perbaikan:** Lakukan panggilan API terlebih dahulu (server-first) baru simpan ke cache lokal saat sukses, atau tampilkan pesan error/status gagal sinkronisasi secara jujur di `V2OrderReviewModal.vue` bila `synced === false`.

---

#### `H-05` — Halaman Notifikasi (`/notifikasi`) adalah Dead Shell Permanen & Edit Profil Staf (`/admin/account`) Hanya Tersimpan di `localStorage`
- **Lokasi Bukti:**
  - `frontend/src/stores/notifications.ts:75, 122`
  - `frontend/src/components/v2/V2Header.vue:91`
  - `frontend/src/views/NotificationsV2View.vue:1-313`
  - `frontend/src/views/AdminAccountV2View.vue:172-188`
- **Bukti Kode / Perilaku:**
  - `addNotification()` di `stores/notifications.ts:75` **tidak pernah dipanggil di satu pun file** di seluruh proyek; tidak ada backend API notifikasi maupun producer lokal dari checkout/tracking/promo.
  - `handleSaveProfile()` di `AdminAccountV2View.vue:172-188` hanya menyimpan profil staf ke `localStorage` (`STAFF_PROFILE_STORAGE_KEY`) dan `authStore.setUser(...)` tanpa memanggil endpoint backend apa pun.
- **Skenario Dampak Nyata:** Tombol lonceng notifikasi di header mengarahkan pelanggan ke halaman yang selalu kosong selamanya. Perubahan nama/email staf di `/admin/account` tampak berhasil ("Profil pribadi diperbarui"), namun hilang saat login ulang atau pindah perangkat.
- **Arah Perbaikan:** Hubungkan `useNotificationStore` ke event status pesanan/promo nyata (atau sembunyikan ikon lonceng hingga siap); tambahkan endpoint `PATCH /admin/auth/profile` atau jadikan profil staf *read-only* di UI hingga endpoint tersedia.

---

#### `H-06` — `api/client.ts` Rentan `SyntaxError` pada Response JSON Kosong/Terpotong, Tanpa Timeout, dan Tanpa Penanganan Status `413` / `429` / Offline
- **Lokasi Bukti:**
  - `frontend/src/api/client.ts:14-43`
- **Bukti Kode / Perilaku:**
  - Baris 28–29: `const data = isJson ? await res.json() : null;` tidak dibungkus `try/catch` (gagal melempar `SyntaxError` pada HTTP `204` atau body terpotong dari proxy `502`/`504`).
  - `fetch()` dipanggil tanpa timeout (`AbortController` / `AbortSignal.timeout`).
  - Kegagalan jaringan (`TypeError: Failed to fetch`) dan status `413 Payload Too Large` / `429 Too Many Requests` tidak dipetakan ke pesan berbahasa Indonesia yang jelas.
- **Skenario Dampak Nyata:** Saat jaringan menggantung, tombol submit & flag `isFetchingOrder` terkunci tanpa batas waktu; upload gambar base64 yang melebihi limit proxy atau koneksi putus memunculkan pesan teknis mentah browser (`Failed to fetch` / `Request failed with status 413`).
- **Arah Perbaikan:** Bungkus `res.json()` dengan `try/catch`, tambahkan timeout default (misal 15–30 detik) yang mendukung external `options.signal`, dan petakan network error, `413`, `429`, serta `5xx` ke `ApiError` yang ramah pengguna.

---

### MEDIUM

#### `M-01` — 20+ Endpoint Backend Yatiman (*Dead Endpoints*) Tidak Pernah Dipanggil Frontend
- **Lokasi Bukti:**
  - `src/modules/operations/operations.module.ts:580, 585, 609, 614, 619, 624, 629, 634, 639, 644` (`GET /operations/status`, `GET /operations/delivery-slots`, `POST /admin/operations/toggle-emergency`, `GET/POST /admin/operations/hours`, `GET/POST/DELETE /admin/operations/exceptions`, `GET/PATCH /admin/operations/pickup-rules`)
  - `src/modules/payments/payments.module.ts:262, 285, 290` (`GET /payments/channels`, `GET/PUT /admin/payments/settings`)
  - `src/modules/pricing/pricing.module.ts:28, 36, 47, 52, 60, 65` (`POST /pricing/delivery-quote`, `GET /pricing/cafe-location`, `GET/POST /admin/pricing/rules`, `GET/POST /admin/pricing/zones`)
  - `src/modules/promotions/promotions.controller.ts:36, 52` (`POST /promotions/validate`, `POST /promotions/auto-applicable`)
  - `src/modules/orders/orders.module.ts:86` (`GET /orders/:orderNumber/review`)
  - `src/modules/preorder/preorder.controller.ts:29-65` (5 endpoint preorder)
- **Skenario Dampak Nyata:** Permukaan serangan (*attack surface*) dan beban pemeliharaan membengkak, serta memicu ketidaksinkronan dua sumber kebenaran (contoh nyata: `C-03` antara `admin/payments/settings` dan `admin/operations/settings`, serta kalkulasi ongkir lokal vs `POST /pricing/delivery-quote` — *cross-ref Audit-2*).
- **Arah Perbaikan:** Lakukan rasionalisasi kontrak API: hubungkan endpoint yang memang dibutuhkan (seperti `delivery-quote` dan `preorder/active-batch`) dan depresiasi/hapus endpoint duplikat yang sudah digantikan.

---

#### `M-02` — Sisa Rute Legacy `/v2/...` di 10+ View & Bug `InvoiceV2View.handleHeaderBack()` Salah Mencocokkan Prefix `/v2/`
- **Lokasi Bukti:**
  - `frontend/src/views/InvoiceV2View.vue:275-289` (`backPath.includes('/v2/checkout') || backPath.includes('/v2/pembayaran')`, `backPath.includes('/v2/pesanan')`)
  - `frontend/src/components/v2/V2Header.vue:91` (`router.push('/v2/notifikasi')`)
  - `frontend/src/views/AccountV2View.vue:334, 351`, `CheckoutV2View.vue:131, 164, 300, 1062`, `CourierV2View.vue:711, 739, 758`, `OrdersV2View.vue:744, 780, 1103`, `TrackingV2View.vue:106, 109, 371, 488, 493`, `AdminAccountV2View.vue:801`, `AdminOrderDetailV2View.vue:174, 189, 518`
- **Skenario Dampak Nyata:** Karena rute kanonis di `router/index.ts` sudah tidak memakai prefix `/v2`, pengecekan `isFromCheckoutOrPayment` di `InvoiceV2View.vue:277-278` **selalu `false`**, sehingga tombol Back di halaman Invoice malah mengembalikan pelanggan ke halaman Pembayaran. Navigasi `/v2/*` di 10+ view lain juga memicu redirect catch-all yang mengotori history browser.
- **Arah Perbaikan:** Ganti seluruh target navigasi internal ke rute kanonis (`/menu`, `/checkout`, `/pesanan`, `/tracking`, `/notifikasi`, `/admin/...`, `/login`) dan perbaiki pencocokan `backPath` di `InvoiceV2View.vue`.

---

#### `M-03` — `OrdersV2View.vue` Melakukan Burst Hingga 25 Request Paralel pada Mount & Setiap `window.focus` Tanpa Feedback Error
- **Lokasi Bukti:**
  - `frontend/src/views/OrdersV2View.vue:327-373, 420`
- **Bukti Kode / Perilaku:** `refreshOrdersFromServer()` menembak hingga 25 `GET /orders/:orderNumber?token=...` sekaligus melalui `Promise.allSettled(syncTargets.map(...))` saat halaman dibuka maupun setiap kali jendela mendapat fokus (`window.addEventListener('focus', ...)`), dan melewati seluruh hasil `rejected` tanpa memberi feedback error ke pengguna.
- **Skenario Dampak Nyata:** Pelanggan dengan banyak riwayat pesanan dapat memicu rate-limit (`429`) atau beban lonjakan DB hanya dengan berpindah tab; bila server sedang down, pengguna tetap melihat status pesanan lama tanpa indikator gagal sinkronisasi.
- **Arah Perbaikan:** Batasi sinkronisasi otomatis hanya untuk pesanan non-terminal (aktif) dengan throttle/concurrency limit (misal max 3–5 paralel) atau sediakan endpoint batch lookup, serta tampilkan banner ringan bila sinkronisasi gagal.

---

#### `M-04` — Manipulasi Langsung `window.history.pushState` & `history.back()` pada Drawer Berbenturan dengan Vue Router
- **Lokasi Bukti:**
  - `frontend/src/components/v2/V2MenuFilterDrawer.vue:54-70`
  - `frontend/src/components/v2/V2OutletDrawer.vue:89-103`
- **Bukti Kode / Perilaku:** Keduanya memanggil `history.pushState({ v2FilterDrawer: true }, '')` / `window.history.pushState({ modalOpen: true }, '')` (menimpa state internal `vue-router`), lalu memanggil `history.back()` secara asinkron saat drawer ditutup lewat UI.
- **Skenario Dampak Nyata:** Menimpa metadata `window.history.state` milik Vue Router (`back`, `position`, `current`) dan berisiko membatalkan navigasi baru jika pengguna langsung menekan tombol pindah halaman sesaat setelah menutup drawer.
- **Arah Perbaikan:** Pertahankan `...window.history.state` jika tetap memakai History API, atau gunakan state reaktif / query parameter Vue Router tanpa memanggil `history.back()` secara asinkron saat penutupan UI.

---

#### `M-05` — Race Condition, Non-OK Silent Handling, dan Uncleaned Timer pada `V2AddressMapSheet.vue`
- **Lokasi Bukti:**
  - `frontend/src/components/v2/V2AddressMapSheet.vue:86-115, 139-151, 195-197`
- **Bukti Kode / Perilaku:**
  - `searchAddressCoordinates()` dan `resolveAddress()` memanggil API Nominatim OpenStreetMap tanpa `AbortController`.
  - Baris 99–109 tidak memiliki branch `else` ketika `!res.ok` (misal Nominatim `429 Too Many Requests` / `503`).
  - Baris 195: `setTimeout(() => { mapInstance?.invalidateSize(); }, 260);` tidak disimpan dan tidak dibersihkan di `destroyMap()`/`onBeforeUnmount()`.
- **Skenario Dampak Nyata:** Saat pengguna mengetik cepat atau menggeser pin peta, respons Nominatim yang lebih lambat dapat menimpa hasil alamat terbaru; saat terkena limit Nominatim, pencarian diam tanpa pesan kesalahan.
- **Arah Perbaikan:** Gunakan `AbortController` untuk membatalkan request pencarian/reverse-geocode sebelumnya, tangani `!res.ok` dengan pesan error yang jelas, dan bersihkan timer `invalidateSize` di `destroyMap()`.

---

#### `M-06` — Regresi God-View Masif: 20 View & 5 Komponen Melebihi 500 Baris (12 View > 1.000 Baris)
- **Lokasi Bukti:** Hasil `wc -l` pada `frontend/src/views/` & `frontend/src/components/v2/`:
  - > 1.200 baris: `AdminPromosV2View.vue` (1.509), `AdminOrdersV2View.vue` (1.480), `CourierV2View.vue` (1.462), `OrdersV2View.vue` (1.319), `TrackingV2View.vue` (1.299), `AdminOrderDetailV2View.vue` (1.211)
  - 1.000–1.200 baris: `CheckoutV2View.vue` (1.191), `MenuV2View.vue` (1.133), `ProductDetailV2View.vue` (1.122), `AdminMenuV2View.vue` (1.098), `HomeV2View.vue` (1.048), `InvoiceV2View.vue` (1.047), `AdminAccountV2View.vue` (1.017)
  - 500–999 baris: `PromoDetailV2View.vue` (955), `PromoV2View.vue` (930), `AdminProductFormV2View.vue` (907), `PaymentV2View.vue` (902), `PreorderV2View.vue` (851), `AccountV2View.vue` (838), `AdminBannerManagerSection.vue` (837), `ProductAddonGroupSheet.vue` (735), `AdminV2View.vue` (605), `V2VoucherDetailSheet.vue` (603), `AccountDeliveryOperationsSheet.vue` (559), `V2AddressMapSheet.vue` (502).
- **Skenario Dampak Nyata:** Tingginya kompleksitas tiap file membuat bug migrasi (seperti `C-01`, `M-02`, dan sisa demo data `L-04`) mudah terlewat serta memperbesar ukuran bundle per halaman.
- **Arah Perbaikan:** Jadwalkan fase `role-simplifier` setelah perbaikan kritis selesai untuk memecah God-View >800 baris menjadi sub-komponen & composables terisolasi.

---

#### `M-07` — `AccountV2View.vue` Tidak Memuat Pengaturan Operasional dari Server & `CourierV2View.vue` Mengirim Header `Authorization: Bearer ` Kosong
- **Lokasi Bukti:**
  - `frontend/src/views/AccountV2View.vue:50-62`
  - `frontend/src/views/CourierV2View.vue:518-521`
- **Bukti Kode / Perilaku:**
  - `AccountV2View.vue` hanya membaca `loadBusinessProfile()` dan `loadStoreOperations()` dari `localStorage`, tidak pernah memanggil `fetchOperationalSettingsFromApi()`.
  - `CourierV2View.vue:520` selalu mengirim `headers: { Authorization: 'Bearer ' }` (kosong) pada `PATCH /admin/orders/:id/status` (masih lolos sementara hanya karena `AdminAuthGuard` memprioritaskan cookie).
- **Skenario Dampak Nyata:** Pelanggan yang langsung membuka `/akun` mendapat nomor WA kasir dan jam operasional default lokal (bukan dari database); request kurir mengirim header autentikasi cacat yang akan pecah jika urutan pengecekan guard berubah.
- **Arah Perbaikan:** Panggil `fetchOperationalSettingsFromApi()` di `AccountV2View.vue` saat `onMounted`, dan hapus header `Authorization` kosong di `CourierV2View.vue:520`.

---

### LOW

#### `L-01` — Pelanggaran Aksesibilitas Keyboard pada Kartu Interaktif Non-Semantik (`<article @click>`)
- **Lokasi Bukti:**
  - `frontend/src/views/AdminOrdersV2View.vue:1043, 1330`
  - `frontend/src/views/NotificationsV2View.vue:175, 263`
- **Bukti Kode / Perilaku:** Elemen `<article @click="...">` dijadikan target klik utama tanpa `role="button"`, `tabindex="0"`, dan handler `@keydown.enter` / `@keydown.space` (melanggar WCAG 2.1 SC 2.1.1 & Vercel Web Interface Guidelines).
- **Arah Perbaikan:** Tambahkan `role="button"`, `tabindex="0"`, dan `@keydown.enter.self` / `@keydown.space.prevent.self` (atau gunakan elemen `<button>` / `<RouterLink>` semantik di dalam kartu).

---

#### `L-02` — Penghapusan Indikator Fokus (`outline-none`) Tanpa Pengganti `focus-visible` pada Range Slider
- **Lokasi Bukti:**
  - `frontend/src/components/v2/V2MenuFilterDrawer.vue:357`
  - `frontend/src/components/v2/admin/account/AccountDeliveryCoverageSheet.vue:108`
  - `frontend/src/components/v2/admin/account/AccountDeliveryOperationsSheet.vue:346`
- **Bukti Kode / Perilaku:** Tiga `<input type="range">` menggunakan `outline-none` tanpa kelas pengganti `focus-visible:ring-*` (melanggar WCAG 2.1 SC 2.4.7 & Vercel Web Interface Guidelines).
- **Arah Perbaikan:** Ganti `outline-none` dengan `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B2B] focus-visible:ring-offset-2`.

---

#### `L-03` — 84 Kemunculan `transition-all` di Seluruh Komponen & View V2
- **Lokasi Bukti:** Hasil scan template Vue menemukan 84 kemunculan `transition-all`, antara lain `V2AddressMapSheet.vue:347, 357, 378, 383, 426, 487, 494`, `V2BottomNav.vue:37, 47`, `V2FulfillmentSwitcher.vue:19, 28`, `V2MenuFilterDrawer.vue:235, 253, 263, 274`.
- **Bukti Kode / Perilaku:** Penggunaan `transition-all` memicu kalkulasi ulang layout/paint pada properti CSS yang tidak perlu (melanggar Vercel Web Interface Guidelines & `.agents/references/anti-ai-slop-ui.md`).
- **Arah Perbaikan:** Spesifikasikan properti transisi secara eksplisit (`transition-colors`, `transition-transform`, `transition-opacity`).

---

#### `L-04` — Sisa Kode & Data Demo (`USE_*_DEMO = false`, `DEMO_INVOICE`, `DEMO_ADMIN_ORDERS`, `DEMO_COURIER_ORDERS`) Masih Terbundel di Produksi
- **Lokasi Bukti:**
  - `frontend/src/views/InvoiceV2View.vue:65-120, 304, 331-352`
  - `frontend/src/views/AdminOrderDetailV2View.vue:160-171, 204-228, 278-293, 319-342`
  - `frontend/src/views/CourierV2View.vue:386-391, 524-538`
- **Arah Perbaikan:** Bersihkan seluruh blok demo mati tersebut pada fase refactor/simplifikasi agar bundle lebih ramping dan alur produksi transparan.

---

## Catatan Silang (Cross-Reference Audit-1 s/d Audit-5)
- **Audit-1 (Auth & Sesi):** `StaffLoginV2View.vue:126` (`loginDevDemo`) & cookie vs bearer token telah dibahas di Audit-1; pada Audit-6 terbukti bahwa residu `authStore.token = ''` secara langsung mematikan `AdminOrderDetailV2View.vue` (`C-01`).
- **Audit-2 (Checkout & Pricing):** `POST /pricing/delivery-quote` masuk daftar *dead endpoints* (`M-01`) karena FE menghitung ongkir secara lokal.
- **Audit-3 (Payment & State Machine):** Ketidaksinkronan `payment_settings` (`C-03`) berdampak langsung pada halaman `PaymentV2View.vue` yang juga menelan error `/payments/instructions`.
- **Audit-4 (Catalog & Preorder):** Keterputusan modul Pre-Order (`H-01`) melengkapi temuan integritas Pre-Order pada Audit-4.
- **Audit-5 (Ops, Reviews & Privasi):** Selain `C-03` dan `H-04`, `InvoiceV2View.vue:158-161` juga mengirimkan `trackingUrl` berisi `accessToken` pelanggan ke layanan QR pihak ketiga eksternal (`https://api.qrserver.com/v1/create-qr-code/`).

---

## Checklist Bukti Pemeriksaan
- [x] Inventarisasi seluruh file `frontend/src/` (83 file) dan `src/modules/` (34 file).
- [x] Ekstraksi seluruh route & HTTP method NestJS (`@Controller`, `@Get`, `@Post`, `@Patch`, `@Put`, `@Delete`) vs seluruh pemanggilan `request()` dan `fetch()` di frontend.
- [x] Audit `frontend/src/api/client.ts`, `frontend/src/router/index.ts`, `frontend/src/stores/auth.ts`, `notifications.ts`, `location.ts`.
- [x] Audit seluruh 8 `setInterval`, `setTimeout`, `addEventListener`, `onUnmounted`, `catch` blocks, dan `router.push`/`replace` di `frontend/src/`.
- [x] Audit ukuran baris (`wc -l`) seluruh view & komponen V2, deteksi file yatim, serta scan template Vue untuk aksesibilitas keyboard, `outline-none`, dan `transition-all`.
- [x] Verifikasi **ZERO CODE CHANGE**: 0 file kode aplikasi (`src/`, `frontend/`, `drizzle/`, `package.json`) diubah.
