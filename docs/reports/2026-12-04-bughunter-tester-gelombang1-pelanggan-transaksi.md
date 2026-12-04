# Laporan Cek Ulang `role-bug-hunter` & `role-tester` — Gelombang 1

- **Tanggal:** 2026-12-04
- **Peran:** `role-bug-hunter` + `role-tester`
- **Mode:** Audit-Only (Read-Only, tanpa perubahan kode atau berkas tes)
- **Acuan Bisnis:** Tanpa Pre-Order, Tanpa Pengiriman Terjadwal, Full Cashless (QRIS & Transfer per ADR-017)
- **Cakupan:** 8 halaman Gelombang 1 (`/`, `/menu`, `/menu/:slug`, `/checkout`, `/pembayaran/:id`, `/pesanan`, `/tracking/:id?`, `/invoice/:id?`) + backend `orders`, `payments`, `pricing`
- **Anti-Duplikasi:** Seluruh 24 temuan di [2026-12-04-inspektur-uiux-gelombang1-pelanggan-transaksi.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-12-04-inspektur-uiux-gelombang1-pelanggan-transaksi.md) dilewati agar hanya temuan baru yang dicatat.

---

## Bagian 1 — Temuan BARU `role-bug-hunter` (1 P0, 8 P1, 3 P2)

### [P0 — Kritis]

#### 1. Bypass Kebijakan "Tanpa Pengiriman Terjadwal" & Bypass Blokir Kafe Tutup di Backend `POST /checkout`
- **Lokasi:** `src/modules/orders/orders.repository.ts:795-820` vs `src/modules/operations/operations.module.ts:572, 600, 881`
- **Bukti & Reproduksi:** `GET /operations/delivery-slots` mengembalikan `allowScheduled: false, days: []`, tetapi `OrdersRepository.createGuestOrder()` tidak pernah memeriksa `storeOperations.allowScheduledOrders` sebelum cabang `deliveryTimingType === 'scheduled'`. Request `POST /api/v1/checkout` dengan `deliveryTimingType: "scheduled"` dan slot jam buka besok lolos `201 Created` meski fitur terjadwal mati dan kafe sedang tutup.
- **Rekomendasi:** Periksa `storeOperations.allowScheduledOrders` di `createGuestOrder` dan tolak `400 BadRequestException` jika `false`.

---

### [P1 — Tinggi]

#### 2. Race Condition Ganti Pin Peta / Kurir / Subtotal vs Klik "Bayar" (Stale Quote & Ongkir Mismatch)
- **Lokasi:** `frontend/src/composables/useCheckoutDeliveryAndSlots.ts:487-689`, `frontend/src/composables/useCheckoutSubmit.ts:307-443, 491-495`, `frontend/src/views/CheckoutView.vue:76, 394`
- **Bukti & Reproduksi:** Perubahan koordinat/kurir/subtotal memakai debounce `250ms` + round-trip jaringan (`isFetchingQuote = true`), tetapi tombol CTA & `handleSubmitCheckout()` tidak memblokir submit saat quote sedang di-fetch atau tertunda debounce. Klik Bayar `< 500ms` setelah pindah pin mengirim koordinat baru dengan `deliveryType` quote lama.
- **Rekomendasi:** Nonaktifkan/tahan submit checkout saat `isFetchingQuote` atau `isEvaluatingPromos` aktif atau masih ada pending debounce.

#### 3. Race Condition Multi-Tab `localStorage` pada `useCartStore` (Silent Overwrite & Double-Order)
- **Lokasi:** `frontend/src/stores/cart.ts:119-128`
- **Bukti & Reproduksi:** `useCartStore` hanya membaca `sangray_cart_items_v1` saat init tanpa listener `window.addEventListener('storage', ...)`. Checkout selesai di Tab B mengosongkan `localStorage`, namun Tab A tetap punya keranjang di memori dengan `checkoutAttemptKey` berbeda sehingga bisa memicu pesanan ganda.
- **Rekomendasi:** Pasang listener `storage` untuk `CART_STORAGE_KEY` di `useCartStore` tanpa memicu write-loop balik.

#### 4. Race Condition Multi-Tab `localStorage` (`Lost Update`) di `useOrdersHistory.ts`: Order Baru & Token Hilang Permanen
- **Lokasi:** `frontend/src/composables/useOrdersHistory.ts:407-415, 444-509`
- **Bukti & Reproduksi:** `refreshOrdersFromServer()` membaca `rawList` dari `localStorage['sangray_v2_user_orders']` sebelum `await Promise.allSettled(...)`, lalu menimpa ulang dengan snapshot `rawList` lama setelah fetch selesai. Pesanan baru + `rawAccessToken` yang dibuat di Tab B selama fetch berlangsung akan terhapus permanen.
- **Rekomendasi:** Baca ulang isi terbaru `localStorage` tepat sebelum merge & write di baris `501-506`.

#### 5. Voucher Tidak Valid / Kedaluwarsa di `/checkout` Tidak Dilepas Otomatis → `POST /checkout` Gagal 400/409
- **Lokasi:** `frontend/src/composables/useCheckoutPromosAndExitIntent.ts:131-165`, `frontend/src/composables/useCheckoutSubmit.ts:496`, `src/modules/orders/orders.repository.ts:1188-1194`
- **Bukti & Reproduksi:** Ketika subtotal turun di bawah minimum voucher atau metode bayar berubah, `runServerPromoEvaluation()` menerima `result.voucherError` tetapi membiarkan `appliedPromoCode.value` tetap terisi, sehingga `POST /checkout` tetap mengirim kode tersebut dan ditolak `400`/`409`.
- **Rekomendasi:** Tampilkan `promoError` atau lepaskan `appliedPromoCode` secara eksplisit saat `result.voucherError` terisi sebelum submit.

#### 6. Idempotency Replay Kehilangan `rawAccessToken` (In-Memory `Map` Miss) → Dead-End & Risiko Double Order
- **Lokasi:** `src/modules/orders/orders.repository.ts:261-288, 625-638, 686-700` & `frontend/src/composables/useCheckoutSubmit.ts:527-533`
- **Bukti & Reproduksi:** `recentCheckoutTokens` hanya disimpan di `Map` in-memory. Bila retry jaringan dengan `Idempotency-Key` sama terjadi setelah restart/cache expiry, backend mengirim `{ idempotentReplay: true, rawAccessToken: null }`, lalu FE melempar error tanpa mengosongkan keranjang dan tanpa reset `checkoutAttemptKey`.
- **Rekomendasi:** Simpan ciphertext token sementara (TTL singkat) di tabel `idempotency_keys` atau tangani `idempotentReplay && !rawAccessToken` secara graceful di FE (arahkan ke `/pesanan` tanpa memicu order ganda).

#### 7. Silent Price Drift Saat Checkout: Harga Keranjang `localStorage` Tidak Re-Sync Katalog
- **Lokasi:** `frontend/src/stores/cart.ts:78-92`, `frontend/src/composables/useCheckoutSubmit.ts:535-546`, `src/modules/orders/orders.repository.ts:970-996`
- **Bukti & Reproduksi:** Checkout tidak memvalidasi ulang harga/stok keranjang sebelum submit dan tidak mengirim `expectedTotalAmount`; jika harga naik di DB, order langsung tercipta dengan harga baru dan toast penyesuaian baru muncul *sesudah* order dibuat.
- **Rekomendasi:** Re-sync harga & ketersediaan item saat masuk `/checkout` serta tambahkan validasi optimistik `expectedTotalAmount` (409) di backend.

#### 8. Reorder di 3 Halaman Meloloskan Produk Semua-Varian-Habis, Add-on Melanggar `visibleVariantIds`, & Kurang `minSelections`
- **Lokasi:** `frontend/src/composables/useTrackingOrder.ts:606-676`, `frontend/src/composables/useOrdersHistory.ts:768-845`, `frontend/src/views/PaymentView.vue:690-785` vs `src/modules/orders/orders.repository.ts:888-896, 928-968`
- **Bukti & Reproduksi:** Alur "Pesan Lagi" hanya mengecek `product.isAvailable` sehingga item dengan semua varian habis atau add-on wajib kosong tetap masuk keranjang, lalu ditolak `400 Bad Request` saat klik Bayar.
- **Rekomendasi:** Lewati item (dengan toast informatif) jika produk bervarian tidak punya varian tersedia atau add-on wajib tidak terpenuhi, serta filter opsi add-on dengan `visibleVariantIds`.

#### 9. Bypass `toGuestOrderDto` pada 4 Jalur Response Guest (`createGuestOrder`, `submitPaymentProof`, & Idempotency Replay)
- **Lokasi:** `src/modules/orders/orders.repository.ts:632, 693, 1560, 2124` vs `lines 561-600`
- **Bukti & Reproduksi:** Keempat jalur mengembalikan `enrichOrderDetails` / `findOrderById` mentah tanpa `this.toGuestOrderDto(...)`, sehingga string Base64 bukti (~1–2 MB), `delivery.pricingRuleSnapshot` internal, dan metadata internal ikut terkirim balik ke klien.
- **Rekomendasi:** Bungkus keempat respons guest tersebut dengan `this.toGuestOrderDto(...)`.

---

### [P2 — Sedang]

10. **Inkonsistensi State Machine & SSE `paymentStatus` Saat Auto-Expire (`orders.repository.ts:341-371, 418-421`):** `expireOrderInTx` membiarkan `orders.paymentStatus = 'pending'` sementara admin cancel mengubahnya ke `'unpaid'` dan beberapa pemancar SSE mengirim `'expired'`.
11. **Order Total Rp 0 (Diskon 100%) Salah Diarahkan ke `/pembayaran/:id` (`useCheckoutSubmit.ts:594-604`):** Di mode Full Cashless, `isCod` selalu `false` sehingga order lunas Rp 0 tidak langsung diarahkan ke `/tracking/:id`.
12. **Schema/Validation Drift FE vs Zod DTO BE & 409 Conflict di `PaymentView` (`useCheckoutSubmit.ts:330-335, 447-454, 502` vs `orders.dto.ts:3, 20, 38-41, 61`; `PaymentView.vue:964-971`):** Regex telepon Indonesia (`+62/62/0`), batas `deliveryAddress <= 500`, `item.note <= 200` belum disinkronkan di FE; dan `409 Conflict` di `PaymentView` belum memanggil `loadOrder({ silent: true })`.

---

## Bagian 2 — Audit Cakupan & Kualitas Tes `role-tester`

### 1. Inventarisasi Tes Eksisting
- **Frontend (`frontend/tests/` — 8 berkas menyentuh jalur G1):** `cart.spec.ts`, `catalogFrontendAlignment.spec.ts`, `checkoutDeliveryAndShippingAdmin.spec.ts`, `customerStorageReset.spec.ts`, `place-order.spec.ts`, `preorderFrontendAlignment.spec.ts`, `promoPayloadAdr013.spec.ts`, `voucher-and-security.spec.ts`.
- **Kesenjangan UI Total:** **0 berkas tes** untuk seluruh 8 halaman UI Gelombang 1 (`HomeView`, `MenuView`, `ProductDetailView`, `CheckoutView`, `PaymentView`, `OrdersView`+`BottomNav`, `TrackingView`+`TrackingStatusCard`, `InvoiceView`+`receiptPdf.ts`).
- **Backend (`src/modules/`):** 20 berkas tes langsung pada `orders`, `payments`, dan `pricing`.

### 2. Tes Tautologis / Lemah & Tes Usang
- **Static Regex (`readFileSync`) tanpa eksekusi runtime:** `checkoutDeliveryAndShippingAdmin.spec.ts:9-82` dan `preorderFrontendAlignment.spec.ts:148-204` hanya mencocokkan string kode sumber sehingga bug runtime & missing `poBatchId` di `HomeView` / `OrdersView` / `TrackingView` tetap hijau.
- **Mock Lokal Menutupi Bug Produksi:** `place-order.spec.ts:42-51` memakai `paymentOps` mock (`codEnabled: true`, rekening dummy) sehingga gagal menangkap `DEFAULT_PAYMENT_SETTINGS` di `operationalStorage.ts:191-199`.
- **Asersi Dangkal:** `expect(...).toBeTruthy()` di `place-order.spec.ts:248` dan `voucher-and-security.spec.ts:44, 60, 83`.
- **Tes Usang Bertentangan dengan Acuan Bisnis:** `place-order.spec.ts`, `shipping-payment-methods.spec.ts:118-127`, `orders.spec.ts`, `adr013-dynamic-checkout.spec.ts`, `gelombang1-adversarial-stress.spec.ts`, `gelombang1-deep-adversarial.spec.ts`, `orders-p0-batch1.spec.ts`, `orders-state-machine.spec.ts`, `orders-validation-batch5.spec.ts`, dan `preorderFrontendAlignment.spec.ts` masih menguji **COD (`cash`/`cash_pickup`)**, **Pre-Order**, dan **Pengiriman Terjadwal** sebagai jalur sukses.

### 3. Ringkasan Matriks Red-First Adversarial (`T-G1-01` s/d `T-G1-12`)
12 skenario uji prioritas P0/P1 siap ditulis sebagai tes RED sebelum perbaikan:
- `T-G1-01` (P0): ADR-017 Full Cashless (`POST /checkout` dengan `cash`/`cash_pickup` wajib HTTP 400; `GET /payments/methods` bebas tunai).
- `T-G1-02` (P0): Tanpa PO & Tanpa Terjadwal (`POST /checkout` dengan `scheduled`/`preorder` wajib HTTP 400).
- `T-G1-03` (P1): `DEFAULT_PAYMENT_SETTINGS` wajib `codEnabled: false` & rekening kosong (`''`).
- `T-G1-04` (P1): Countdown buka kafe akurat per detik WIB + auto-fetch `/delivery-slots` & `/settings` pada detik `0` untuk unlock CTA.
- `T-G1-05` (P1): `CheckoutStoreStatusSheet` bebas teks/tombol jadwal saat `allowScheduled: false`.
- `T-G1-06` (P1): 3-Layer Courier Gate ADR-017 BE + FE (tampilkan `reason` inline saat offline).
- `T-G1-07` (P1): `TrackingStatusCard` membaca `hasPaymentProof: true` meski `paymentProofUrl: null`.
- `T-G1-08` (P1): Re-upload bukti QRIS 1-klik (`?mode=attach-proof`) & blokir submit ulang kosong FE + BE.
- `T-G1-09` (P1): `InvoiceView` non-tunai `unpaid` dilarang menampilkan copy tunai/COD.
- `T-G1-10` (P1): `receiptPdf.ts` membungkus token lacak 64-char & nama panjang dalam batas lebar `70mm`.
- `T-G1-11` (P1): Sinkronisasi badge `BottomNav` vs Tab `Berjalan` di `OrdersView` (termasuk `awaiting_payment`).
- `T-G1-12` (P1): SSE fallback polling `PaymentView` + guard in-flight `focus`/`visibilitychange`.
