# Laporan Audit Tahap A2: Full Adversarial Audit — Customer Transaksi

- **Peran:** `role-inspektur` (**MODE AUDIT SAJA — Read-Only, 0 baris kode diubah**)
- **Tanggal:** 2026-11-21
- **Cakupan Berkas (4 file, total 4.292 baris):**
  1. `frontend/src/views/CheckoutV2View.vue` (**1.872 baris**)
  2. `frontend/src/views/PaymentV2View.vue` (**1.040 baris**)
  3. `frontend/src/views/PromoV2View.vue` (**760 baris**)
  4. `frontend/src/views/PromoDetailV2View.vue` (**620 baris**)
- **Acuan Wajib:** `docs/glossary.md`, `docs/conventions.md`, `docs/contract/v2-order-syntax-contract.md`, `docs/contract/v2-promo-syntax-contract.md`, dan standar eksternal *Vercel Web Interface Guidelines* (via `docs/conventions.md` & `role-inspektur`).

---

## 1. Ringkasan Kesehatan Kode

**Status Kelayakan Produksi: PERLU PERBAIKAN KRITIS (Blocker Transaksi & Dead Features)**

| Berkas | `wc -l` | Batas `conventions.md` | Kritis | Tinggi | Sedang | Rendah | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `CheckoutV2View.vue` | **1.872** | <= 700 | 2 | 2 | 4 | 1 | **Perlu Perbaikan Kritis + Simplifier** |
| `PaymentV2View.vue` | **1.040** | <= 700 | 2 | 2 | 3 | 1 | **Perlu Perbaikan Kritis + Simplifier** |
| `PromoV2View.vue` | **760** | <= 700 | 2 | 1 | 2 | 1 | **Putus Data (Mock/Placebo) + Simplifier** |
| `PromoDetailV2View.vue` | **620** | <= 700 | 1 | 0 | 2 | 1 | **Dead Page (100% Error State)** |

---

## 2. Matriks Sinkronisasi Alur Data (UI ➔ Storage / Kontrak)

| Elemen UI / Fitur | Sumber Data Saat Ini | Sumber Kebenaran (Kontrak / Storage) | Status Alur Data |
| :--- | :--- | :--- | :--- |
| Promo & Diskon di `CheckoutV2View` | `v2PromoStorage.ts` (`evaluateCheckoutPromos`) | `v2-promo-syntax-contract.md` | **Sinkron Parsial** (`Number()` cast atas `bigint`; `straightLineDistanceM` & breakdown diskon tak tersimpan di snapshot) |
| Aturan Pengiriman & Pembayaran di `CheckoutV2View` | `loadDeliveryOperations()` & `loadPaymentSettings()` (sekali saat setup) | `v2OperationalStorage.ts` | **PUTUS REAKTIVITAS** (tidak listen `storage`/`focus`; jam aktif & peak fee statis; radius tidak memblokir) |
| Upsell di `CheckoutV2View` | `UPSELL_CATALOG` (array hardcode) | `v2CatalogStorage.ts` | **PUTUS (Data Mock)** — harga/stok tak sinkron & bypass `canAddItem()` |
| Jadwal Pemenuhan di `CheckoutV2View` | `scheduleSlots` (array hardcode) | `deliveryOps.courierActiveSlots` | **PUTUS (Data Mock)** — slot masa lalu bisa dipilih; jadwal Pickup dibuang saat submit |
| Bukti Bayar & Status di `PaymentV2View` | `sangray_v2_pending_payment_*`, `sangray_v2_payment_proofs`, `sangray_v2_user_orders` | `v2-order-syntax-contract.md` | **CACAT LOGIKA** (`{}` dianggap valid; QRIS bisa double-submit & false-expired; uncaught `QuotaExceededError`) |
| Flash Deal, Voucher & Kombo di `PromoV2View` | Array hardcode (`NGOPIHEMAT` 40%, `SANGRAYRASA`, `comboItems`) | `v2PromoStorage.ts` & `v2CatalogStorage.ts` | **PUTUS TOTAL (Data Mock / Broken)** — `SANGRAYRASA` invalid di checkout, tombol "Pakai" placebo |
| Detail Kampanye di `PromoDetailV2View` | Hardcode `banner = null` + pesan error frontend-only | `v2PromoStorage.ts` & `v2CatalogStorage.ts` | **MATI TOTAL (Dead Page)** |

---

## 3. Temuan Bug Logika, Kalkulasi, & Transaksi

### A. `frontend/src/views/CheckoutV2View.vue` (1.872 baris)

1. **[KRITIS] Radius Pengiriman Kurir Kafe & GoSend Tidak Pernah Memblokir Pilihan maupun Submit**
   - **Bukti:** `CheckoutV2View.vue:224-227`, `CheckoutV2View.vue:985-1004`, `CheckoutV2View.vue:1048-1088`, `CheckoutV2View.vue:655-680`.
   - **Masalah:** `isInCafeCourierRange` hanya dipakai untuk teks peringatan pasif (`> 3 km disarankan GoSend`). Tombol `Kurir Kafe` (`:996`) hanya mengecek `:disabled="!isCafeCourierActive"`, tidak mengecek `!isInCafeCourierRange`. Lebih jauh, `deliveryOps.gosendMaxDistanceKm` (`:1083`) hanya ditampilkan sebagai teks label dan **tidak pernah dibandingkan dengan `distanceM`**. `handleSubmitCheckout()` juga tidak memvalidasi radius maupun apakah layanan pengiriman/pembayaran masih aktif.
   - **Dampak:** Pelanggan di luar radius 3 km tetap bisa memesan Kurir Kafe (Rp 5.000), dan pelanggan di luar radius maksimal GoSend tetap bisa checkout.

2. **[KRITIS] `deliveryOps` & `paymentOps` Tidak Sinkron Antar-Tab + Jam Aktif & Tarif Jam Sibuk (Peak Fee) Tidak Reaktif terhadap Waktu**
   - **Bukti:** `CheckoutV2View.vue:85-88`, `CheckoutV2View.vue:108-130`.
   - **Masalah:** `onMounted` hanya me-refresh `v2Promos` pada event `focus`/`storage`, tidak pernah me-refresh `deliveryOps` dan `paymentOps`. Selain itu, `isCafeCourierInWindow`, `isGoSendInWindow`, dan `activeGoSendPricing` memanggil helper waktu tanpa `now` ref yang reaktif, sehingga nilai `computed` ter-cache sejak mount dan tidak berubah saat melewati jam tutup kurir atau batas jam sibuk GoSend.
   - **Dampak:** Pelanggan dapat checkout menggunakan metode bayar/pengiriman yang baru dimatikan admin atau mendapatkan ongkir non-peak saat sudah masuk jam sibuk.

3. **[TINGGI] Pelanggaran Aturan Uang `BigInt` (`Number()` Cast) & Potensi `BigInt` `RangeError`**
   - **Bukti:** `CheckoutV2View.vue:331-332, 353-354, 378-379, 396, 420-421, 747-752, 788-799` (`Number()` cast), serta `CheckoutV2View.vue:799, 1191` (`BigInt(i.quantity)`).
   - **Masalah:** Seluruh nilai uang (`bigint`) dikonversi ke `Number(...)` sebelum evaluasi promo dan saat disimpan ke `pendingSnapshot` (melanggar `docs/conventions.md:30`). Kalkulasi `grandTotal` (`:622-625`) sendiri sudah aman dari negatif (di-clamp `>= 0n`, dan `evaluateCheckoutPromos` membatasi `productDiscountTotal <= subtotal` & `deliveryDiscount <= deliveryFee`), namun `BigInt(i.quantity)` akan crash (`RangeError`) jika data cart korup (non-integer).
   - **Sinkronisasi Snapshot:** `pendingSnapshot` (`:741-768`) tidak menyertakan `straightLineDistanceM` (padahal tercantum di `v2-order-syntax-contract.md:31` dan `distanceM` sudah tersedia) serta tidak menyimpan rincian `voucherDiscount`/`paymentMethodDiscount`/`exitIntentDiscount`.

4. **[TINGGI] Validasi COD Custom Amount < `grandTotal` Hilang & Kebocoran Timer Exit-Intent saat Dismiss**
   - **Bukti:** `CheckoutV2View.vue:696-703` (COD), `CheckoutV2View.vue:505-516, 546-549` (Exit-Intent).
   - **Masalah:**
     - Jika pelanggan memilih COD pecahan "Lainnya" dan mengisi nominal lebih kecil dari `grandTotal`, tidak ada pesan error; `codNoteTag` diam-diam menjadi `undefined` dan order tetap terkirim.
     - `dismissExitIntentModal()` (`:546-549`) menutup modal tanpa memanggil `stopExitIntentTimer()`, sehingga `setInterval` terus berdetak di background hingga 5 menit habis.

5. **[SEDANG] `UPSELL_CATALOG` Hardcode & Bypass Segregasi Keranjang Pre-Order**
   - **Bukti:** `CheckoutV2View.vue:240-277`, `CheckoutV2View.vue:289-305`.
   - **Masalah:** 4 item upsell di-hardcode (tidak dari `v2CatalogStorage.ts`), dan `handleQuickUpsell` langsung memanggil `cartStore.addItem(...)` tanpa `cartStore.canAddItem(...)`, sehingga bisa mencampur item Reguler ke keranjang Pre-Order.

6. **[SEDANG] Jadwal Pengantaran Hardcode, Tidak Filter Slot Masa Lalu, & Jadwal Pickup Terbuang**
   - **Bukti:** `CheckoutV2View.vue:160-162`, `CheckoutV2View.vue:639-653`, `CheckoutV2View.vue:710`, `CheckoutV2View.vue:1111-1136`.
   - **Masalah:** `scheduleSlots` tidak membaca `deliveryOps.courierActiveSlots`, tidak menyaring jam yang sudah lewat untuk `Hari Ini`, dan `buildScheduledSlotIso()` mengabaikan `orderType === 'pickup'` (`deliveryTimingType` dipaksa `'asap'`) padahal UI mengizinkan pelanggan Pickup memilih jadwal.

7. **[SEDANG] Race Condition Minor Double-Tap di `handleSubmitCheckout`**
   - **Bukti:** `CheckoutV2View.vue:655-656, 826-845`.
   - **Masalah:** `router.push(...)` tidak di-`await`, sehingga blok `finally` langsung menyetel `submitting.value = false` sebelum perpindahan rute selesai. Guard di baris 656 tidak mengecek `hasSubmittedOrder.value`, sehingga tap kedua cepat memicu error palsu `"Keranjang masih kosong"`.

---

### B. `frontend/src/views/PaymentV2View.vue` (1.040 baris)

1. **[KRITIS] Pelanggaran Kontrak `v2-order-syntax-contract.md` §3.1 — Objek Kosong `{}` Dianggap Bukti Bayar Valid**
   - **Bukti:** `PaymentV2View.vue:290-303`.
   - **Masalah:** `hasSubmittedPayment.value = Boolean(submittedProof || loaded.paymentSubmittedAt || loaded.paymentProofUrl)`. Jika `proofsMap[id]` berisi objek kosong `{}`, `Boolean({})` bernilai `true`. Ini melanggar kontrak `v2-order-syntax-contract.md:80`.

2. **[KRITIS] Bug State QRIS Setelah Submit & Refresh: Double-Submit Tanpa Batas + False Expired Screen**
   - **Bukti:** `PaymentV2View.vue:142-153`, `PaymentV2View.vue:246-248`, `PaymentV2View.vue:318-333`, `PaymentV2View.vue:527-594`, `PaymentV2View.vue:1018-1037`.
   - **Masalah:**
     - `canReupload` hanya `true` untuk `isBankTransfer`, sehingga untuk **QRIS** yang sudah menekan "Saya Sudah Bayar" lalu kembali/refresh ke `/v2/pembayaran/:id`: banner "Menunggu Verifikasi" tidak muncul, countdown tetap berjalan, dan tombol **"Saya Sudah Bayar"** tetap aktif untuk diklik berulang kali (menimpa `paymentSubmittedAt` berkali-kali).
     - Setelah 15 menit berlalu, `isExpired` (`(remainingSeconds.value <= 0 || ...) && !canReupload.value`) menjadi **`true`**, sehingga layar menampilkan **"Waktu Habis — Pesanan dibatalkan otomatis"**, padahal `markOrderExpiredIfNeeded()` tidak membatalkan order karena `isOrderPaidOrSubmitted` adalah `true`. State UI dan data `localStorage` bertentangan!

3. **[TINGGI] Uncaught `QuotaExceededError` Saat Upload Bukti Transfer (Base64 Disimpan 3x ke `localStorage`)**
   - **Bukti:** `PaymentV2View.vue:511-525`, `PaymentV2View.vue:539-594` (khususnya `:563-577`).
   - **Masalah:** Validasi ukuran file mengizinkan gambar hingga **5 MB** (Base64 ~6,7 MB), lalu menyimpan string Base64 tersebut ke **3 lokasi `localStorage`** (`sangray_v2_payment_proofs` x2 key, `sangray_v2_pending_payment_${id}`, `sangray_v2_user_orders`). Blok `try { ... } finally { ... }` di `handleSubmitPayment` **tidak memiliki `catch`**, sehingga `QuotaExceededError` tidak tertangani dan memutus alur pembayaran tanpa pesan error.

4. **[TINGGI] Fallback Silent ke Order Demo untuk ID Tidak Dikenal & Penulisan Data Demo ke `localStorage`**
   - **Bukti:** `PaymentV2View.vue:189-244`, `PaymentV2View.vue:282-284`, `PaymentV2View.vue:563-577`.
   - **Masalah:** URL dengan ID order tidak valid/tidak ditemukan diam-diam menampilkan `buildDemoOrder` (Rp 45.000, `SG-20261117-DEMO1`), dan jika user menekan submit, data demo tersebut ikut ditulis ke `localStorage`.

5. **[SEDANG] Potensi `BigInt(NaN)` Crash pada `handleReorder`**
   - **Bukti:** `PaymentV2View.vue:376-399`.
   - **Masalah:** Jika salah satu field harga di snapshot order menghasilkan `NaN`, `BigInt(Math.max(0, Math.round(NaN)))` akan melempar `RangeError`.

6. **[SEDANG] Event `storage`/`focus` Tidak Sinkronkan Status Order dari Admin**
   - **Bukti:** `PaymentV2View.vue:600-601`.
   - **Masalah:** Jika kasir mengonfirmasi pembayaran (`paid`/`confirmed`) di tab Admin, halaman pembayaran tidak memperbarui state order saat kembali fokus.

7. **[SEDANG] `setTimeout` Tanpa Cleanup & `navigator.clipboard.writeText` Tanpa `try/catch`**
   - **Bukti:** `PaymentV2View.vue:413-421`.

8. **[RENDAH] Merchant Name & NMID QRIS Hardcode**
   - **Bukti:** `PaymentV2View.vue:459, 806-807` (`Sangray Kopi & Culture`, `NMID: ID1026000123456` tidak mengambil dari `businessProfile`).

---

### C. `frontend/src/views/PromoV2View.vue` (760 baris)

1. **[KRITIS] 100% Terputus dari `v2PromoStorage.ts` — Kode Promo Palsu/Salah & Tombol "Pakai" Placebo**
   - **Bukti:** `PromoV2View.vue:82-105`, `PromoV2View.vue:122-183`, `PromoV2View.vue:312`, `PromoV2View.vue:401-458`.
   - **Masalah:**
     - Tidak meng-import `v2PromoStorage.ts`.
     - **Flash Deal (`:433, :440`)** mengiklankan *"Diskon 40% Kopi Susu Aren"* berkode `NGOPIHEMAT`, padahal di `v2PromoStorage.ts:102-116`, `NGOPIHEMAT` adalah potongan tetap **Rp 10.000 (min. belanja Rp 50.000)**. Countdown `02:45:06` juga fiktif dan terus me-reset loop ke 3 jam (`:100`).
     - **Voucher `SANGRAYRASA` (`:162-171`)** tidak ada di `DEFAULT_V2_PROMOS`, sehingga **pasti ditolak** di Checkout.
     - **Tombol "Pakai" (`handleToggleApplyVoucher`, `:178-183`)** hanya mengubah ref lokal `appliedVouchers` dan menampilkan toast *"Voucher dipasang — Potongan siap digunakan saat checkout"*, tetapi **tidak menyimpan ke store/localStorage** — hilang total saat masuk Checkout!
     - Badge **`4 Kupon Aktif`** (`:312`) di-hardcode.

2. **[KRITIS] Paket Kombo Hardcode, Tidak Sinkron dengan `v2CatalogStorage.ts`, & Bypass Segregasi Cart**
   - **Bukti:** `PromoV2View.vue:213-268`.
   - **Masalah:** `comboItems` di-hardcode (padahal produk ada di `v2CatalogStorage.ts:609-641` dengan `id: 'prod-combo-sarapan-soreang'` & `'prod-combo-rame-rame-4cup'`). Perubahan harga/stok admin tidak terpengaruh, `productId` diisi slug bukan `id` katalog, dan `handleOrderCombo` (`:249-260`) tidak memanggil `cartStore.canAddItem(...)`.

3. **[TINGGI] Blok "Kampanye Spesial" Mati Total (`campaignBanners = []`)**
   - **Bukti:** `PromoV2View.vue:86-105`, `PromoV2View.vue:351-398`.

4. **[SEDANG] Dead Code Loyalty Beans + Teks Syarat & Ketentuan Bentrok Non-Login**
   - **Bukti:** `PromoV2View.vue:274-293, 662-709` (dead code ~70 baris) dan `PromoV2View.vue:740-743` (tampil aktif ke user: *"Penukaran poin Sangray Beans tidak dapat digabungkan..."*, bentrok dengan Guest Checkout non-login).

5. **[RENDAH] `setTimeout` Tanpa Cleanup**
   - **Bukti:** `PromoV2View.vue:132, 195, 263, 284, 288`.

---

### D. `frontend/src/views/PromoDetailV2View.vue` (620 baris)

1. **[KRITIS] Halaman 100% Mati (Always Error State) di Mode Frontend-Only**
   - **Bukti:** `PromoDetailV2View.vue:60-68`.
   - **Masalah:** `loadBannerDetail()` langsung menyetel `banner.value = null` dan menampilkan pesan teknis `"Promo tidak tersedia pada mode frontend-only."`. Tidak terhubung ke `v2PromoStorage.ts` maupun `v2CatalogStorage.ts`, menjadikan ~500 baris template & script di bawahnya unreachable dead code.

2. **[SEDANG] Skema Promo Lama di Template Tidak Cocok dengan `v2-promo-syntax-contract.md`**
   - **Bukti:** `PromoDetailV2View.vue:390-401` (`discountType === 'free_delivery'`, `promo.name`, `promo.minimumSubtotal` vs kontrak `promoType === 'delivery'`, `title`, `minSubtotal`).

3. **[SEDANG] Validasi `minSelections` Addon Tidak Ditegakkan saat Simpan ke Keranjang**
   - **Bukti:** `PromoDetailV2View.vue:182-203, 205-267`.

4. **[RENDAH] `setTimeout` Tanpa Cleanup & `document.execCommand('copy')` Deprecated**
   - **Bukti:** `PromoDetailV2View.vue:78, 83-85`.

---

## 4. Temuan Inkonsistensi Istilah (`docs/glossary.md`)

| File:Baris | Teks Saat Ini | Aturan `docs/glossary.md` | Perbaikan Baku |
| :--- | :--- | :--- | :--- |
| `CheckoutV2View.vue:871, 900` | `Ambil Mandiri` | Baris 37: `pickup` = **Ambil Sendiri** | `Ambil Sendiri` |
| `CheckoutV2View.vue:1128` | `Langsung diracik barista setelah konfirmasi` | Baris 30 & 38: **Dilarang** `diracik` & `barista` | `Langsung disiapkan dapur setelah konfirmasi` |
| `CheckoutV2View.vue:1779` | `Tidak tersedia untuk GoSend Instant` | Baris 35: **Dilarang** `GoSend Instan(t)` | `Tidak tersedia untuk Estimasi GoSend` |
| `CheckoutV2View.vue:1060, 1391` | `GoSend` | Baris 35: `gosend_estimate` = **Estimasi GoSend** | `Estimasi GoSend` |
| `PaymentV2View.vue:1008` | `...langsung masuk antrean seduh.` | Baris 30: **Dilarang** `seduh`/`seduhan` | `...langsung masuk antrean dapur.` |
| `PromoV2View.vue:734` | `...per transaksi pemesanan.` | Baris 25: **Dilarang** `Transaksi` untuk objek order | `...per pesanan.` |
| `PromoV2View.vue:742` | `Penukaran poin Sangray Beans...` | Baris 8: Guest Checkout (non-login, tanpa loyalty) | Hapus poin S&K Loyalty Beans |
| `PromoDetailV2View.vue:551` | `Contoh: Less sugar / catatan barista...` | Baris 30 & 38: **Dilarang** `barista` | `Contoh: Less sugar / catatan dapur...` |
| `PromoDetailV2View.vue:597` | `...dalam satu transaksi.` | Baris 25: **Dilarang** `Transaksi` untuk objek order | `...dalam satu pesanan.` |

---

## 5. Audit Anti-AI-Slop UI, Modal/Drawer, Animasi, & Memory Leak

1. **Modal Manual (`fixed inset-0`) vs `vaul-vue` (`docs/conventions.md:50`):**
   - `CheckoutV2View.vue:1800-1870`: Modal Exit-Intent memakai `div` manual `fixed inset-0` + manual `window.addEventListener('keydown', ...)` (`:88`), bukan `vaul-vue` / Radix Dialog.
2. **Deklarasi `transition-all` (16 kejadian — melanggar `docs/conventions.md:46`):**
   - `CheckoutV2View.vue`: `:856, :877, :892, :998, :1052, :1446` (6x).
   - `PaymentV2View.vue`: `:619, :685, :695, :740, :813, :886, :1022` (7x).
   - `PromoV2View.vue`: `:317, :553` (2x).
   - `PromoDetailV2View.vue`: `:304` (1x).
3. **Aksesibilitas, Focus Ring, & Touch Target (`< 44px`):**
   - `focus:outline-none` tanpa `:focus-visible` ring: `CheckoutV2View.vue:1376, 1613`.
   - Target sentuh < 44px: `CheckoutV2View.vue:946` (`h-7`), `:1217, 1226` (`h-6 w-6`), `:1264` (`h-7 w-7`).
   - Elemen non-semantik `<div role="link" tabindex="0" @click>` (hanya handle Enter, bukan `<RouterLink>`): `PromoV2View.vue:362-370, 587-596`.
   - `<img>` tanpa atribut `width`/`height` eksplisit: `CheckoutV2View.vue:1249-1253`, `PromoV2View.vue:372, 406, 599`, `PromoDetailV2View.vue:342, 430`.
4. **Cleanup Timer & Event Listener:**
   - `setInterval` di `CheckoutV2View.vue:464`, `PaymentV2View.vue:338`, dan `PromoV2View.vue:96` sudah di-cleanup di `onUnmounted` (namun `CheckoutV2View.vue:546` lupa stop saat modal di-dismiss).
   - `setTimeout` tanpa cleanup saat unmount: `PaymentV2View.vue:418`, `PromoV2View.vue:132, 195, 263, 284, 288`, `PromoDetailV2View.vue:83`.

---

## 6. Rekomendasi Dekomposisi untuk `/role-simplifier`

Mengacu pada `docs/conventions.md:51` (batas `views/*.vue` <= 600–700 baris):

1. **`CheckoutV2View.vue` (1.872 baris ➔ target < 550 baris) — Prioritas #1:**
   - Ekstrak 5 sheet/modal mandiri ke `frontend/src/components/v2/checkout/`:
     - `CheckoutReceiverSheet.vue` (`:1455-1528`)
     - `CheckoutScheduleSheet.vue` (`:1531-1594`)
     - `CheckoutPromoSheet.vue` (`:1597-1695`)
     - `CheckoutPaymentSheet.vue` (`:1698-1788`)
     - `CheckoutExitIntentModal.vue` (`:1799-1870`, migrasi ke `vaul-vue`/Radix)
   - Ekstrak logika evaluasi promo & submit order ke `composables/useCheckoutPromos.ts` dan `composables/useCheckoutSubmit.ts`.
2. **`PaymentV2View.vue` (1.040 baris ➔ target < 450 baris) — Prioritas #2:**
   - Ekstrak ke `frontend/src/components/v2/payment/`:
     - `PaymentQrisCard.vue` (matriks `QR_MODULES` `:95-121`, download canvas `:423-495`, template `:749-843`)
     - `PaymentBankTransferCard.vue` (`:845-999`)
     - `PaymentExpiredCard.vue` (`:643-701`)
3. **`PromoV2View.vue` (760 baris ➔ target < 550 baris) — Prioritas #3:**
   - Bersihkan dead code Loyalty Beans (`:274-293, :662-709`) dan dead campaign banners (`:351-398`) saat menyambungkan data riil ke `v2PromoStorage.ts` & `v2CatalogStorage.ts`.
4. **`PromoDetailV2View.vue` (620 baris):**
   - Putuskan apakah dihubungkan ke `v2PromoStorage.ts` / `v2CatalogStorage.ts` (dan memakai shared product customization sheet) atau dialihkan/dihapus jika belum dipakai di frontend-only mode.
