# Laporan Cek Ulang `role-bug-hunter` & `role-tester` — Gelombang 2

- **Tanggal:** 2026-12-04
- **Peran:** `role-bug-hunter` + `role-tester`
- **Mode:** Audit-Only (Read-Only, tanpa perubahan kode atau berkas tes)
- **Acuan Bisnis:** Tanpa Pre-Order, Tanpa Pengiriman Terjadwal, Full Cashless (QRIS & Transfer per ADR-017)
- **Cakupan:** 6 halaman Gelombang 2 (`/promo`, `/promo/:slug`, `/preorder`, `/notifikasi`, `/akun`, `404`) + backend publik `promotions`, `banners`, `notifications`
- **Anti-Duplikasi:** Seluruh 22 temuan di [2026-12-04-inspektur-uiux-gelombang2-pelanggan-pendukung.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-12-04-inspektur-uiux-gelombang2-pelanggan-pendukung.md) dilewati agar hanya temuan baru yang dicatat.

---

## Bagian 1 — Temuan BARU `role-bug-hunter` (0 P0, 4 P1, 5 P2, 1 P3)

### [P1 — Tinggi]

#### 1. Silent Failure & Status "Aktif" Palsu pada Web Push Guest saat `UNIQUE(endpoint)` Bentrok dengan Langganan Staff + Risiko Orphan Subscription
- **Lokasi:** `src/modules/notifications/notifications.service.ts:248-297`, `frontend/src/utils/webPush.ts:80-90, 145-214`, `frontend/src/utils/notificationsApi.ts:107-116`
- **Bukti & Reproduksi:**
  1. Jika perangkat pernah dipakai staf (`admin`/`courier`) mengaktifkan push, tabel `push_subscriptions` menyimpan `endpoint` browser itu sebagai `subscriber_type = 'admin'`.
  2. Ketika dibuka sebagai guest di `/notifikasi` lalu klik "Aktifkan", `onConflictDoUpdate` (`notifications.service.ts:264-291`) memakai `setWhere: eq(pushSubscriptions.subscriberType, 'guest')` sehingga mengembalikan **HTTP 200 `{ subscribed: false, id: null }`**.
  3. `enableWebPush()` (`webPush.ts:185-195`) mengabaikan nilai kembalian `res.subscribed` dan mengembalikan `{ ok: true, status: 'subscribed' }` (UI menampilkan "Aktif" palsu).
  4. Selain itu, `disableWebPush()` (`webPush.ts:204-213`) memanggil `sub.unsubscribe()` **sebelum** `unsubscribeGuestPushApi(endpoint)` — bila API gagal/429, langganan tetap aktif sebagai orphan di DB.
- **Rekomendasi:** Periksa `res.subscribed === true` di `enableWebPush()` (lakukan unsubscribe + subscribe ulang jika bentrok atau tampilkan error jujur), dan panggil `unsubscribe*PushApi` sebelum memutus subscription browser.

#### 2. Kebocoran Produk Nonaktif & Promo Kedaluwarsa / Kuota Habis / COD di API Publik `GET /banners` & `GET /banners/:slug`
- **Lokasi:** `src/modules/banners/banners.service.ts:133-178, 353-416`
- **Bukti & Reproduksi:** `listPublicBanners()` query `products` tanpa `eq(products.isActive, true)`. Kedua endpoint (`listPublicBanners` & `getBannerBySlug` publik) hanya memfilter `eq(promotions.isActive, true)` tanpa memeriksa `startsAt`, `endsAt`, `validUntil` (WIB), `usageCount >= usageLimit`, `poBatchId`, maupun promo bertarget COD.
- **Rekomendasi:** Filter `eq(products.isActive, true)` di `listPublicBanners()`, dan saring relasi promo memakai `isPromoCurrentlyUsable(pr, now)` serta kecualikan promo COD & `poBatchId !== null`.

#### 3. API Publik `GET /promotions/active` Membocorkan Promo COD & Promo Khusus Pre-Order (`poBatchId`)
- **Lokasi:** `src/modules/promotions/promotions.service.ts:40-62, 101-118`
- **Bukti & Reproduksi:** `getActivePromotions()` tidak mengecualikan promo COD maupun `poBatchId !== null`, lalu `toPublicPromotionDto()` menghapus field `poBatchId` sehingga promo PO tampil di `/promo` seperti voucher reguler lalu ditolak di Checkout.
- **Rekomendasi:** Kecualikan `p.poBatchId !== null` dan promo bertarget `cash`/`cash_pickup` pada `getActivePromotions()`.

#### 4. Bypass Sanitasi `targetPath` di `normalizeBannerTargetPath()` (`/v2//evil.com` → `//evil.com`)
- **Lokasi:** `frontend/src/utils/promoStorage.ts:381-389`, `src/modules/banners/banners.dto.ts:26-32`, `frontend/src/views/PromoDetailView.vue:700`
- **Bukti & Reproduksi:** `isValidInternalTargetPath('/v2//evil.com')` lolos di backend, lalu FE memotong `/v2/` menjadi `'//evil.com'` tanpa validasi ulang sebelum `router.push(banner.targetPath)`.
- **Rekomendasi:** Validasi ulang hasil strip `/v2/` di `normalizeBannerTargetPath()` (tolak `//`, `\`, dan karakter kontrol, fallback ke `'/promo'`).

---

### [P2 — Sedang]

5. **Race Multi-Tab `localStorage`, Stale-Response `syncGuestNotifications(force=true)`, & Eviksi Notifikasi Ter-Pin (`stores/notifications.ts:59-85, 114-167`):** `readIds` tanpa `storage` listener, `syncGuestNotifications(force=true)` tanpa `syncSeq` guard, dan trimming `.slice(-300)` bisa menggusur notifikasi lama yang di-Pin.
6. **Stale-Response Race di `PromoView.vue` (`PromoView.vue:108-124, 132-138`):** `refreshAllPromoData()` tanpa `fetchSeq` guard.
7. **Race Multi-Tab & Silent `QuotaExceededError` pada `useGuestProfileStore` (`guestProfile.ts:105-162`, `AccountView.vue:79-86, 167-177`):** Tanpa listener `storage`, dan `persist()` menelan error penyimpanan sambil tetap menampilkan toast sukses.
8. **Promo `free_delivery` Tanpa Batas Subsidi Tampil `"Potongan Rp 0"` (`promoStorage.ts:1191-1195`, `PromoView.vue:217-226`, `PromoDetailView.vue:228-237`):** `formatPromoBenefit()` tidak menangani `backendDiscountType === 'free_delivery'`.
9. **Slug 1 Karakter `/promo/a` Jadi Error Server 400 & Urutan `bannerProducts.sortOrder` Hilang (`promoStorage.ts:1519-1531`, `PromoDetailView.vue:106-125, 189-195`):** `fetchPublicBannerBySlugFromApi` hanya menangkap `404` (bukan `400`), dan produk terurut berdasarkan katalog bukan `linkedProductIds`.

---

### [P3 — Minor]

10. **Schema/DTO Drift `notificationsApi.ts` vs `notifications.service.ts` (`notificationsApi.ts:6-23, 108` vs `notifications.service.ts:40-58, 285-291`):** `toPublicNotification` tidak mengirim `updatedAt` (di FE bertipe wajib) dan `subscribePush` mengembalikan `id: string | null`.

---

## Bagian 2 — Audit Cakupan & Kualitas Tes `role-tester`

### 1. Inventarisasi Tes Eksisting
- **Frontend (`frontend/tests/` — 7 berkas menyentuh jalur G2):** `notificationsStoreAndSw.spec.ts`, `webPush.spec.ts`, `customerStorageReset.spec.ts`, `voucher-and-security.spec.ts`, `promoPayloadAdr013.spec.ts`, `preorderFrontendAlignment.spec.ts`, `adminPromosHardening.spec.ts`.
- **Kesenjangan UI Total:** **0 tes DOM** untuk seluruh 6 halaman Gelombang 2 (`PromoView`, `PromoDetailView`, `PreorderView`, `NotificationsView`, `AccountView`, `NotFoundView`).
- **Backend Publik (`src/modules/{promotions,banners,notifications}/`):** 9 berkas tes.

### 2. Tes Lemah / Tautologis & Tes Usang
- **Static Regex `readFileSync`:** `preorderFrontendAlignment.spec.ts:148-204` dan `adminPromosHardening.spec.ts:145-289` hanya mencocokkan teks source code.
- **Mock DB Menutupi Bug Query Nyata:** `banners-hardening-batch1.spec.ts:504-658` memock chain Drizzle sehingga gagal mendeteksi bocornya produk `isActive: false` dan promo kedaluwarsa/COD di `banners.service.ts`.
- **Asersi Dangkal:** `promotions.spec.ts:135-141` hanya mengecek `p.isActive === true` tanpa batas tanggal WIB, kuota, dan tanpa `@Throttle`.
- **Tes Usang Bertentangan dengan Acuan Bisnis:** `preorderFrontendAlignment.spec.ts:131-146` masih mengunci dead seed `banner-seed-preorder-jadwal`, `voucher-and-security.spec.ts:18` & `promoPayloadAdr013.spec.ts:77-81` masih memakai `cash`/`cash_pickup`, dan `notificationsStoreAndSw.spec.ts:11,122` masih memock `fetchGuestOrderNotifications`.

### 3. Ringkasan Matriks Red-First Adversarial (`G2-T01` s/d `G2-T12`)
12 kasus uji prioritas P0/P1 siap ditulis sebagai tes RED sebelum perbaikan:
- `G2-T01` (P0): `PromoDetailView.vue` `modalUnitPrice` dengan `visibleVariantIds` saat ganti varian.
- `G2-T02` (P0): `PromoDetailView.vue` truth table `linkedPromoRule` (`voucher` vs `payment_method`/`delivery` vs `null`).
- `G2-T03` (P0): `AccountView.vue` "Hapus Data dari Browser" memanggil `disableWebPush('guest')` sebelum reset lokal.
- `G2-T04` (P1): `PromoView.vue` skeleton loading + error state saat API reject + tombol "Coba Lagi".
- `G2-T05` (P1): `PromoView.vue` & `VoucherDetailSheet.vue` memblokir promo `cash`/`cash_pickup` (ADR-017).
- `G2-T06` (P1): `AccountView.vue` jam operasional CS WIB dengan fake timer & `subscribeOperationalSettingsUpdated`.
- `G2-T07` (P1): `AccountView.vue` mengosongkan `latitude`/`longitude` saat alamat dihapus.
- `G2-T08` (P1): `NotFoundView.vue` sadar peran `owner`/`courier` & `window.history.state?.back`.
- `G2-T09` (P1): `NotificationsView.vue` auto-tab `'info'`, `server_error` push, listener `SANGRAY_PUSH_RECEIVED`, & copy bersih.
- `G2-T10` (P0): DB nyata `GET /banners` & `/banners/:slug` menolak produk `isActive=false`, promo kedaluwarsa/habis/COD, & memproyeksikan `promoType`.
- `G2-T11` (P1): DB nyata `GET /promotions/active` menyaring batas hari WIB, kuota habis, non-COD, & `@Throttle`.
- `G2-T12` (P1): DB nyata `GET /notifications/public` menolak `expiresAt < now`, query malformed, & menjaga `createdByAdminId` tersembunyi.
