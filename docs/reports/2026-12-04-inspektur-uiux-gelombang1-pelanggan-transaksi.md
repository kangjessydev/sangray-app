# Laporan Audit Gelombang 1 — Alur Belanja & Transaksi Pelanggan

- **Tanggal:** 2026-12-04
- **Peran:** `role-inspektur` + `role-uiux`
- **Mode:** Audit-Only (Read-Only, tanpa perubahan kode)
- **Cakupan (8 halaman):** `/`, `/menu`, `/menu/:slug`, `/checkout`, `/pembayaran/:id`, `/pesanan`, `/tracking/:id?`, `/invoice/:id?`
- **Ringkasan Temuan:** **1 P0 (Kritis)**, **10 P1 (Tinggi)**, **9 P2 (Sedang)**, **4 P3 (Minor)** — Total **24 temuan terverifikasi**.

---

## Ringkasan Status per Halaman

| No | Halaman | Status | Ringkasan Utama |
|---|---|---|---|
| 1 | `/` (`HomeView.vue`) | **Perlu Perbaikan** | `poBatchId` hilang saat quick-add PO (`P1`), inkonsistensi microcopy tutup & `FloatingCartBar` (`P2`/`P3`), `HomeBannerCarousel` tanpa throttle `focus` (`P3`). |
| 2 | `/menu` (`MenuView.vue`) | **Perlu Perbaikan** | Konflik segregasi keranjang (PO vs Reguler) diam-diam redirect tanpa penjelasan (`P2`), inkonsistensi microcopy tutup & `FloatingCartBar` (`P2`/`P3`). |
| 3 | `/menu/:slug` (`ProductDetailView.vue`) | **Perlu Perbaikan** | Tidak ada indikator status kafe buka/tutup (`P2`), label CTA salah saat semua varian habis (`P2`), sticky bottom bar sempit di `<= 360px` & tombol minus tanpa state disabled (`P2`). |
| 4 | `/checkout` (`CheckoutView.vue`) | **Perlu Perbaikan (Kritis)** | Bug `P0` memblokir checkout Pre-Order saat kafe tutup; bug countdown buka kafe (`P1`); copy/aksi `CheckoutStoreStatusSheet` kontradiktif saat `allowScheduled = false` (`P1`); sisa dummy rekening & `codEnabled: true` melanggar ADR-017 (`P1`); fallback kurir hardcoded & alasan kurir offline tersembunyi (`P1`); dead-end baris jadwal saat `allowScheduled = false` (`P2`). |
| 5 | `/pembayaran/:id` (`PaymentView.vue`) | **Perlu Perbaikan** | Alur lampirkan bukti susulan QRIS butuh 2 klik & mengizinkan submit kosong (`P1`), SSE tanpa fallback polling & duplikasi fetch/refetch instruksi (`P2`), `select-none` & tombol back/overflow mobile (`P3`). |
| 6 | `/pesanan` (`OrdersView.vue` + `BottomNav.vue`) | **Perlu Perbaikan** | Badge Tab `Pesanan` di `BottomNav.vue` tidak sinkron dengan Tab `Berjalan` (`P1`), reorder menghilangkan `poBatchId` (`P2`), copy QRIS tanpa bukti (`P2`). |
| 7 | `/tracking/:id?` (`TrackingView.vue`) | **Perlu Perbaikan** | `TrackingStatusCard` mengecek `paymentProofUrl` (yang dikosongkan backend untuk base64) alih-alih `hasPaymentProof` (`P1`), pill jadwal `scheduledSlotLabel` dead UI (`P2`), reorder menghilangkan `poBatchId` (`P2`). |
| 8 | `/invoice/:id?` (`InvoiceView.vue`) | **Perlu Perbaikan** | Pelanggaran ADR-017: kondisi `\|\| payStatusLower === 'unpaid'` membocorkan copy tunai/COD (`P1`), token lacak 64 karakter terpotong/overlap di PDF 80mm (`P1`), `InvoicePrintTemplate` belum sinkron status `DICEK KASIR`/`KEDALUWARSA` (`P2`). |

---

## Daftar Temuan Terverifikasi

### [P0 — Kritis]

#### 1. Checkout item Pre-Order terkunci permanen di tombol CTA saat kafe tutup & `allowScheduled = false`
- **Halaman & Lokasi:** `/checkout` — `frontend/src/views/CheckoutView.vue:296, 949` vs `frontend/src/composables/useCheckoutSubmit.ts:313-314`
- **Bukti Kode:** `useCheckoutSubmit.ts:313-314` sengaja mengecualikan item Pre-Order dari blokir kafe tutup (`if (!isStoreOpenNow.value && !isScheduledReady && !hasPreorderItem)`). Namun `CheckoutView.vue:296` hanya menghitung `canCheckoutNow = computed(() => isStoreOpenNow.value || isScheduledReady.value)` tanpa `hasPreorderItem`, lalu baris `949` menonaktifkan CTA dengan `(!viewCanCheckoutNow && !viewAllowScheduled)` dan menampilkan label `"Kafe Tutup"`.
- **Dampak & Rekomendasi:** Pelanggan Pre-Order di luar jam buka kafe saat `allowScheduled = false` tidak bisa menekan tombol checkout sama sekali. Sertakan `hasPreorderItem` pada `canCheckoutNow` dan penentuan `ctaLabel`.

---

### [P1 — Tinggi]

#### 2. Countdown buka kafe di `/checkout` meleset hingga 59 detik, ter-reset tiap menit, & berisiko gagal membuka kunci CTA
- **Halaman & Lokasi:** `/checkout` — `frontend/src/views/CheckoutView.vue:455-479` & `frontend/src/composables/useCheckoutDeliveryAndSlots.ts:174-176, 198-203, 217-239`
- **Bukti Kode:** `minutesUntilOpenToday` hanya menghitung selisih menit tanpa detik, `nowTick` diperbarui tiap 60 detik, dan `CheckoutView.vue:463` mengisi `closedCountdownSeconds.value = minsLeft * 60` sehingga countdown meleset dan ter-reset tiap menit. Saat menyentuh `0` (`baris 466-473`), kode hanya memanggil `fetchOperationalSettingsFromApi()` tanpa `fetchDeliverySlotsFromApi()`, padahal `isStoreOpenNow` memprioritaskan `serverDeliverySlots.value.storeStatus.isOpen`.
- **Dampak & Rekomendasi:** Countdown tidak akurat/lompat-lompat dan CTA berisiko tetap terkunci `"Kafe Tutup"` saat jam buka tiba. Hitung sisa detik aktual terhadap epoch jam buka WIB (`targetOpenMs - Date.now()`) dan panggil `fetchDeliverySlotsFromApi()` saat timer menyentuh `0`.

#### 3. Copy & tombol aksi `CheckoutStoreStatusSheet` kontradiktif saat `allowScheduledOrders = false`
- **Halaman & Lokasi:** `/checkout` — `frontend/src/components/checkout/CheckoutStoreStatusSheet.vue:42-75` & `frontend/src/views/CheckoutView.vue:1039-1051`
- **Bukti Kode:** Saat kafe tutup dan `allowScheduled = false`, `sheetBody` menulis `"Belum ada slot jadwal yang tersedia saat ini."` (menyiratkan slot penuh). Pada mode `just_opened`, sheet selalu menawarkan *"Mau langsung diproses sekarang atau tetap sesuai jadwal?"* dan tombol *"Tetap sesuai jadwal"* meski `allowScheduled = false`.
- **Dampak & Rekomendasi:** Pelanggan ditawari fitur terjadwal yang nonaktif. Teruskan prop `allowScheduled` ke `CheckoutStoreStatusSheet.vue`; sembunyikan opsi/copy jadwal saat `!allowScheduled` dan tampilkan pesan tutup yang jujur.

#### 4. Data dummy nomor rekening & default `codEnabled: true` masih tersisa di `DEFAULT_PAYMENT_SETTINGS` (ADR-017)
- **Halaman & Lokasi:** `/checkout` — `frontend/src/utils/operationalStorage.ts:191-199, 926-935` & `frontend/src/composables/useCheckoutSubmit.ts:151-220`
- **Bukti Kode:** `operationalStorage.ts:191-199` masih menyimpan `bankAccountNumber: '7750-1234-56'`, `bankAccountHolder: 'Sangray Cafe Indonesia'`, dan `codEnabled: true`. Fallback lokal di `useCheckoutSubmit.ts:206-219` masih mengizinkan `cash` bila `fetchPublicPaymentMethods` gagal/belum selesai.
- **Dampak & Rekomendasi:** Melanggar kebijakan Full Cashless ADR-017 dan berisiko memunculkan rekening fiktif. Ubah default `codEnabled: false` dan kosongkan default rekening bank (`''`).

#### 5. Fallback layanan kirim hardcoded sebelum pin peta & alasan kurir offline (3-Layer Courier Gate ADR-017) tersembunyi
- **Halaman & Lokasi:** `/checkout` — `frontend/src/components/checkout/CheckoutFulfillmentSection.vue:96-135, 428-431`
- **Bukti Kode:** Sebelum pin peta diatur (`!hasDeliveryPin && isDeliveryActive`), daftar kurir dibentuk hardcoded dari `deliveryOps` lokal (bukan `publicShippingMethods`): saat kurir offline, kartu Kurir Kafe hilang total tanpa alasan offline, dan GoSend bisa tampil jika cache lokal belum sinkron. Setelah pin dipasang, alasan `method.reason` tersembunyi di tooltip ikon `?` pada kartu `opacity-60` (hanya tampil `'Tidak tersedia'`).
- **Dampak & Rekomendasi:** Pelanggan tidak melihat alasan kurir offline sesuai ADR-017. Gunakan `publicShippingMethods` untuk daftar awal dan tampilkan `method.reason` secara inline saat `!method.available`.

#### 6. Properti `poBatchId` hilang saat quick-add produk dari Beranda
- **Halaman & Lokasi:** `/` — `frontend/src/views/HomeView.vue:407-420` vs `frontend/src/stores/cart.ts:159-160`
- **Bukti Kode:** `handleAddProduct` di `HomeView.vue:407-420` menyusun `CartItem` tanpa `poBatchId: product.poBatchId ?? null`, padahal `cartStore.canAddItem` memakainya untuk memblokir pencampuran dua batch Pre-Order berbeda.
- **Dampak & Rekomendasi:** Dua item Pre-Order tanpa varian dari batch berbeda dapat tercampur dari Beranda. Tambahkan `poBatchId: product.poBatchId ?? null` di `HomeView.vue`.

#### 7. Preview & status bukti pembayaran di `TrackingStatusCard` selalu dianggap kosong untuk unggahan nyata
- **Halaman & Lokasi:** `/tracking/:id` — `frontend/src/components/tracking/TrackingStatusCard.vue:121-123, 429, 471` (terkait `src/modules/orders/orders.repository.ts:569-596, 2330`)
- **Bukti Kode:** Backend `toGuestOrderDto` sengaja mengosongkan `paymentProofUrl: null` untuk unggahan base64 dan mengirim `hasPaymentProof: Boolean(safeOrder.paymentProofUrl)`. `TrackingStatusCard.vue` hanya mengecek `orderData?.paymentProofUrl` pada headline, blok preview, dan label tombol.
- **Dampak & Rekomendasi:** Pelanggan yang sudah mengunggah foto bukti tetap melihat tombol *"Lampirkan Bukti"* (bukan *"Ganti Bukti"*) dan tanpa indikator bukti tersimpan. Cek `Boolean(orderData?.hasPaymentProof || orderData?.paymentProofUrl)` dan tampilkan badge indikator saat `hasPaymentProof && !paymentProofUrl`.

#### 8. Alur "Lampirkan Bukti" susulan QRIS terputus (2 klik) & mengizinkan submit ulang kosong (`paymentProofUrl: null`)
- **Halaman & Lokasi:** `/pembayaran/:id` & `/tracking/:id` — `frontend/src/views/PaymentView.vue:245-265, 515-522, 875-887, 1313, 1379, 1498-1521` & `frontend/src/composables/useTrackingOrder.ts:536-554`
- **Bukti Kode:** `goToReuploadProof()` mengarahkan ke `/pembayaran/:id` tanpa parameter intent sehingga muncul kartu status keliru (*"Bukti pembayaran diterima"* + *"Ganti Bukti"*). Setelah dibuka, tombol *"Kirim Ulang Bukti Pembayaran"* (`line 1505`) dan `handleSubmitPayment()` (`line 875`) hanya memvalidasi foto jika `resolvedRequiresProof === true`, bukan saat `isReuploadingProof === true`.
- **Dampak & Rekomendasi:** Pelanggan harus klik 2x dan bisa mengirim ulang `{ paymentProofUrl: null }` berulang kali (memicu notifikasi kasir duplikat). Kirim query `?mode=attach-proof`, bedakan copy dengan `hasPaymentProof`, dan wajibkan `Boolean(proofPreviewUrl)` saat `isReuploadingProof === true`.

#### 9. Pelanggaran ADR-017: Pesanan non-tunai berstatus `paymentStatus: 'unpaid'` menampilkan copy "Bayar tunai ke kurir/kasir"
- **Halaman & Lokasi:** `/invoice/:id` — `frontend/src/views/InvoiceView.vue:208-218`
- **Bukti Kode:** Cabang `if (methodCodeLower.value === 'cash' || methodCodeLower.value === 'cash_pickup' || payStatusLower.value === 'unpaid')` menampilkan ikon centang hijau dengan subtitle *"Bayar tunai ke kurir saat pesanan tiba"* / *"Bayar tunai di kasir saat pengambilan"*.
- **Dampak & Rekomendasi:** Pesanan QRIS/Transfer yang belum lunas di luar `awaiting_payment` menampilkan instruksi bayar tunai. Hapus `|| payStatusLower.value === 'unpaid'` dari cabang tunai (pertahankan `cash`/`cash_pickup` hanya untuk histori lama).

#### 10. Badge Tab "Pesanan" di `BottomNav.vue` tidak sinkron dengan Tab "Berjalan" di `OrdersView.vue`
- **Halaman & Lokasi:** `/pesanan` & Navigasi Bawah — `frontend/src/components/BottomNav.vue:5, 12-14` vs `frontend/src/composables/useOrdersHistory.ts:105, 607-623` & `frontend/src/utils/orderReviewStorage.ts:23-30, 120-131`
- **Bukti Kode:** `BottomNav.vue` menghitung `getActivePaidOrders().length` yang mengecualikan `awaiting_payment` belum bayar, sedangkan tab `Berjalan (N)` di `OrdersView.vue` menyertakan seluruh `ONGOING_STATUSES` termasuk `awaiting_payment`.
- **Dampak & Rekomendasi:** Pelanggan yang keluar dari `/pembayaran/:id` sebelum bayar melihat badge `0` di `BottomNav` sementara tab `Berjalan (1)` menghitung mundur tagihan aktif. Samakan sumber hitungan `BottomNav` dengan daftar ongoing.

#### 11. Token lacak 64 karakter terpotong & menabrak label pada PDF struk thermal 80mm
- **Halaman & Lokasi:** `/invoice/:id` — `frontend/src/utils/receiptPdf.ts:162-171, 207-209, 214` (terkait `src/modules/orders/orders.repository.ts:1214`)
- **Bukti Kode:** `orders.repository.ts:1214` menghasilkan token hex 64 karakter, lalu `receiptPdf.ts:208` merendernya memakai `addKeyValueRow('Token Lacak', params.activeToken, { monoRight: true })` tanpa text wrapping pada lebar `70mm` (Courier 8pt 64 char ~108mm). Hal serupa rawan pada baris `Pemesan` jika panjang.
- **Dampak & Rekomendasi:** Token lacak pada PDF struk terpotong/overlap dan tidak bisa dipakai melacak di perangkat lain. Render memakai `addLabeledBlock(...)` agar ter-wrap rapi, dan tambahkan `break-all` pada `InvoicePrintTemplate.vue:70`.

---

### [P2 — Sedang]

#### 12. `/menu/:slug` tanpa indikator status kafe buka/tutup & inkonsistensi microcopy tutup di `/` dan `/menu`
- **Halaman & Lokasi:** `/menu/:slug` (`frontend/src/views/ProductDetailView.vue:57-97`), `/` (`frontend/src/views/HomeView.vue:470-474, 560-586`), `/menu` (`frontend/src/composables/useMenuCatalog.ts:635-639`)
- **Bukti Kode:** `ProductDetailView.vue` tidak menampilkan status kafe buka/tutup. Di `/`, kartu Ambil Sendiri tetap menulis `Siap ±15 mnt` + `Pesan` saat tutup, dan `FloatingCartBar` tetap menulis `Siap Checkout`.
- **Dampak & Rekomendasi:** Pelanggan dari tautan langsung `/menu/:slug` baru tahu kafe tutup di `/checkout`. Tambahkan pill status toko di `/menu/:slug` dan sesuaikan label saat tutup.

#### 13. Dead-end interaction pada baris "Waktu Pemenuhan" di `/checkout` saat `allowScheduled = false`
- **Halaman & Lokasi:** `/checkout` — `frontend/src/components/checkout/CheckoutFulfillmentSection.vue:331-355`
- **Bukti Kode:** Baris `"Kirim Langsung"` / `"Siapkan Sekarang"` selalu menjadi tombol dengan `ChevronRight` meski `allowScheduled = false`, sehingga mengetuknya hanya membuka sheet dengan tab jadwal yang disabled.
- **Dampak & Rekomendasi:** Memicu tap sia-sia. Teruskan prop `allowScheduled`; jadikan baris info statis tanpa `ChevronRight` saat `false`.

#### 14. Label tombol CTA `/menu/:slug` tetap `+ Tambah Pesanan` meski semua varian habis
- **Halaman & Lokasi:** `/menu/:slug` — `frontend/src/views/ProductDetailView.vue:190-214` & `frontend/src/composables/useProductDetail.ts:391-398`
- **Bukti Kode:** Jika produk aktif namun seluruh varian `isAvailable === false`, tombol disabled tetapi kondisi template jatuh ke `v-else` (`+ Tambah Pesanan Rp ...`).
- **Dampak & Rekomendasi:** Pelanggan tidak tahu alasan tombol tidak bisa diklik. Tambahkan kondisi `Varian Sedang Habis` saat varian ada namun `selectedVariantId` kosong.

#### 15. Sticky bottom bar `/menu/:slug` sempit di layar `<= 360px` & tombol `Minus` tanpa state disabled
- **Halaman & Lokasi:** `/menu/:slug` — `frontend/src/views/ProductDetailView.vue:166-215`
- **Bukti Kode:** Tombol CTA tidak memiliki `px-*` maupun `whitespace-nowrap`/`truncate` sehingga rawan membungkus 2 baris di layar 320–360px, dan tombol `Minus` tidak memiliki `:disabled="quantity <= 1"`.
- **Dampak & Rekomendasi:** Layout bawah terasa sesak di ponsel kecil dan tombol minus tampak aktif di angka 1. Tambahkan `px-3.5 whitespace-nowrap`, ringkas copy CTA, dan tambahkan `:disabled="quantity <= 1"`.

#### 16. Konflik segregasi keranjang (PO vs Reguler) di `/menu` diam-diam redirect tanpa penjelasan
- **Halaman & Lokasi:** `/menu` — `frontend/src/composables/useMenuCatalog.ts:684-688` vs `frontend/src/views/HomeView.vue:422-428`
- **Bukti Kode:** Klik `+` pada item tanpa opsi yang bentrok keranjang di `/menu` langsung `router.push('/menu/' + product.slug)` tanpa modal konfirmasi, berbeda dari `HomeView.vue`.
- **Dampak & Rekomendasi:** UX inkonsisten dan membingungkan pelanggan. Samakan pola `BottomSheet` konfirmasi segregasi di `MenuView.vue`.

#### 17. SSE `PaymentView.vue` tanpa fallback polling `es.onerror` & memicu fetch ganda termasuk refetch instruksi
- **Halaman & Lokasi:** `/pembayaran/:id` — `frontend/src/views/PaymentView.vue:412-509, 987-1037, 1078-1080`
- **Bukti Kode:** `ensurePaymentStream()` tidak memiliki `es.onerror` fallback polling; `loadOrder({ silent: true })` tidak punya guard in-flight (sehingga `focus` + `visibilitychange` memicu 2 request sekaligus) dan selalu memanggil ulang `fetchInstructionsForOrder()`.
- **Dampak & Rekomendasi:** Status berisiko tidak update jika SSE putus dan terjadi duplikasi request. Tambahkan guard in-flight, skip refetch instruksi bila sudah ada saat `silent`, dan tambahkan `es.onerror` fallback polling.

#### 18. Fitur "Pesan Lagi" di `/pesanan` & `/tracking` menghilangkan `poBatchId` & metadata Pre-Order
- **Halaman & Lokasi:** `/pesanan` & `/tracking/:id` — `frontend/src/composables/useOrdersHistory.ts:830-853` & `frontend/src/composables/useTrackingOrder.ts:661-684`
- **Bukti Kode:** Reorder tidak menyalin `poBatchId`, `preorderLeadDays`, dan `preorderNote`, serta penanganan error `canAddItem()` hanya mengecek `mixing_po_with_regular` (bukan `mixing_po_batches`).
- **Dampak & Rekomendasi:** Mematahkan segregasi batch PO dan promo khusus batch PO. Salin metadata PO seperti di `PaymentView.vue:780-783` dan tambahkan cabang pesan `mixing_po_batches`.

#### 19. Pill jadwal terjadwal di `TrackingStatusCard` tidak pernah tampil untuk data server
- **Halaman & Lokasi:** `/tracking/:id` — `frontend/src/components/tracking/TrackingStatusCard.vue:334-347`
- **Bukti Kode:** Template mengecek `orderData?.deliveryTimingType === 'scheduled' && orderData?.scheduledSlotLabel`, padahal backend mengirim `orderData.delivery?.deliveryTimingType` dan `deliverySlotStart`/`deliverySlotEnd`.
- **Dampak & Rekomendasi:** Pesanan terjadwal sebelum diproses tidak menampilkan jam slotnya. Gunakan helper `getOrderSlotRangeText` / field `delivery` yang benar.

#### 20. Ketidakkonsistenan copy QRIS tanpa bukti & `InvoicePrintTemplate.vue` belum sinkron status
- **Halaman & Lokasi:** `/invoice/:id` & `/pesanan` — `frontend/src/views/InvoiceView.vue:184-191`, `frontend/src/components/invoice/InvoicePrintTemplate.vue:45-51, 156`, & `frontend/src/composables/useOrdersHistory.ts:169`
- **Bukti Kode:** Copy QRIS tetap menyebut *"bukti"* meski QRIS tanpa bukti, dan `InvoicePrintTemplate.vue` belum menangani status `isVerifying` (`DICEK KASIR`) / `isExpired` (`KEDALUWARSA`) serta mengabaikan `paymentMethodSnapshot.name`.
- **Dampak & Rekomendasi:** Copy tidak akurat dan hasil cetak browser berbeda dari kartu struk. Selaraskan copy berbasis `hasPaymentProof` dan samakan logika `InvoicePrintTemplate.vue`.

---

### [P3 — Minor]

#### 21. Inkonsistensi label `FloatingCartBar` antara `/` (`Checkout`) dan `/menu` (`Pesanan`)
- **Halaman & Lokasi:** `/` (`frontend/src/views/HomeView.vue:932`) vs `/menu` (`frontend/src/views/MenuView.vue:223`)
- **Rekomendasi:** Seragamkan label tombol menjadi `Checkout`.

#### 22. Dead props legacy pembayaran di `CheckoutPaymentSheet.vue`
- **Halaman & Lokasi:** `/checkout` — `frontend/src/components/checkout/CheckoutPaymentSheet.vue:14-18` & `frontend/src/views/CheckoutView.vue:1014-1021`
- **Rekomendasi:** Hapus props mati (`qrisEnabled`, `bankTransferEnabled`, `codEnabled`, `isCodAllowed`, `codBlockedReason`).

#### 23. Judul `"Voucher Tersedia"` di `/` memuat promo otomatis & `HomeBannerCarousel` tanpa throttle `focus`
- **Halaman & Lokasi:** `/` — `frontend/src/views/HomeView.vue:251-253, 599` & `frontend/src/components/HomeBannerCarousel.vue:199`
- **Rekomendasi:** Ubah judul menjadi `"Promo & Voucher"` dan tambahkan throttle 15 detik pada listener `focus` di `HomeBannerCarousel.vue`.

#### 24. Polish UX mobile `/pembayaran/:id`: `select-none`, tombol Back hardcoded, & risiko overflow `PaymentExpiredCard`
- **Halaman & Lokasi:** `/pembayaran/:id` — `frontend/src/views/PaymentView.vue:1096, 1103` & `frontend/src/components/payment/PaymentExpiredCard.vue:69`
- **Rekomendasi:** Izinkan `select-text` pada nominal/rekening/nomor pesanan, hormati `history.state?.back` ke `/pesanan`/`/tracking`, dan izinkan wrap pada tombol `PaymentExpiredCard`.
