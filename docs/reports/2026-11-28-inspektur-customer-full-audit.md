# Laporan Audit: role-inspektur — Audit Menyeluruh Sisi Pelanggan (End-to-End)

- **Tanggal:** 2026-11-28
- **Brief / Handoff Terkait:** [113-asisten-to-inspektur-customer-full-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/113-asisten-to-inspektur-customer-full-audit.md)
- **Mode:** Audit-Only (`0` baris kode aplikasi maupun skema/data database diubah)
- **Atribusi Terbuka Standar Rujukan:**
  - Audit UI/UX, aksesibilitas, semantik HTML, layout shift (CLS), dan motion polish merujuk pada **Vercel Web Interface Guidelines** (v1.0.0, Vercel Labs) serta **W3C WCAG 2.1 / WAI-ARIA Authoring Practices Guide (APG)** sebagaimana diadopsi dalam `.agents/references/anti-ai-slop-ui.md`.
  - Audit kontrak & arsitektur backend merujuk pada `docs/project-brief.md` (profil risiko: **ketat**), `docs/conventions.md`, `docs/contract/api-specs.md`, `docs/contract/v2-order-syntax-contract.md`, dan `CHANGELOG.md`.

---

## 1. Ringkasan Kesehatan Kode

- **Status Kelayakan Produksi:** **Perlu Perbaikan Kritis Sebelum Rilis**
- **Cakupan Pemeriksaan:** **100% seluruh 13 rute publik pelanggan** + komponen, drawer, composable, pinia store, primitif UI, router, dan endpoint backend terkait diperiksa secara penuh tanpa sampling.
- **Statistik Temuan (Terdeduplikasi Lintas 4 Gelombang):**
  - **[KRITIS]:** `10` temuan
  - **[TINGGI]:** `20` temuan
  - **[SEDANG]:** `18` temuan
  - **[RENDAH]:** `10` temuan

---

## 2. Verifikasi 7 Baseline Konfirmasi User (2026-11-28)

| # | Baseline User | Status | Bukti Konkret (`file:baris`) |
|---|---|---|---|
| 1 | **Tanpa `customerEmail`** | **INKONSISTEN** | `CheckoutView.vue`, `CheckoutReceiverSheet.vue`, & `useCheckoutSubmit.ts:464-488` sudah tidak memakai email. Namun input & validasi `email` masih aktif di `AccountView.vue:108, 136, 157-161, 166, 255, 401, 681-692` dan tersimpan di `guestProfile.ts:7, 21, 53`. |
| 2 | **Prefix `+62` WA wajib + normalisasi BE** | **BUG** | `CheckoutReceiverSheet.vue:89-100` & `AccountView.vue:151-175, 668-679` memakai `<input type="tel" placeholder="Contoh: 081234567890">` tanpa prefix `+62` dan tanpa regex format. `useCheckoutSubmit.ts:317-322` hanya cek `cleanPhone.length < 9`, tidak cocok dengan `phoneRegex = /^(\+62\|62\|0)[0-9]{8,15}$/` di `orders.dto.ts:3, 40`. |
| 3 | **Catatan per Item (`item.note`) di Checkout** | **TERTINGGAL** | `CheckoutCartUpsellSection.vue:200-202` hanya merender `<p v-if="item.note">`; tidak ada tombol cepat `Catatan` maupun BottomSheet edit catatan. Menekan `Ubah` (`:226-234`) pindah ke `/menu/:slug` dan memicu modal **Exit-Intent** (`useCheckoutPromosAndExitIntent.ts:433-439`). |
| 4 | **Catatan Pesanan (`customerNote`) + tag `[COD]`** | **TERTINGGAL** | Tidak ada input `customerNote` di Checkout; `useCheckoutSubmit.ts:442-467` hanya mengisi `customerNote` dengan tag `[COD: Uang Pas]` / `[COD Bayar: ...]`. Batas BE `orders.dto.ts:53` adalah `300` karakter (wajib sisakan ruang tag COD saat input ditambahkan). Selain itu, `TrackingOrderSummaryCard.vue:46-71` menyembunyikan `customerNote` untuk pesanan `pickup`. |
| 5 | **1 Bar Tunggal `Patokan / Catatan untuk Kurir`** | **TERTINGGAL** | `CheckoutFulfillmentSection.vue:172-177` menyembunyikan `guestAddressNote` saat kosong (`v-else-if="guestAddressNote"`) maupun saat `!hasDeliveryPin`. Di `AccountView.vue:291-301, 418-430` patokan juga tidak tampil di ringkasan, dan `useCheckoutSubmit.ts:436` / `parseDeliveryAddress` (`adminOrderHelpers.ts:113`) rentan bila patokan memuat `)`. |
| 6 | **Bug Jadwal `Ambil Sendiri (Pickup)`** | **BUG** | `CheckoutFulfillmentSection.vue:363-388` mengizinkan pilih jadwal Pickup, tetapi `useCheckoutSubmit.ts:285-286` (`buildScheduledSlotIso`), `:384-388` (validasi slot), & `:452-457` (`resolvedTimingType`) menguncinya ke `orderType === 'delivery'`, sehingga jadwal Pickup selalu dikirim sebagai `'asap'`. BE `orders.dto.ts:111-119` juga hanya mewajibkan slot saat `delivery`. |
| 7 | **`queueInfo` & `estimatedDurationMinutes`** | **TERTINGGAL** | `pricing.service.ts:424-465, 483, 503-509` sudah menghitung `estimatedDurationMinutes` & `queueInfo` (*on-road* `+20 mnt` vs *batching* `+5 mnt`). Di FE, `useCheckoutDeliveryAndSlots.ts:56-72, 507-531` membuang `queueInfo` saat mapping, dan `estimatedDurationMinutes` tidak pernah diteruskan ke UI `CheckoutFulfillmentSection.vue`. |

---

## 3. Matriks Sinkronisasi Alur Data (13 Rute Pelanggan + Modul Pendukung)

| Rute / Modul | Berkas Utama | Endpoint Backend / Penyimpanan | Status Alur Data | Catatan Kunci |
| :--- | :--- | :--- | :---: | :--- |
| `/` (Beranda) | `HomeView.vue`, `HomeBannerCarousel.vue`, `OutletDrawer.vue`, `AppHeader.vue` | `GET /catalog`, `/banners`, `/promotions/active`, `/operations/settings` | **INKONSISTEN** | `banner.imageUrl` diabaikan; `isBestSeller` selalu `undefined`; Pickup hardcode alamat & `10-15 mnt`; `FulfillmentSwitcher` lokal tak tersinkron ke Checkout. |
| `/menu` | `MenuView.vue`, `useMenuCatalog.ts`, `MenuFilterDrawer.vue`, `components/menu/*` | `GET /catalog`, `GET /promotions/active` | **BUG** | `FulfillmentSwitcher` mati total; `MenuFilterDrawer` default mockup + `sortBy`/diet/multi-kategori silent-drop; chip `Terlaris` selalu 0 hasil. |
| `/menu/:slug` | `ProductDetailView.vue`, `useProductDetail.ts`, `ProductCustomizationSection.vue`, `ShareMenuDrawer.vue` | `GET /catalog/:slug` | **BUG** | `ShareMenuDrawer` QR SVG palsu & hardcode meja dine-in; `editCartItemId` tak cek `productId`; `err.status` vs `statusCode`; batas 50 diabaikan di UI. |
| `/preorder` | `PreorderView.vue`, `App.vue:43` | — | **INKONSISTEN** | Halaman placeholder jujur, tetapi item `isPreorder` masih bisa masuk keranjang dari katalog & `FloatingOrderBar` bergeser seolah ada `FloatingCartBar`. |
| Keranjang & Stores | `QuickCartDrawer.vue`, `FloatingCartBar.vue`, `cart.ts`, `guestProfile.ts`, `location.ts` | `localStorage` (`cart`, `guestProfile`, `location`), `GET /catalog` | **INKONSISTEN** | `QuickCartDrawer` silent-clamp qty 50 tanpa toast; `guestProfile.ts` masih simpan `email` & field yatim gula/es default. |
| `/checkout` | `CheckoutView.vue`, 3 composables `useCheckout*`, 8 komponen `checkout/*`, `AddressMapSheet.vue` | `POST /pricing/delivery-quote`, `POST /promotions/evaluate`, `GET /shipping-methods`, `GET /payment-methods`, `GET /operations/delivery-slots`, `POST /checkout` | **BUG** | 6 dari 7 temuan baseline ada di sini + guard legacy `deliveryOps` memblokir kurir ADR-013 + celah `Idempotency-Key` + alur PO tidak sinkron + stale promo fallback. |
| `/pembayaran/:id` | `PaymentView.vue`, `components/payment/*` | `GET /orders/:num`, `GET /payments/instructions/:orderNum`, `POST /orders/:num/payment-proof`, `GET /catalog` | **BUG** | Abaikan `requiresProof` ADR-013; konflik expired vs re-upload (409); `instructions.instruction` tak tampil; silent refresh hapus kartu bayar saat gagal sesaat. |
| `/tracking/:id?` | `TrackingView.vue`, `useTrackingOrder.ts`, `components/tracking/*` | `GET /orders/:num`, `POST /orders/:num/payment-proof`, `GET/POST /orders/:num/review`, `GET /catalog` | **BUG** | `customerNote`/COD hilang saat `pickup`; tombol WA hilang di browser baru; tak pernah fetch `GET /review`; `cancellationReason`/`completionNotes` tak tampil; Reorder gagal di `addonOptionId`. |
| `/pesanan` | `OrdersView.vue`, `useOrdersHistory.ts`, `OrderOngoingCard.vue`, `OrderHistoryCard.vue` | `GET /orders/:num`, `GET/POST /orders/:num/review`, `GET /catalog` | **BUG** | `OrderOngoingCard` buang `deliveryDiscount` & `item.note`; foto item jatuh ke Unsplash (`enrichOrderDetails` BE tak pilih `imagePath`); tab Riwayat tanpa empty state; Reorder gagal di `addonOptionId`. |
| `/invoice/:id?` | `InvoiceView.vue` | `GET /orders/:num` | **BUG** | Pesanan `cancelled`/`payment_expired`/`refunded` tetap tampil centang hijau *"Terima Kasih!"* & `"Pending"`; Share aktif saat `null`; COD berlabel `"Pending"`; struk `print:block` buang rincian. |
| `/promo` & `/promo/:slug` | `PromoView.vue`, `PromoDetailView.vue`, `VoucherDetailSheet.vue` | `GET /promotions/active`, `GET /banners`, `GET /banners/:slug`, `GET /catalog` | **BUG** | `PromoDetailView` abaikan `products`, `promotions`, `content`, `imageUrl` dari `/banners/:slug` & izinkan klaim kode kadaluwarsa; `promoStorage`/`VoucherDetailSheet` strip target ADR-013 menjadi `null`. |
| `/akun` | `AccountView.vue`, `ProfileQuickDrawer.vue` | `guestProfile` store, `GET /operations/settings` | **TERTINGGAL / BUG** | Input WA tanpa `+62` & regex; masih ada field `email`; fitur mati gula/es default; `ProfileQuickDrawer` gagal buka WA CS saat mendarat langsung di `/menu/:slug`; bug timezone WIB jam operasional. |
| `/notifikasi` & Store | `NotificationsView.vue`, `stores/notifications.ts`, `sw-push.js` | `GET /notifications/public`, `POST /notifications/guest-orders`, `/push/*` | **BUG / INKONSISTEN** | UI janjikan push status pesanan, tapi BE hanya kirim Web Push untuk `admin`/`courier`; `Promise.all` gagalkan seluruh inbox bila `/guest-orders` error; tab tanpa ARIA; `denied` tanpa panduan. |
| `NotFound`, Primitif UI, `FloatingOrderBar`, `OrderReviewModal` | `NotFoundView.vue`, `BottomSheet.vue`, `NumericField.vue`, `TimePickerField.vue`, `DatePickerField.vue`, `ToastContainer.vue`, `FloatingOrderBar.vue`, `OrderReviewModal.vue`, `router/index.ts` | — | **INKONSISTEN** | `NotFound` & `router` **OK**. Kelas Tailwind v4 (`shadow-2xs`, `shadow-xs`, `backdrop-blur-2xs`, `h-18`, `pl-4.5`, `active:scale-98`) mati di Tailwind v3.4.17; `DatePickerField` duplicate `id`; `NumericField` decimal; `FloatingOrderBar` muncul redundan di `/pesanan` & tanpa `?t=token`. |

---

## 4. Daftar Temuan Detail (Terdeduplikasi & Berbukti)

### A. Temuan [KRITIS] (10)

1. **Jadwal Terjadwal pada `Ambil Sendiri (Pickup)` Dibuang Diam-Diam Saat Checkout**
   - **Lokasi:** `frontend/src/composables/useCheckoutSubmit.ts:285-294, 384-388, 452-457`; `src/modules/orders/orders.dto.ts:111-119`
   - **Bukti:** `buildScheduledSlotIso()` (`:286`) langsung `return {}` jika `orderType.value !== 'delivery'`, validasi slot (`:384`) dikurung dalam blok `delivery`, dan `resolvedTimingType` (`:453`) memaksa Pickup menjadi `'asap'`. Di backend, `orders.dto.ts:111-119` juga hanya mewajibkan `deliverySlotStart`/`deliverySlotEnd` ketika `data.orderType === 'delivery'`.
   - **Dampak:** Pesanan *Ambil Sendiri* terjadwal masuk ke dapur sebagai *ASAP (buat sekarang)* tanpa jam ambil yang dipilih pelanggan.

2. **Validasi Legacy `deliveryOps` Memblokir Metode Pengiriman Dinamis ADR-013 Saat Submit**
   - **Lokasi:** `frontend/src/composables/useCheckoutSubmit.ts:365-383`
   - **Bukti:** Guard `if (selectedDeliveryType.value === 'cafe_courier') ... else if (selectedDeliveryType.value === 'gosend_estimate') ...` masih memeriksa `deliveryOps` (`localStorage` / `delivery_operations`) setelah quote server ADR-013 (`shipping_methods`) lolos.
   - **Dampak:** Perubahan jam operasional/status/jarak di menu *Layanan Pengiriman* Admin bisa diblokir keliru oleh data legacy di `useCheckoutSubmit`.

3. **Konflik Aturan Expired vs Re-upload Bukti Pembayaran (FE Mengizinkan, BE Membatalkan Pesanan `409`)**
   - **Lokasi:** `frontend/src/views/PaymentView.vue:206-221, 495-498`; `src/modules/orders/orders.repository.ts:188-198, 1531-1534`
   - **Bukti:** `PaymentView.vue:219` mengevaluasi `if (isOrderPaidOrSubmitted.value) return false;`, sedangkan backend (`orders.repository.ts:192-197`) menganggap pesanan `awaiting_payment` yang melewati `paymentExpiresAt` otomatis expired walaupun bukti sudah pernah dikirim sebelumnya.
   - **Dampak:** Ketika tamu menekan *Kirim Ulang Bukti Pembayaran* setelah batas waktu lewat, backend membatalkan pesanan sebagai `payment_expired` dan mengembalikan error `409`.

4. **Flag `requiresProof` Metode Pembayaran Dinamis ADR-013 Diabaikan Total di `/pembayaran/:id`**
   - **Lokasi:** `frontend/src/views/PaymentView.vue:46, 159-168, 826-838, 867, 1166-1188, 1225`
   - **Bukti:** `paymentProofUrl: isBankTransfer.value ? proofPreviewUrl.value : null` (`:867`) menentukan wajib/tidaknya unggah bukti dari `archetype === 'account_transfer'`, bukan `paymentMethodSnapshot.requiresProof` (`orders.repository.ts:843`). Selain itu, jika archetype kosong/tidak dikenal, tak ada kartu instruksi yang tampil tetapi tombol CTA `"Saya Sudah Bayar"` (`:1216-1242`) tetap aktif.
   - **Dampak:** Metode `qr_image` dengan `requiresProof: true` tidak bisa unggah bukti, sedangkan `account_transfer` dengan `requiresProof: false` tetap dipaksa unggah bukti.

5. **Reorder (`Pesan Lagi` / `Pesan Ulang`) Gagal Mencocokkan `addonOptionId` → Duplikasi Add-on / Ditolak Backend**
   - **Lokasi:** `frontend/src/composables/useOrdersHistory.ts:519-535`, `frontend/src/composables/useTrackingOrder.ts:445-461` vs `src/database/schema.ts:214-218` & `src/modules/orders/orders.repository.ts:581-585, 1777`
   - **Bukti:** Frontend membaca `(a as { optionId?: string; id?: string }).optionId || a.id`, padahal respons backend membawa `addonOptionId` (UUID opsi) dan `id` (UUID baris `order_item_addons`). Pencocokan ID selalu gagal lalu jatuh ke pencocokan nama tanpa membedakan `addonGroupNameSnapshot`.
   - **Dampak:** Produk dengan 2 grup add-on bernama opsi sama (mis. `"Normal"` di Gula & Es) mengalami duplikasi add-on dan ditolak server saat checkout ulang.

6. **`OrderOngoingCard.vue` Menghilangkan `deliveryDiscount` di Panel Rincian Biaya**
   - **Lokasi:** `frontend/src/components/orders/OrderOngoingCard.vue:207-227`
   - **Bukti:** Hanya merender `subtotal`, `deliveryFee`, `productDiscountTotal`, dan `totalAmount`, tidak ada blok `order.deliveryDiscount` (berbeda dari `TrackingOrderSummaryCard.vue:165-173` & `InvoiceView.vue:621-629`).
   - **Dampak:** Total bayar dengan promo subsidi ongkir di kartu `/pesanan` terlihat tidak cocok dengan penjumlahan rinciannya.

7. **`InvoiceView.vue` Menampilkan Hero Sukses Hijau `"Terima Kasih!"` pada Pesanan Dibatalkan/Kedaluwarsa/Refunded & Label `"Pending"` pada COD**
   - **Lokasi:** `frontend/src/views/InvoiceView.vue:88, 393-408, 427-432`
   - **Bukti:** `isPaid` hanya cek `paymentStatus === 'paid'`, tanpa mengecek `status === 'cancelled'`, `cancellationReason === 'payment_expired'`, `paymentStatus === 'refunded'`, maupun COD (`pay_on_fulfillment`).
   - **Dampak:** Nota pesanan yang gagal/batal tetap merayakan sukses dengan centang hijau `"Terima Kasih!"` dan status `"Pending"`.

8. **QR Code Palsu / Mockup Statis & Hardcode `"MEJA DINE-IN 04 • SANGRAY SOREANG"` di `ShareMenuDrawer.vue`**
   - **Lokasi:** `frontend/src/components/ShareMenuDrawer.vue:305-369` (juga `:81, :87, :93`)
   - **Bukti:** `<!-- Mockup QR SVG Kafe Sangray -->` hanya menggambar `<rect>` hiasan non-fungsional dengan label palsu `"MEJA DINE-IN 04 • SANGRAY SOREANG"`, padahal paket `qrcode@^1.5.4` sudah terpasang (`frontend/package.json:18`) dan digunakan di `InvoiceView.vue`.
   - **Dampak:** QR code yang diklaim *"Otomatis membuka menu"* tidak dapat dipindai oleh kamera pengguna mana pun.

9. **`MenuFilterDrawer.vue` Rusak End-to-End (Mockup Pre-Selected, Kategori Hardcode, `sortBy`/Diet/Multi-Kategori Silent-Drop, Preset Harga Keliru)**
   - **Lokasi:** `frontend/src/components/MenuFilterDrawer.vue:57-71, 94, 97, 126-130, 313-321`; `frontend/src/composables/useMenuCatalog.ts:86-94, 369-390, 428-452`; `frontend/src/views/MenuView.vue:195, 226-231`
   - **Bukti:** Saat dibuka pertama kali, chip sudah pre-selected mockup (`['signature', 'espresso']`, `'iced'`, `['plant_based', 'less_sweet']`, `< 35rb`); `filters.sortBy` diabaikan; memilih >1 kategori mereset ke `'all'`; `manual`, `low_cal`, dan `non_dairy` tidak punya logika penyaringan; preset `> Rp 35rb` dianggap tanpa batas karena `:370`; `resultCount` tidak live; dan tombol *Reset Filter* di empty state tidak mereset drawer.
   - **Dampak:** Seluruh panel Filter Lanjutan di `/menu` memberi hasil keliru kepada pelanggan.

10. **`PromoDetailView.vue` Memutus Integrasi Relasi Produk, Promo, Konten, & Gambar dari `GET /api/v1/banners/:slug`**
    - **Lokasi:** `frontend/src/views/PromoDetailView.vue:180-195, 602-720`; `frontend/src/utils/promoStorage.ts:1198-1215` vs `src/modules/banners/banners.service.ts:196-368`
    - **Bukti:** Backend sudah mengembalikan `products` (`banner_products`), `promotions` (`banner_promotions`), `content`, dan `imageUrl`, tetapi `PromoDetailView.vue` mengabaikan semuanya — memfilter produk katalog secara generik (`discountedOrCombo`/`isBestSeller.slice(0, 6)`), tidak merender `imageUrl`/`content`, dan `promoStorage.ts:1211` hanya mengambil 1 promo pertama.
    - **Dampak:** Halaman detail kampanye tidak mencerminkan kurasi produk, daftar voucher, teks, maupun foto banner yang diatur Admin.

---

### B. Temuan [TINGGI] (20)

11. **Input WA Tanpa Prefix `+62`, Tanpa Normalisasi/Regex BE, & Masih Ada Field `email` di `/akun`** *(Baseline #1 & #2)*
    - **Lokasi:** `CheckoutReceiverSheet.vue:47-63, 89-100`, `useCheckoutSubmit.ts:317-322`, `AccountView.vue:108, 136, 151-175, 255, 401, 668-692`, `guestProfile.ts:7, 21, 53`, vs `orders.dto.ts:3, 35-40, 60`
    - **Dampak:** Input WA tanpa `+62` dan format tak sesuai regex BE lolos di FE lalu error 400 saat submit; field email tamu tetap muncul di `/akun` padahal tidak digunakan.

12. **Tidak Ada Edit Cepat Catatan Item di Checkout + Modal Exit-Intent Membajak Tombol `Ubah` & `Tambah Menu`** *(Baseline #3)*
    - **Lokasi:** `CheckoutCartUpsellSection.vue:200-202, 226-234`, `CheckoutView.vue:389-394, 500`, `useCheckoutPromosAndExitIntent.ts:433-439`
    - **Dampak:** Pelanggan harus keluar halaman untuk tambah/edit catatan item, dan navigasi ke `/menu` justru dicegat oleh modal *Exit-Intent* *"Tunggu! Tetap Keluar?"*.

13. **Input Catatan Pesanan (`customerNote`) Hilang di Checkout & Hidden di `TrackingOrderSummaryCard` Saat `pickup`** *(Baseline #4)*
    - **Lokasi:** `useCheckoutSubmit.ts:442-449, 467`, `orders.dto.ts:53`, `TrackingOrderSummaryCard.vue:46-71`
    - **Dampak:** Tamu tak bisa mengisi catatan pesanan tingkat transaksi; perlu batas `maxlength` terproteksi agar gabungan teks + tag `[COD Bayar: ...]` tetap `<= 300` karakter. Pada `pickup`, `TrackingOrderSummaryCard` juga menyembunyikan catatan tersebut.

14. **Bar `Patokan / Catatan untuk Kurir` Tersembunyi Saat Kosong maupun Saat Belum Pin** *(Baseline #5)*
    - **Lokasi:** `CheckoutFulfillmentSection.vue:172-177`, `useCheckoutSubmit.ts:431-438`, `adminOrderHelpers.ts:111-118`, `AccountView.vue:291-301, 418-430`
    - **Dampak:** Pelanggan tidak sadar bisa mengisi patokan di bawah kotak alamat; karakter `)` dalam teks patokan juga mematahkan regex `parseDeliveryAddress` di Admin/Kurir.

15. **`queueInfo` & `estimatedDurationMinutes` dari Quote Server Terbuang / Tidak Ditampilkan** *(Baseline #7)*
    - **Lokasi:** `useCheckoutDeliveryAndSlots.ts:56-72, 507-531`, `CheckoutView.vue:457-494`, `CheckoutFulfillmentSection.vue` vs `pricing.service.ts:424-465, 483, 503-509`
    - **Dampak:** Info antrean kurir kafe (`+20 mnt` di jalan / `+5 mnt` batching) & durasi estimasi tidak tampil kepada pelanggan.

16. **Celah `Idempotency-Key` Fingerprint Tidak Memuat Pecahan COD & Catatan Pesanan**
    - **Lokasi:** `frontend/src/composables/useCheckoutSubmit.ts:255-283`
    - **Dampak:** Retry setelah error jaringan dengan perubahan pecahan uang COD memicu `409 Conflict` karena mengirim `Idempotency-Key` lama dengan payload berbeda.

17. **Alur Pre-Order (PO) Checkout Tidak Sinkron dengan Kontrak Backend (`deliveryTimingType` & `poBatchId`)**
    - **Lokasi:** `useCheckoutSubmit.ts:451-457`, `promoStorage.ts:1550-1567` vs `orders.repository.ts:668-757, 798`
    - **Dampak:** Konflik timing `'scheduled'` vs `'preorder'`, item PO tanpa batch gagal 400 bila slot kosong, serta `/promotions/evaluate` belum mengirim `poBatchId`.

18. **Silent Background Refresh `PaymentView.vue` Menghapus Kartu QRIS/Transfer Saat Jaringan Goyang**
    - **Lokasi:** `frontend/src/views/PaymentView.vue:350-379, 468-470, 926-931`
    - **Dampak:** Saat user kembali dari app M-Banking (`focus` event), kegagalan sesaat `fetchInstructionsForOrder` menimpa `paymentInstructions.value = null` dan mematikan tombol konfirmasi bayar.

19. **`FulfillmentSwitcher` di `/menu` Kontrol Mati Total, & di `/` Tidak Tersinkron ke `/checkout`**
    - **Lokasi:** `MenuView.vue:31, 64`, `useMenuCatalog.ts:123, 604`, `HomeView.vue:64, 406-417, 512`, `useCheckoutDeliveryAndSlots.ts:258`
    - **Dampak:** Pilihan *Pesan Antar* / *Ambil Sendiri* di Beranda dan Menu tidak pernah terbawa ke Checkout; switcher di `/menu` sama sekali tidak memengaruhi apa pun.

20. **Chip Filter & Badge `Terlaris` (`isBestSeller`), `rating`, `reviewCount`, & `categorySubtitle` Mati Total (Tak Ada di DB/API)**
    - **Lokasi:** `src/database/schema.ts:43-58`, `catalogApi.ts:240-271`, `HomeView.vue:288-289, 797`, `useMenuCatalog.ts:405-407`, `MenuFilterBar.vue:77-85`, `MenuProductSection.vue:171`, `ProductHeroInfoSection.vue:35, 44-56, 98-101`
    - **Dampak:** Mengetuk filter **Terlaris** di `/menu` selalu mengosongkan daftar menu (`Menu tidak ditemukan`).

21. **Normalisasi Promo (`promoStorage.ts`) & `VoucherDetailSheet.vue` Men-strip Kode Metode Dinamis ADR-013 Menjadi `null`**
    - **Lokasi:** `frontend/src/utils/promoStorage.ts:358-370, 431-434, 1173-1179`; `frontend/src/components/VoucherDetailSheet.vue:154-176`
    - **Dampak:** Promo yang ditargetkan untuk kode pengiriman/pembayaran kustom berubah menjadi `null` (*"Semua metode"*) di UI dan evaluasi lokal.

22. **`HomeBannerCarousel.vue` Mengabaikan `banner.imageUrl` dari Backend & Hardcode Alamat Pickup di `HomeView.vue`**
    - **Lokasi:** `HomeBannerCarousel.vue:11-24, 63-78, 233-289` vs `banners.service.ts:84-94`; `HomeView.vue:7, 491-496`
    - **Dampak:** Foto banner Admin tidak pernah tampil; kartu Pickup di Beranda selalu hardcode `Sangray Soreang • Siap 10–15 mnt` & koordinat statis, mengabaikan `businessProfile` dan `pickupPrepMinutes`.

23. **Bug `editCartItemId`, Salah Properti Error `err.status`, & `currentCategory` Kosong di `useProductDetail.ts`**
    - **Lokasi:** `frontend/src/composables/useProductDetail.ts:42-45, 98-115, 170-204, 227-233, 460-465`
    - **Dampak:** Edit item keranjang tidak verifikasi kecocokan `productId` dan tidak di-watch; `err.status` selalu `undefined` pada `ApiError` (`statusCode`); badge kategori tidak muncul pada URL slug.

24. **Stepper `quantity++` & `cartStore.addItem()` Mengabaikan Batas `MAX_ITEM_QUANTITY (50)` & Keranjang Penuh**
    - **Lokasi:** `ProductDetailView.vue:180`, `useProductDetail.ts:480-481`, `HomeView.vue:368-369`, `useMenuCatalog.ts:581-582` vs `cart.ts:5-6, 161-193`
    - **Dampak:** Pelanggan tetap mendapat toast sukses palsu saat kuantitas dipotong ke 50 atau keranjang penuh 50 baris.

25. **Tombol WhatsApp (`Chat Dapur` / `Bantuan CS`) Hilang di `/tracking/:id` & Gagal di `ProfileQuickDrawer.vue` pada Browser Baru**
    - **Lokasi:** `useTrackingOrder.ts:88, 96-98, 331-338, 362-369`, `ProfileQuickDrawer.vue:61-69`, `operationalStorage.ts:165`
    - **Dampak:** Pengunjung yang mendarat langsung di `/tracking/:id` atau `/menu/:slug` tanpa lewat Beranda memiliki `cashierWhatsapp === ''`, sehingga tombol WA hilang atau gagal saat diklik.

26. **Ulasan (`orderReview`) Tidak Disinkronkan dari Backend (`GET /orders/:num/review`)**
    - **Lokasi:** `useTrackingOrder.ts:553-556`, `useOrdersHistory.ts:342-348`, `OrderReviewModal.vue:44, 105-127`, `orderReviewStorage.ts:166-171` vs `orders.module.ts:99-105`
    - **Dampak:** Lintas perangkat / clear cache memicu error `409 Conflict` saat tamu mencoba mengulas pesanan yang sebenarnya sudah diulas di server.

27. **ETA `preorder` & Tanggal Slot `scheduled` Rusak di Riwayat/Tracking + Foto Item `/pesanan` Jatuh ke Stock Photo Unsplash**
    - **Lokasi:** `orderHelper.ts:482-504`, `useOrdersHistory.ts:89-90, 131-144`, `adminOrderHelpers.ts:89-102`, `OrderOngoingCard.vue:155`, `OrderHistoryCard.vue:64` vs `orders.repository.ts:1749-1779`
    - **Dampak:** Pre-order H-2 tampil seolah *"estimasi 20-35 menit"*, jadwal besok tampil tanpa tanggal, dan semua menu di `/pesanan` menampilkan foto kopi Unsplash yang sama karena `enrichOrderDetails` backend tidak menyertakan `products.imagePath`.

28. **`cancellationReason` Non-Expired & `completionNotes` Tak Ditampilkan + Risiko `hydrateStoredV2Order` Timpa Status Server**
    - **Lokasi:** `TrackingStatusCard.vue:191-239, 275-286`, `OrderHistoryCard.vue:35-59`, `orderHelper.ts:548-577`
    - **Dampak:** Pelanggan tidak melihat alasan pembatalan maupun catatan kurir saat selesai; sisa storage lama dapat me-regress status server ke `awaiting_payment`.

29. **Fitur Mati "Catatan Pesanan Default" (`defaultSugarLevel`/`defaultIceLevel`) di `/akun` + Klaim Voucher Kadaluwarsa & Sheet Kustomisasi Tak Tervalidasi di `PromoDetailView.vue`**
    - **Lokasi:** `AccountView.vue:116-131, 177-190, 435-452, 752-833` & `guestProfile.ts:12-13, 26-27, 102-122`; `PromoDetailView.vue:164-172, 319-326, 394-485, 641-720, 851-891`
    - **Dampak:** Pengaturan gula/es default di `/akun` tidak pernah dibaca halaman menu mana pun; sementara di `PromoDetailView`, tamu bisa mengklaim kode kadaluwarsa, memilih add-on nonaktif/salah varian, melompati opsi wajib, dan mengetik catatan >200 char.

30. **Janji Web Push "Status Pesanan" di `/notifikasi` Belum Didukung Backend + Hardcode Kode Metode Lama di Tracking/Invoice/Orders/Admin/Kurir**
    - **Lokasi:** `NotificationsView.vue:210-212` vs `notifications.service.ts:386-397` (Web Push hanya untuk `admin`/`courier`, tidak pernah `guest_order`); serta hardcode `'bank_transfer'`/`'cash'`/`'cafe_courier'`/`'gosend_estimate'` di `useTrackingOrder.ts:212-213, 348-353`, `InvoiceView.vue:238, 243`, `TrackingOrderSummaryCard.vue:37`, `OrderOngoingCard.vue:101, 189, 216`, `adminOrderHelpers.ts:58-65, 80-87, 269, 294`, `AdminOrderDetailBillingCard.vue:66`, `CourierActiveOrderCard.vue:235`.

---

### C. Temuan [SEDANG] (18) — Ringkasan Berbukti

1. **Penggunaan Masif Kelas Tailwind v4 di Proyek Tailwind v3.4.17** (`frontend/package.json:32`, `tailwind.config.js`): `shadow-2xs`, `shadow-xs`, `backdrop-blur-2xs`, `backdrop-blur-xs`, `h-18 w-18` (`PromoDetailView.vue:743,747`), `pl-4.5` (`OrderOngoingCard.vue:76,81`), `active:scale-98` (`ProfileQuickDrawer.vue:263`), dan `animate-in` (`ShareMenuDrawer.vue:307`) tidak menghasilkan CSS di Tailwind v3 -> menghilangkan bayangan, backdrop blur `BottomSheet`, indent slot, dan mengecilkan kotak fallback produk ke `24×24px`.
2. **Stale `serverPromoEvaluation` & Race Awal `fetchPublicPaymentMethods`:** `useCheckoutPromosAndExitIntent.ts:124-155` tidak me-reset `serverPromoEvaluation = null` saat error; `CheckoutView.vue:152-175` memanggil `/payment-methods` tanpa `shippingCode` pada mount awal; `getDeliveryPromoBadge` (`useCheckoutPromosAndExitIntent.ts:237-253`) masih pakai tarif legacy bukan quote dinamis.
3. **Hardcode Kode Lama & Nama/Alamat Cabang:** `'cafe_courier'` / `'gosend_estimate'` / `'gopay_qris'` / `'Sangray Soreang'` / `'Jl. Sukaramai No. 111'` masih keras di `useCheckoutDeliveryAndSlots.ts`, `useCheckoutSubmit.ts`, `CheckoutView.vue`, `InvoiceView.vue:421,502,653,876`, `TrackingView.vue:184`, `PromoView.vue:881`, `VoucherDetailSheet.vue:263`, `AddressMapSheet.vue:278,429,554`.
4. **`PaymentView` Instruksi & Unduh QR & `Number`/`bigint`:** `instructions.instruction` dari `payments.module.ts:252,263` tak diteruskan ke kartu; `PaymentBankTransferCard.vue:127-179` tak punya empty-state jika rekening kosong; `PaymentQrisCard.vue:27-38` klaim *"berhasil diunduh"* pada URL cross-origin; aritmetika uang campuran `Number`/`bigint` di `CheckoutPaymentSummarySection.vue:277`, `useCheckoutPromosAndExitIntent.ts`, & `PaymentView.vue:574`.
5. **Pre-Order Kebocoran & `FloatingOrderBar`:** `PreorderView.vue` jujur disembunyikan, tapi katalog masih meloloskan produk `isPreorder` & `App.vue:43` masih mendaftarkan `'preorder'` di `V2_FLOATING_CART_ROUTE_NAMES`; `FloatingOrderBar` (`App.vue:52-133`) hanya menampilkan `activeOrders[0]` tanpa badge counter, tampil redundan di `/pesanan`, tak auto-sync di Beranda/Menu, dan linknya tidak membawa `?t=token`.
6. **Edge Case Cross-Midnight & Clipboard & Guard Reorder:** `OutletDrawer.vue:188-193` tulis *"Hari ini Libur"* saat carry-over buka dari hari kemarin; `ShareMenuDrawer.vue:55-69`, `useOrdersHistory.ts:519`, `useTrackingOrder.ts:304`, `InvoiceView.vue:129` pakai `clipboard.writeText` tanpa penanganan error / cleanup timer; Reorder tanpa guard double-click `isReordering`.
7. **`OrderOngoingCard` Tanpa `item.note` & Tab Riwayat Tanpa Empty State:** `OrderOngoingCard.vue:161-173` & `OrdersView.vue:233-258`.
8. **Format Cetak `print:block` Terpotong & Tombol Share Invoice Saat Error:** `TrackingView.vue:182-214`, `InvoiceView.vue:337-344, 874-910` (varian, addon, catatan, ongkir, diskon tak ikut tercetak; tombol Share di header Invoice aktif saat `invoiceData === null`).
9. **Copy `"email konfirmasi"` & Placeholder `"SNG-88219"`:** `TrackingSearchForm.vue:37, 57` bertentangan dengan keputusan tanpa email & format backend `SG-YYYYMMDD-XXXXXX`.
10. **Promo Tanpa Error/Loading State & Refetch Berulang:** `PromoView.vue:108-135, 303, 467, 832-847` & `handleOrderCombo` (`:366-376`) tidak memblokir add-on wajib yang habis.
11. **Inkonsistensi `/akun` & `NotificationsView`:** `AccountView.vue:84-102` pakai timezone lokal bukan WIB, tidak subscribe event operational update; `stores/notifications.ts:148-151` pakai `Promise.all` yang menggagalkan seluruh inbox bila `/guest-orders` gagal; `NotificationsView.vue:154-285` tanpa panduan status `denied`, tanpa tombol retry, dan tab tanpa `role="tablist"`.
12. **Bug Primitif UI Bersama:** `DatePickerField.vue:73, 141, 355-360` (duplikasi `id="dp-time-input"`, timezone browser bukan WIB); `NumericField.vue:46-54, 66-79` (sanitasi desimal & titik pada `number`); `TimePickerField.vue:41, 145-228` (kehilangan menit non-kelipatan-5 seperti `:59` & tanpa `focus-visible:ring`/`aria-pressed`); `ToastContainer.vue:52, 59, 90, 101` (error pakai `role="status"` bukan `role="alert"`, tombol tutup `24×24px`, bare `transition`); `PromoDetailView.vue:518` (`router.back()` tanpa fallback).
13. **6 Komponen Masih Memakai `vaul-vue` Mentah Alih-Alih `BottomSheet.vue`:** `OutletDrawer.vue`, `MenuFilterDrawer.vue`, `ShareMenuDrawer.vue`, & 4 drawer di `AccountView.vue:531-833`.
14. **Pelanggaran A11y & Anti-AI-Slop (Vercel Web Interface Guidelines):**
    - *Nested interactive controls* (`<div role="button|link">` membungkus `<button>`): `HomeView.vue:541-589, 769-851`, `MenuView.vue:88-134`, `MenuProductSection.vue:52-230`, `PromoView.vue:585-827`.
    - `<div role="button">` tanpa `<button>` / `@keydown.space`: `ProfileQuickDrawer.vue:163-256`.
    - `<img>` tanpa `width`/`height` atau fallback `v-if`: `HomeView.vue:782-788`, `MenuProductSection.vue:64-69, 157-162`, `ProductHeroInfoSection.vue:15-22`, `ShareMenuDrawer.vue:161-165`, `PaymentBankTransferCard.vue:207-211`, `OrderOngoingCard.vue:154-158`, `OrderHistoryCard.vue:63-67`.
    - `outline-none` tanpa focus ring jelas & `sr-only` tanpa `focus-within:ring-2`: `QuickCartDrawer.vue:100`, `AddressMapSheet.vue:393`, `CheckoutPromoSheet.vue:59`, `ProductCustomizationSection.vue:211-240`, `AccountView.vue:783-802`, `OutletDrawer`/`MenuFilterDrawer`/`ShareMenuDrawer`.
    - Input tanpa `<label>`/`aria-label`: `MenuFilterBar.vue:52-59`, `ProductCustomizationSection.vue:286-293`, `CheckoutPromoSheet.vue:54-60`, `AddressMapSheet.vue:473-479`.
    - Bare `transition` & animasi layout `width`: `HomeBannerCarousel.vue:331-333` (`transition: width`), `QuickCartDrawer`, `FloatingCartBar`, `CheckoutFulfillmentSection`, `CheckoutCartUpsellSection`, `CheckoutScheduleSheet`, `ProductDetailView`, `MenuFilterDrawer`, `MenuProductSection`, `ShareMenuDrawer`, `InvoiceView`, `ProfileQuickDrawer`, `ToastContainer`.

*(Catatan: 4 sub-butir detail Sedang diringkas ke dalam 14 kelompok di atas agar padat dan jelas; seluruh lokasi `file:baris` spesifik tetap terpelihara lengkap.)*

---

### D. Temuan [RENDAH] (10)

1. `useMenuCatalog.ts:554-567`: dead code `defaultVariant`/`variantAdjustment` + konflik filter `< 30rb` vs `< 25rb` (`:394`).
2. `AppHeader.vue:16-20`, `FloatingCartBar.vue:12,19`, `CheckoutFulfillmentSection.vue:26-39`, `CheckoutPaymentSheet.vue:13-17`: prop legacy/mati yang tidak dirender.
3. Duplikasi helper `toSafeBigInt`, format `Rp toLocaleString('id-ID')`, dan CSS `.no-scrollbar` (sudah ada di `style.css:52-58`).
4. `QuickCartDrawer.vue:227`: tidak membaca return `{ clamped }` dari `cartStore.updateQuantity` (silent clamp maks 50 tanpa toast).
5. `CheckoutScheduleSheet.vue:135` & `useCheckoutDeliveryAndSlots.ts:341`: teks `"Kirim Sekarang"` / `"slot pengantaran"` belum adaptif ke `pickup`; `useCheckoutSubmit.ts:520-526` selalu tampilkan toast `success` meski total server naik.
6. `useTrackingOrder.ts:594`: lupa me-watch `route.query.orderNumber`; `:52` & `useOrdersHistory.ts:92` masih menyimpan status sintetis `'payment_expired'`.
7. `OrderOngoingCard.vue:220`: label `"Diskon Kupon"` kurang tepat untuk promo non-kupon; `select-none` di root `TrackingView`/`OrdersView`/`InvoiceView` menghalangi blok teks; `CourierActiveOrderCard.vue:157-274` memanggil `parseOrderNoteAndCod` 7× per kartu.
8. `tabular-nums` terlewat pada beberapa badge waktu/nomor/harga minor (`ProductHeroInfoSection`, `MenuFilterDrawer`, `CheckoutFulfillmentSection:147`, `PaymentView:975`, `TrackingStatusCard`, `TrackingOrderSummaryCard`, `OrderOngoingCard`, `OrderHistoryCard`, `InvoiceView`, `ProfileQuickDrawer:146`, `AccountView:254,400`).
9. `DEFAULT_V2_PROMOS` & `DEFAULT_V2_HOME_BANNERS` (`promoStorage.ts:129-272`) dead seed dengan kode lama `'gopay_qris'`/`'Kurir Kafe'`; `PaymentView.vue:72-76, 280-335` masih menyimpan `buildDemoOrder` dev-only.
10. `sw-push.js:31` cek URL belum tolak `//...`; `router/index.ts:222-224` belum redirect `/track/:id` ke `/tracking/:id`; `BottomSheet.vue:38` default belum sertakan `env(safe-area-inset-bottom)`; `BottomNav.vue:25` label internal `"v2"`; `VoucherDetailSheet.vue:299` tak re-validasi kadaluwarsa saat klik pakai.

---

## 5. Hal yang Terverifikasi `OK` (Anti-False-Positive)
- **Nol `transition-all`** dan **nol `<input type="number" | "time" | "date">`** di seluruh halaman sisi pelanggan (`NumericField`, `TimePickerField`, & `DatePickerField` konsisten dipakai).
- **Jam buka WIB (`Asia/Jakarta`) & katalog API nyata** berjalan di Beranda, Menu, dan Detail Produk tanpa data produk/banner/promo palsu (kecuali bug label di `OutletDrawer:188` & timezone lokal di `AccountView:90` / `DatePickerField:73`).
- **`NotFoundView.vue`** & guard `router/index.ts` aman terhadap akses tamu.
- **Polling & cleanup (`AbortController`, `visibilityState`, `onUnmounted`)** di Tracking & Pesanan sudah bersih; `parseOrderNoteAndCod` konsisten lintas Tracking/Invoice/Admin/Kurir.

---

## 6. Usulan Rencana Perbaikan Bertahap (Phase-Gating — Menunggu Persetujuan User)

Mengikuti aturan *Context Window Guard* (`<= 3–4` file per sesi), temuan dibagi ke dalam sub-batch bertahap:

| Batch | Fokus Perbaikan | Perkiraan Berkas |
|---|---|---|
| **1A** | **Profil WA `+62` wajib + hapus `email` & fitur mati gula/es + Bar `Patokan / Catatan untuk Kurir`** | `CheckoutReceiverSheet.vue`, `AccountView.vue`, `guestProfile.ts`, `CheckoutFulfillmentSection.vue` |
| **1B** | **Catatan per Item (tombol & BottomSheet Checkout) + Catatan Pesanan (`customerNote` aman tag COD) + fix Exit-Intent** | `CheckoutCartUpsellSection.vue`, `CheckoutView.vue`, `CheckoutPaymentSummarySection.vue`, `useCheckoutPromosAndExitIntent.ts`, `useCheckoutSubmit.ts` *(pecah 2 sub-langkah bila >4 file)* |
| **1C** | **Fix Jadwal Pickup + hapus guard legacy `deliveryOps` + `Idempotency-Key` COD + tampilkan `queueInfo` & ETA + PO timing** | `useCheckoutSubmit.ts`, `src/modules/orders/orders.dto.ts`, `useCheckoutDeliveryAndSlots.ts`, `CheckoutFulfillmentSection.vue` |
| **2A** | **Fix `/pembayaran/:id` (`requiresProof`, konflik expired vs re-upload, silent refresh guard, instruksi, rekening kosong)** | `PaymentView.vue`, `PaymentBankTransferCard.vue`, `PaymentQrisCard.vue` |
| **2B** | **Sinkronisasi Promo ADR-013 & evaluasi stale promo** | `promoStorage.ts`, `VoucherDetailSheet.vue`, `useCheckoutPromosAndExitIntent.ts` |
| **3A** | **Fix Reorder `addonOptionId`, `deliveryDiscount` & `item.note` di `/pesanan`, empty state Riwayat, & `imagePath` backend** | `src/modules/orders/orders.repository.ts`, `useOrdersHistory.ts`, `useTrackingOrder.ts`, `OrderOngoingCard.vue`, `OrdersView.vue` |
| **3B** | **Fix `InvoiceView` (cancelled/expired/refunded/COD + Share guard + print) & `Tracking` (`customerNote` pickup, `cancellationReason`, `completionNotes`, WA CS, sync `/review`)** | `InvoiceView.vue`, `TrackingOrderSummaryCard.vue`, `TrackingStatusCard.vue`, `useTrackingOrder.ts` |
| **4A** | **QR nyata di `ShareMenuDrawer`, fix `useProductDetail` (`editCartItemId`, `statusCode`, `currentCategory`, batas 50), & `HomeBannerCarousel` (`imageUrl`) + alamat dinamis Beranda** | `ShareMenuDrawer.vue`, `useProductDetail.ts`, `ProductDetailView.vue`, `HomeBannerCarousel.vue`, `HomeView.vue` |
| **4B** | **Fix `MenuFilterDrawer`, chip `Terlaris`, sinkron `FulfillmentSwitcher`, & `PromoDetailView` relasi `/banners/:slug`** | `MenuFilterDrawer.vue`, `useMenuCatalog.ts`, `PromoDetailView.vue`, `promoStorage.ts` *(backend bila tambah `isBestSeller`)* |
| **5** | **Kompatibilitas Tailwind v3.4.17, Primitif UI, `FloatingOrderBar`, `/notifikasi`, & A11y Polish** | `tailwind.config.js`, `DatePickerField.vue`, `NumericField.vue`, `TimePickerField.vue`, `ToastContainer.vue`, `App.vue`, `FloatingOrderBar.vue`, `NotificationsView.vue`, `stores/notifications.ts` |

---

## Handoff yang Dibuat / Diperbarui
- Menutup status `docs/handoff/113-asisten-to-inspektur-customer-full-audit.md` menjadi `done` (hasil audit tercatat di laporan ini).
- Tiket eksekusi ke `role-frontend` / `role-backend` akan diterbitkan setelah user menentukan batch awal yang disetujui untuk dieksekusi.

## Rangkuman Sesi
Seluruh sisi pelanggan (13 rute publik, komponen checkout, pembayaran, lacak, riwayat, invoice, promo, akun tamu, notifikasi, dan primitif UI) selesai diaudit 100% dalam mode read-only. Terdapat 10 temuan kritis dan 20 temuan tinggi beserta rencana Phase-Gating 5 batch yang siap disetujui user sebelum perbaikan kode dimulai.
