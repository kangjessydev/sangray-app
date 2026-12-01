# Laporan Audit Adversarial Tahap A3 — Admin & Staff (Mode Audit Saja)

- **Tanggal:** 2026-11-21
- **Peran:** `role-inspektur` (**MODE AUDIT SAJA** — 0 baris kode diubah)
- **Cakupan (6 Berkas Target):**
  1. `frontend/src/views/AdminV2View.vue` (449 baris)
  2. `frontend/src/views/AdminMenuV2View.vue` (924 baris)
  3. `frontend/src/views/AdminProductFormV2View.vue` (3.086 baris)
  4. `frontend/src/views/AdminPromosV2View.vue` (1.230 baris)
  5. `frontend/src/views/AdminAccountV2View.vue` (1.966 baris)
  6. `frontend/src/views/StaffLoginV2View.vue` (243 baris)
  - **Total:** `7.898` baris (`wc -l`)
- **Berkas Pendukung yang Diperiksa (Read-Only):** `frontend/src/router/index.ts`, `frontend/src/stores/auth.ts`, `frontend/src/utils/v2CatalogStorage.ts`, `frontend/src/utils/v2OperationalStorage.ts`, `frontend/src/utils/v2PromoStorage.ts`, `frontend/src/components/AdminBannersModal.vue`.
- **Acuan Baku:** `docs/glossary.md`, `docs/conventions.md`, `docs/contract/v2-catalog-syntax-contract.md`, `docs/contract/v2-promo-syntax-contract.md`.
- **Standar Eksternal yang Dirujuk (Open Attribution):** Vercel Web Interface Guidelines (A11y, focus-visible, tabular-nums, motion), OWASP API/Session Security (HttpOnly Cookie & RBAC).

---

## 1. Ringkasan Kesehatan Kode

- **Status Kelayakan Produksi:** **Perlu Perbaikan Kritis (Belum Siap Rilis Backend/Produksi)**
- **Ringkasan Temuan:**
  - **Kritis (Blocker):** 6 temuan (Split-brain API vs `localStorage` di `AdminV2View` yang berisiko *auto-logout* saat mode demo; tidak ada route guard/RBAC di `router/index.ts` + *privilege escalation* tab preview peran di `AdminAccountV2View`; `QuotaExceededError` tak tertangani di `v2CatalogStorage` & *silent swallow* di `v2OperationalStorage`/`v2PromoStorage`; bug duplikasi `slug` saat edit produk; grup addon wajib bisa disimpan dengan 0 opsi).
  - **Tinggi / Menengah:** 11 temuan (tidak ada validasi `openTime < closeTime` dan jam aktif/peak hour `startTime < endTime`; varian negatif bisa membuat harga jual `< 0`; pembayaran/pengiriman bisa dimatikan semua atau disimpan kosong; `Notification.permission` tidak reaktif; simulator promo hardcode ongkir `10000` & memaksa diskon `1%` saat input kosong; tidak ada peringatan *unsaved changes* & tidak watch `route.params.id`).
  - **Istilah Non-Standar (`docs/glossary.md`):** 9 lokasi (`Orderan`, `Diproses`, `BARISTA PICK`, `Bar/Dapur`, `GoSend / Instant`, `Pickup`).
  - **God-Views (`/role-simplifier`):** 4 dari 6 berkas melampaui batas `<= 700` baris (`docs/conventions.md:51`), tertinggi `AdminProductFormV2View.vue` (**3.086 baris**) dan `AdminAccountV2View.vue` (**1.966 baris**).
- **Verifikasi Bersih (Negatif Bug):**
  - **Memory Leak Timer/Listener:** **BERSIH** — 0 pemakaian `setInterval`, `setTimeout`, atau `addEventListener` di ke-6 file.
  - **Semantik `<div @click>` / `<span @click>`:** **BERSIH** — 0 pelanggaran di ke-6 file.
  - **Potensi `BigInt` / `Invalid Date`:** **BERSIH** di layer UI (hanya 1 `new Date().toISOString()` di `AdminPromosV2View.vue:368`; catatan kesiapan `Number()` pada uang BIGINT tercantum di bawah).

---

## 2. Matriks Sinkronisasi Alur Data (UI ➔ Storage / API)

| Layar / Elemen UI | Sumber Data Saat Ini | Status Alur Data | Catatan Kritis |
| :--- | :--- | :--- | :--- |
| `AdminV2View.vue` (KPI Order & Toggle Toko) | `request('/operations/status')`, `request('/admin/orders')`, `POST /admin/operations/toggle-emergency` (`AdminV2View.vue:94-101, 128`) | **PUTUS / SPLIT-BRAIN** | Tidak membaca `localStorage` V2 (`v2OrderHistory` / `v2OperationalStorage`). Memakai token demo `Bearer frontend-demo-...` yang memicu `401` ➔ `authStore.logout()` (`AdminV2View.vue:106-109`). |
| `AdminV2View.vue` (Modal Pembayaran & Banner) | `AdminPaymentSettingsModal` & `AdminBannersModal` (`AdminV2View.vue:27-28, 446-447`) | **PUTUS (Sisa V1)** | `AdminBannersModal.vue:179,228,238` menembak API V1 `/admin/banners`, terputus dari `AdminAccountV2View.vue` (`v2OperationalStorage`). |
| `AdminMenuV2View.vue` (Katalog, Reorder, Kategori) | `v2CatalogStorage.ts` (`localStorage`) | **SINKRON LOKAL (Risiko Quota)** | `saveV2Products`/`saveV2Categories` (`v2CatalogStorage.ts:704,862`) tanpa `try/catch` ➔ crash jika `QuotaExceededError`. |
| `AdminProductFormV2View.vue` (CRUD Produk + WebP) | `v2CatalogStorage.ts` (`localStorage`) | **PARSIAL (Bug Slug & Quota)** | Cermin skema V2 sudah lengkap, tetapi edit produk tidak cek duplikasi `slug`, tidak tangani `QuotaExceededError`, dan tidak cek harga varian negatif. |
| `AdminPromosV2View.vue` (CRUD Promo & Simulator) | `v2PromoStorage.ts` (`localStorage`) | **SINKRON LOKAL (Risiko Silent Fail)** | `v2PromoStorage.ts:314-315` menelan `QuotaExceededError` diam-diam; simulator memakai `SAMPLE_DELIVERY_FEE = 10000` hardcode (`AdminPromosV2View.vue:80`). |
| `AdminAccountV2View.vue` (Toko, Jadwal, Ongkir, QRIS) | `v2OperationalStorage.ts` + `sangray_v2_staff_profile` (`localStorage`) | **SINKRON LOKAL (Risiko Silent Fail)** | `v2OperationalStorage.ts:144-145` menelan `QuotaExceededError` diam-diam saat simpan QRIS WebP; toast tetap tampil "disimpan" (false positive). |
| `StaffLoginV2View.vue` + `stores/auth.ts` | `localStorage` (`sangray_admin_token`, `sangray_admin_profile`, `sangray_v2_staff_profile`) | **FRONTEND-ONLY DEMO (Belum Siap Prod)** | Tidak ada route guard di `router/index.ts`; token disimpan di `localStorage` (rentan XSS, belum `HttpOnly Cookie`). |

---

## 3. Temuan Detail — Bug Logika, Validasi, Sinkronisasi, & Keamanan

### A. Kritis (Wajib Diperbaiki Sebelum Integrasi Backend / Rilis)

1. **`AdminV2View.vue:89-147` — Split-Brain API V1 vs Frontend-Only Storage & Auto-Logout Demo**
   - **Bukti:** `fetchDashboard()` (`AdminV2View.vue:94-101`) menembak `/operations/status` dan `/admin/orders` memakai `Bearer ${authStore.token}`. `confirmToggleStore()` (`AdminV2View.vue:128`) menembak `POST /admin/operations/toggle-emergency`.
   - **Dampak:** Saat staf login via demo (`StaffLoginV2View.vue:53`, token `frontend-demo-admin-...`), metrik dashboard selalu `0` jika backend mati, atau justru langsung memicu `authStore.logout()` (`AdminV2View.vue:106-109`) jika backend merespons `401`. Selain itu, status buka/tutup toko di `AdminV2View` tidak sinkron dengan `AdminAccountV2View` (`v2OperationalStorage.ts`).
   - **Catatan Uang (`AdminV2View.vue:77`):** `completedRevenue += Number(order.totalAmount ?? order.grandTotal ?? 0)` berpotensi `NaN` bila nilai bukan numerik valid, dan melanggar aturan anti-`Number()` atas BIGINT (`docs/conventions.md:30`) saat nanti terhubung ke API NestJS.

2. **`router/index.ts:133-182` & `AdminAccountV2View.vue:86-88, 509-538` — Nol Proteksi Route Guard & Privilege Escalation UI**
   - **Bukti:** `router/index.ts` tidak memiliki `router.beforeEach(...)` sama sekali. Seluruh rute `/v2/admin/*` dan `/v2/kurir` bisa diakses langsung oleh guest tanpa login maupun oleh kurir.
   - **Bukti 2:** Di `AdminAccountV2View.vue:514-538`, tombol tab *Pratinjau Peran* (`@click="activeRole = 'ADMIN'"`) memungkinkan akun `COURIER` berpindah ke tampilan `ADMIN` dan mengubah status toko, jadwal, tarif ongkir, profil outlet, serta metode pembayaran/QRIS.
   - **Kesiapan `HttpOnly Cookie` (`StaffLoginV2View.vue:52-63` & `stores/auth.ts:22-50`):**
     - `stores/auth.ts:22,29` menyimpan token di `localStorage` (`sangray_admin_token`). Menuju `HttpOnly Cookie`, hapus penyimpanan token di `localStorage`, gunakan `credentials: 'include'` pada HTTP client, dan hidrasi sesi via `GET /auth/me` (bukan `computed(() => !!token.value)`).
     - `StaffLoginV2View.vue:83` menentukan role hanya dari `normalizedEmail.includes('kurir')` dan menerima password bebas; tombol demo (`handleDemoAdmin`, `handleDemoCourier` di baris `110-132, 206-229`) wajib di-gate `import.meta.env.DEV` atau dihapus saat produksi.
     - Mismatch enum role: `StaffLoginV2View.vue:46` memakai `'ADMIN' | 'COURIER'`, sedangkan `docs/glossary.md:7` mendefinisikan `admin_users` = `owner | manager | staff` (terpisah dari `couriers`).

3. **`AdminProductFormV2View.vue:1047` + `v2CatalogStorage.ts:704, 862` — Uncaught `QuotaExceededError` saat Simpan Produk/Foto WebP**
   - **Bukti:** `AdminProductFormV2View.vue:589` menyimpan data URL WebP langsung ke `imagePath` lalu menyimpannya lewat `upsertV2Product()` ➔ `saveV2Products()` (`v2CatalogStorage.ts:862`) tanpa `try/catch`. Hal sama terjadi di `AdminMenuV2View.vue:89, 193, 223`.
   - **Dampak:** Ketika akumulasi foto produk mendekati batas ~5 MB `localStorage`, aplikasi melempar uncaught `DOMException: QuotaExceededError`, gagal navigasi, dan tidak menampilkan pesan error apa pun ke admin.

4. **`AdminAccountV2View.vue:420-424` + `v2OperationalStorage.ts:144-145` & `v2PromoStorage.ts:314-315` — Silent Swallow `QuotaExceededError` (False Positive Toast)**
   - **Bukti:** `v2OperationalStorage.ts:144-145` dan `v2PromoStorage.ts:314-315` menangkap error `localStorage.setItem` dalam blok `catch {}` kosong dan tetap mengembalikan objek input.
   - **Dampak:** Saat unggah gambar QRIS WebP (`AdminAccountV2View.vue:399-424`) lalu `localStorage` penuh, admin tetap melihat toast hijau *"Pengaturan metode pembayaran disimpan"*, padahal data hilang begitu halaman di-refresh.

5. **`AdminProductFormV2View.vue:1047-1051` + `v2CatalogStorage.ts:881-896` — Bug Duplikasi `slug` Saat Edit Produk**
   - **Bukti:** `AdminProductFormV2View.vue:handleSubmit()` tidak memeriksa apakah `slug` sudah dipakai produk lain. Di `v2CatalogStorage.ts:881-895`, cabang update (`if (input.id)`) langsung menimpa `slug: baseSlug` tanpa deduplikasi (deduplikasi di baris `899-901` hanya jalan saat *create*).
   - **Dampak:** Admin bisa mengubah slug Produk B menjadi sama dengan Produk A, merusak resolusi rute `/v2/menu/:slug`.

6. **`AdminProductFormV2View.vue:857-923` — Grup Addon Wajib Bisa Disimpan dengan 0 Opsi**
   - **Bukti:** `removeDraftOption()` (`AdminProductFormV2View.vue:849-855`) mengizinkan penghapusan opsi hingga `groupDraft.value.options.length === 0`. `saveGroupDraft()` (`857-923`) tidak memvalidasi `options.length >= minSelections` (atau minimal 1 opsi).
   - **Dampak:** Jika grup berstatus **Wajib** (`minSelections >= 1`) disimpan dengan 0 opsi, pelanggan di `ProductDetailV2View` akan terkunci permanen dan tidak bisa memasukkan produk ke keranjang.

---

### B. Tinggi & Menengah (Validasi, Edge Case, & State)

7. **`AdminAccountV2View.vue:294-301, 1096-1115` — Tidak Ada Validasi Jam Buka vs Jam Tutup Mingguan**
   - `submitScheduleSheet()` langsung menyimpan `draftWeeklySchedule` tanpa memvalidasi `!item.openTime || !item.closeTime || item.openTime >= item.closeTime`.

8. **`AdminAccountV2View.vue:1573-1590, 1677-1694, 1767-1784` — Tidak Ada Validasi Jam Aktif Kurir, GoSend, & Peak Hour (`startTime >= endTime`)**
   - Seluruh pasangan `<input type="time">` langsung memanggil `updateDeliveryOps(...)` pada `@change` tanpa cek `startTime < endTime` atau input kosong. Tarif jam sibuk (`gosendPeakFee`) juga tidak diperingatkan jika `<= gosendFee` atau `0`.

9. **`AdminAccountV2View.vue:420-424` & `313-323` — Pembayaran & Pengiriman Bisa Dinonaktifkan Semua atau Disimpan Kosong**
   - `submitPaymentSheet()` tidak memvalidasi: (a) minimal 1 metode pembayaran aktif, (b) bila `bankTransferEnabled === true` maka `bankName`/`bankAccountNumber`/`bankAccountHolder` wajib diisi, (c) bila `qrisEnabled === true` maka `qrisImageUrl` wajib ada.
   - `toggleDeliveryFlag()` mengizinkan admin mematikan ketiga metode (`Kurir Kafe`, `GoSend`, `Pickup`) sekaligus.
   - `toggleStoreOpen()` (`AdminAccountV2View.vue:245-257`) langsung menyimpan `isOpen: false` sebelum bottom sheet alasan tutup disubmit; jika sheet ditutup paksa, toko sudah telanjur tutup tanpa catatan baru.

10. **`AdminAccountV2View.vue:202-207` — Bug Reaktivitas `notificationPermissionState`**
    - `computed(() => Notification.permission)` membaca properti global browser yang non-reaktif. Setelah `Notification.requestPermission()` selesai di baris `432`, teks status izin browser di UI (`AdminAccountV2View.vue:850`) tetap *stale* sampai reload halaman.

11. **`AdminProductFormV2View.vue:668-699, 943-980` — Validasi Harga Varian Negatif & `maxSelections`**
    - `variantPriceInput` mengizinkan nilai negatif (`allowNegative = true`), namun `handleSubmit()` tidak memvalidasi bahwa `numericPrice + v.priceAdjustment >= 0` (produk bisa berakhir berharga negatif di katalog/keranjang).
    - `groupDraft.maxSelections` tidak dibatasi `<= groupDraft.options.length`.

12. **`AdminProductFormV2View.vue:437-511, 1101` — Tidak Ada Guard *Unsaved Changes* & Tidak Watch `productId`**
    - Menekan tombol Back (`AdminProductFormV2View.vue:1101`) langsung membuang semua perubahan form panjang tanpa konfirmasi.
    - Inisialisasi data hanya ada di `onMounted` (`437`), bukan `watch(productId, ...)` — jika rute berpindah antar produk dengan reuse komponen, state form akan *stale*.

13. **`AdminPromosV2View.vue:80, 344, 417-444` — Celah Validasi & Simulator Promo**
    - Line `80`: `SAMPLE_DELIVERY_FEE = 10000` di-hardcode, tidak membaca `cafeCourierFee` dari `v2OperationalStorage`.
    - Line `344`: saat input persentase dikosongkan (`''`), `Math.max(1, 0)` memaksa simulator menghitung diskon `1%`.
    - Line `417`: `cleanCode` tidak divalidasi format alfanumerik (`/^[A-Z0-9_-]{2,32}$/`).
    - Line `429-444`: tidak ada konfirmasi/peringatan saat admin menyimpan promo berstatus `'nombok'`, dan tidak ada guard jika diskon `fixed` melebihi `minSubtotal`.
    - Line `123`: `window.history.length > 1` ➔ `router.back()` berisiko mengeluarkan pengguna dari aplikasi bila membuka URL langsung dari tab/bookmark baru.

14. **`AdminMenuV2View.vue:180-228` — Validasi Duplikasi Kategori Hanya Cek Nama, Bukan Slug**
    - `"Kopi-Susu"` dan `"Kopi Susu"` lolos validasi nama (`c.name.toLowerCase()`), tetapi menghasilkan `slug` identik.

---

## 4. Temuan Inkonsistensi Istilah (`docs/glossary.md`)

| File:Baris | Istilah Ditemukan | Istilah Baku (`docs/glossary.md`) | Tingkat |
| :--- | :--- | :--- | :--- |
| `AdminV2View.vue:222` | `Ringkasan Orderan` | `Ringkasan Pesanan` (dilarang `Orderan`) | Wajib |
| `AdminV2View.vue:224, 243` | `Total ... order`, `Order Selesai` | `pesanan`, `Pesanan Selesai` | Sedang |
| `AdminV2View.vue:229` | `Perlu Diproses` | `Perlu Disiapkan` / `Pesanan Aktif` (dilarang `Diproses`) | Wajib |
| `AdminV2View.vue:273` | `Kelola Orderan` | `Kelola Pesanan` (dilarang `Orderan`) | Wajib |
| `AdminProductFormV2View.vue:107, 1352` | `BARISTA PICK` *(konflik dengan `v2-catalog-syntax-contract.md:8`)* | Dilarang `Barista` (`glossary.md:30,38`); ganti mis. `PILIHAN KAMI` / `FAVORIT SANGRAY` & sinkronkan kontrak | Wajib |
| `StaffLoginV2View.vue:145` | `Bar/Dapur` | `Dapur` (`glossary.md:38` melarang `Bar & Kitchen`) | Sedang |
| `AdminAccountV2View.vue:179, 1626, 1642` | `GoSend`, `GoSend / Instant` | `Estimasi GoSend` (`glossary.md:35` melarang `GoSend Instan`) | Wajib |
| `AdminAccountV2View.vue:180, 1821, 1837` | `Pickup`, `Pickup / Ambil Sendiri` | `Ambil Sendiri` (`glossary.md:37`) | Sedang |
| `AdminPromosV2View.vue:71, 275` | `GoSend` | `Estimasi GoSend` (`glossary.md:35`) | Sedang |

---

## 5. Audit Anti-AI-Slop UI, Modal/Animasi, & Kandidat `/role-simplifier`

### A. Ringkasan Ukuran File, Modal, & Pelanggaran Anti-Slop

| File | `wc -l` | Status Batas (`<= 700`) | Modal (`vaul-vue` vs Manual) | Pelanggaran Anti-Slop / A11y (`file:baris`) |
| :--- | :---: | :---: | :--- | :--- |
| `AdminProductFormV2View.vue` | **3.086** | **GOD-VIEW (4.4x)** | 8 `DrawerRoot`/`DrawerRootNested` (`vaul-vue`) | Bersih dari `transition-all`; duplikasi masif 4 picker sheet preset+custom (~500 baris). |
| `AdminAccountV2View.vue` | **1.966** | **GOD-VIEW (2.8x)** | 8 `DrawerRoot` (`vaul-vue`) | `outline-none` tanpa `focus-visible` pada 2 range slider (`AdminAccountV2View.vue:1173, 1713`). |
| `AdminPromosV2View.vue` | **1.230** | **OVER (1.75x)** | 2 `DrawerRoot` (`vaul-vue`) | Switch `role="switch"` tanpa `aria-label` (`AdminPromosV2View.vue:1030-1039`). |
| `AdminMenuV2View.vue` | **924** | **OVER (1.32x)** | 2 `DrawerRoot` (`vaul-vue`) | Beberapa tombol memakai `transition` generik (`283, 290, 301, 310, 538, 675, 685`) dan tanpa `focus-visible` ring (`283-310, 446-500, 675-685`). |
| `AdminV2View.vue` | **449** | OK | 1 `DrawerRoot` + 2 Modal V1 | **4x `transition-all`** (`AdminV2View.vue:268, 280, 292, 304`); tombol header & navigasi tanpa `focus-visible` ring (`173, 193, 268-304, 325-359`). |
| `StaffLoginV2View.vue` | **243** | OK | — | Bersih (`focus-visible`, `transition-colors`, `role="alert"`). |

### B. Pemetaan Pemecahan *God-Views* untuk `/role-simplifier`

1. **`AdminProductFormV2View.vue` (3.086 baris ➔ target orchestrator ~400 baris):**
   - `components/v2/admin/product-form/ProductIdentityCard.vue` (foto WebP uploader, nama, slug lock, kategori, badge, tag, nutrisi, deskripsi)
   - `components/v2/admin/product-form/ProductPricingAvailabilityCard.vue` (harga, diskon/coret, waktu saji, switch stok/aktif/PO)
   - `components/v2/admin/product-form/ProductReviewCard.vue` (rating bintang + 51-tick slider + total ulasan)
   - `components/v2/admin/product-form/ProductVariantEditorSheet.vue` (DrawerRoot editor varian)
   - `components/v2/admin/product-form/ProductAddonGroupSheet.vue` (DrawerRoot editor grup + opsi accordion + nested badge picker)
   - `components/v2/admin/product-form/PresetPickerSheet.vue` (**1 komponen generik** menggantikan 4 copy-paste sheet: PrepTime, Badge, Tag, OptionBadge — hemat ~450 baris!)
2. **`AdminAccountV2View.vue` (1.966 baris ➔ target orchestrator ~350 baris):**
   - `components/v2/admin/account/StaffProfileSheet.vue`
   - `components/v2/admin/account/StoreScheduleSheet.vue` (jam buka 7 hari + validasi `openTime < closeTime`)
   - `components/v2/admin/account/DeliveryMethodsSheet.vue` (accordion Kurir Kafe, Estimasi GoSend + Peak Hour, Ambil Sendiri)
   - `components/v2/admin/account/DeliveryCoverageSheet.vue` (slider 1–20 km + slot chip)
   - `components/v2/admin/account/BusinessProfileSheet.vue`
   - `components/v2/admin/account/PaymentSettingsSheet.vue` (QRIS WebP + Transfer Bank + COD)
3. **`AdminPromosV2View.vue` (1.230 baris ➔ target ~350 baris):**
   - `components/v2/admin/promos/AdminPromoCard.vue`
   - `components/v2/admin/promos/AdminPromoFormSheet.vue`
   - `components/v2/admin/promos/AdminPromoMarginSimulator.vue`
4. **`AdminMenuV2View.vue` (924 baris ➔ target ~350 baris):**
   - `components/v2/admin/menu/AdminMenuCard.vue`
   - `components/v2/admin/menu/AdminMenuReorderList.vue`
   - `components/v2/admin/menu/AdminCategoryManagerSheet.vue`

---

## 6. Rekomendasi Tindak Lanjut (Urutan Prioritas)

1. **Perbaikan Kritis Frontend (`role-frontend`):**
   - Sinkronkan `AdminV2View.vue` agar membaca `v2OrderHistory` & `v2OperationalStorage` di mode frontend-only (atau pisahkan adapter API vs local), hilangkan auto-logout pada demo token, hapus sisa `transition-all` & modal V1.
   - Tambahkan validasi penuh: duplikasi `slug` saat edit produk, grup addon wajib minimal 1 opsi, harga varian `price + priceAdjustment >= 0`, `openTime < closeTime`, `startTime < endTime` (kurir/GoSend/peak), validasi metode bayar/kirim aktif, penanganan `QuotaExceededError` dengan return boolean/throw yang jelas (tanpa silent swallow), dan perbaiki reaktivitas `Notification.permission`.
   - Seragamkan 9 istilah non-standar sesuai `docs/glossary.md` (dan selaraskan contoh `BARISTA PICK` di `v2-catalog-syntax-contract.md`).
2. **Pemecahan God-Views (`role-simplifier`):**
   - Eksekusi pemecahan bertahap (Phase-Gating) dimulai dari `AdminProductFormV2View.vue` (3.086 baris) dan `AdminAccountV2View.vue` (1.966 baris).
3. **Kesiapan Auth & RBAC (`role-backend` + `role-frontend` di Fase Backend):**
   - Pasang `router.beforeEach` dengan pengecekan sesi `/auth/me` (`HttpOnly Cookie`) & RBAC role sesuai `docs/glossary.md`, hapus penyimpanan token `localStorage`, serta hapus/gate tombol demo login dan tab *Pratinjau Peran* di `AdminAccountV2View.vue`.
