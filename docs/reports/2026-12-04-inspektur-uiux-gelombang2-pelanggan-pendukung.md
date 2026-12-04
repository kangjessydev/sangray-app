# Laporan Audit Gelombang 2 — Halaman Pelanggan Pendukung & Fallback 404

- **Tanggal:** 2026-12-04
- **Peran:** `role-inspektur` + `role-uiux`
- **Mode:** Audit-Only (Read-Only, tanpa perubahan kode)
- **Acuan Bisnis:** Tanpa Pre-Order, Tanpa Pengiriman Terjadwal, Full Cashless (QRIS & Transfer, ADR-017)
- **Cakupan (6 halaman):** `/promo`, `/promo/:slug`, `/preorder`, `/notifikasi`, `/akun`, `404` (`NotFoundView.vue`)
- **Ringkasan Temuan:** **0 P0 (Kritis)**, **6 P1 (Tinggi)**, **11 P2 (Sedang)**, **5 P3 (Minor)** — Total **22 temuan terverifikasi**.

---

## Ringkasan Status per Halaman

| No | Halaman | Status | Ringkasan Utama |
|---|---|---|---|
| 1 | `/promo` (`PromoView.vue`) | **Perlu Perbaikan (P1/P2)** | API gagal menyamar sebagai empty state palsu & loading skeleton hilang (`P1`); belum menyaring promo COD & label `Tunai / COD` di `VoucherDetailSheet` (`P2`); `imageUrl`/`content` banner diabaikan (`P2`); salin kode tanpa fallback non-HTTPS (`P2`); aksi "Pesan" kombo abaikan return `addItem` (`P2`). |
| 2 | `/promo/:slug` (`PromoDetailView.vue`) | **Perlu Perbaikan (P1/P2)** | Tombol "Pakai Voucher" salah memperlakukan promo otomatis & kedaluwarsa (`P1`); bug selisih harga `modalUnitPrice` saat `visibleVariantIds` (`P1`); `imageUrl`/`content` diabaikan (`P2`); clipping tombol `h-8` di layar sempit (`P3`). |
| 3 | `/preorder` (`PreorderView.vue`) | **Aman (Cleanup P2/P3)** | Navigasi utama pelanggan sudah bersih dari `/preorder` & halaman statis tanpa dead-end; namun preset `/preorder` masih terbuka di form Admin Banner & Broadcast (`P2`), dan copy menyebut *"Segera Hadir / Pre-Order terjadwal"* (`P3`). |
| 4 | `/notifikasi` (`NotificationsView.vue`) | **Perlu Perbaikan (P2/P3)** | Store & badge lonceng sudah 100% hanya muat broadcast Promo & Info; namun empty state Tab Info masih menjanjikan *"pembaruan status pesanan"* + dead code `guest_order` (`P2`), tab tidak auto-pilih `info` saat hanya info yang unread & tanpa listener `SANGRAY_PUSH_RECEIVED` (`P2`), potensi tertutup `FloatingOrderBar` (`P3`). |
| 5 | `/akun` (`AccountView.vue`) | **Perlu Perbaikan (P1/P2)** | Bersih dari COD/PO/Terjadwal; namun "Hapus Data dari Browser" tidak menonaktifkan Web Push (`P1`), jam operasional CS salah timezone/non-WIB (`P1`), belum ada pintasan/toggle Web Push (`P2`), koordinat GPS lama nyangkut saat alamat diubah manual (`P2`), 4 tombol duplikat membuka modal profil identik (`P2`). |
| 6 | `404` (`NotFoundView.vue`) | **Perlu Perbaikan (P1/P2)** | UI mobile bersih & bebas overflow; namun tombol kembali hardcoded ke `/` tanpa sadar konteks staf `/admin` atau `/kurir` (`P1`), dan `window.history.length > 1` bisa melempar user keluar app (`P2`). |

---

## Daftar Temuan Terverifikasi

### [P1 — Tinggi]

#### 1. `/promo/:slug` — Tombol "Pakai Voucher" salah memperlakukan promo otomatis (`payment_method`/`delivery`) & promo kedaluwarsa
- **Lokasi:** `frontend/src/views/PromoDetailView.vue:164-187, 284-314, 711-790` & `frontend/src/utils/promoStorage.ts:1217`
- **Bukti:** `mapApiBannerToV2HomeBanner` mengisi `banner.promoCode` dari `firstPromo?.code` termasuk promo non-voucher (`payment_method`/`delivery`). `PromoDetailView.vue:711` merender tombol "Salin" & "Pakai Voucher" tanpa mengecek `linkedPromoRule?.promoType === 'voucher'` atau apakah `linkedPromoRule` masih aktif.
- **Dampak & Rekomendasi:** Pelanggan gagal menerapkan promo di Checkout atau mengira promo kedaluwarsa aktif. Tampilkan tombol "Pakai Voucher" hanya untuk `promoType === 'voucher'`, tampilkan badge *"Otomatis di Checkout"* untuk promo otomatis, dan sembunyikan/nonaktifkan kartu bila `linkedPromoRule === null`.

#### 2. `/promo/:slug` — Selisih harga (`modalUnitPrice` menggelembung) saat kustomisasi produk dengan `visibleVariantIds`
- **Lokasi:** `frontend/src/views/PromoDetailView.vue:337-345, 413-432, 484-515, 908`
- **Bukti:** `openCustomizeModal` menginisialisasi default addon tanpa memfilter `visibleVariantIds`; ganti varian (`line 908`) tidak membersihkan addon varian lama; `modalUnitPrice` menjumlahkan dari `activeModalProduct.value.addonGroups` (termasuk grup tersembunyi) alih-alih `activeModalAddonGroups.value`.
- **Dampak & Rekomendasi:** Total harga di UI & keranjang lebih mahal dari addon yang benar-benar dipilih. Gunakan `activeModalAddonGroups.value` pada `modalUnitPrice`, filter `visibleVariantIds` saat inisialisasi default, dan bersihkan addon tidak relevan saat ganti varian.

#### 3. `/promo` — API gagal menyamar sebagai Empty State palsu + Loading Skeleton hilang
- **Lokasi:** `frontend/src/views/PromoView.vue:65, 108-124, 200-206, 833-848`
- **Bukti:** `isLoadingPromos` diinisialisasi `true` tanpa skeleton di `<template>`. `refreshAllPromoData` memakai `Promise.allSettled` dan mengabaikan `rejected`, sehingga saat error/offline layar menampilkan *"Promo atau voucher tidak ditemukan"* dengan tombol yang hanya mereset filter lokal.
- **Dampak & Rekomendasi:** User mengira tidak ada promo saat jaringan bermasalah dan tidak bisa retry. Tambahkan loading skeleton serta state `promoLoadError` dengan tombol "Coba Lagi" yang memanggil `refreshAllPromoData()`.

#### 4. `/akun` — "Hapus Data dari Browser" tidak menonaktifkan langganan Web Push
- **Lokasi:** `frontend/src/views/AccountView.vue:197-203` & `frontend/src/utils/customerStorageReset.ts:38-66`
- **Bukti:** `handleConfirmClear()` menghapus profil, keranjang, dan `localStorage` lalu reload ke `/`, **tanpa memanggil `disableWebPush('guest')`**.
- **Dampak & Rekomendasi:** Pada perangkat bersama/pinjaman, notifikasi push tetap aktif di browser dan server. Jadikan `handleConfirmClear()` `async` dan panggil `await disableWebPush('guest').catch(() => undefined)` sebelum menghapus penyimpanan lokal.

#### 5. `/akun` — Label jam operasional CS salah timezone (non-WIB), tidak real-time, & tidak sinkron update outlet
- **Lokasi:** `frontend/src/views/AccountView.vue:70-86, 95-113`
- **Bukti:** Memakai `new Date().getDay()` (timezone perangkat), selalu menulis *"Respon cepat jam operasional..."* meski di luar jam buka, memakai `weeklySchedule.find((d) => d.isOpen)` yang selalu mengambil hari pertama, dan tidak berlangganan `subscribeOperationalSettingsUpdated()`.
- **Dampak & Rekomendasi:** Informasi jam operasional CS tidak akurat dan kontradiktif dengan `AppHeader`. Gunakan `evaluateStoreLiveStatus(storeOps.value)` dan `subscribeOperationalSettingsUpdated(refreshOutletInfo)`.

#### 6. `404` — Tombol kembali hardcoded ke `/` (tidak sadar konteks staf `/admin` atau `/kurir`)
- **Lokasi:** `frontend/src/views/NotFoundView.vue:7-13, 30, 34-40`
- **Bukti:** Tombol utama selalu mengarah ke `/` dan fallback `handleBack()` selalu `router.replace('/')` tanpa mengecek `useAuthStore()` atau prefix `route.path`.
- **Dampak & Rekomendasi:** Admin atau Kurir yang membuka URL tidak valid terlempar ke storefront pelanggan. Arahkan ke `/admin` atau `/kurir` sesuai peran staf yang login / prefix rute.

---

### [P2 — Sedang]

#### 7. Pintu masuk `/preorder` masih terbuka dari preset Admin Banner & Broadcast
- **Lokasi:** `frontend/src/components/admin/promos/AdminBannerFormSheet.vue:375-386`, `frontend/src/composables/useAdminBanners.ts:46`, `frontend/src/views/AdminBroadcastFormView.vue:21`, `frontend/src/views/PromoDetailView.vue:222-226, 700`
- **Bukti:** Navigasi utama pelanggan sudah bersih dari `/preorder`, tetapi form Admin Banner dan Broadcast masih menyediakan preset `/preorder`.
- **Rekomendasi:** Hapus preset `/preorder` dari form Admin Banner & Broadcast, dan beri guard fallback bila ada data lama bertarget `/preorder`.

#### 8. Label `Tunai / COD` masih eksis di `VoucherDetailSheet` & `/promo` belum menyaring promo COD (ADR-017)
- **Lokasi:** `frontend/src/components/VoucherDetailSheet.vue:159-172` & `frontend/src/views/PromoView.vue:151-153`
- **Bukti:** `formatPaymentMethodLabel` masih memetakan `'cash' | 'cash_pickup' -> 'Tunai / COD'`, dan `usablePromos` tidak menyaring promo bertarget tunai/COD.
- **Rekomendasi:** Filter keluar promo bertarget `cash`/`cash_pickup` dan hapus label `Tunai / COD`.

#### 9. `banner.imageUrl` dan `banner.content` dari API diabaikan di `/promo` & `/promo/:slug`
- **Lokasi:** `frontend/src/views/PromoView.vue:530-552` & `frontend/src/views/PromoDetailView.vue:672-708`
- **Bukti:** Kedua view tidak merender `banner.imageUrl` maupun `banner.content` yang dikirim API.
- **Rekomendasi:** Render `banner.imageUrl` (dengan overlay kontras) dan blok `banner.content` saat tersedia.

#### 10. Salin kode di `/promo` tanpa fallback non-HTTPS & selalu toast sukses
- **Lokasi:** `frontend/src/views/PromoView.vue:327-344`
- **Bukti:** Tidak punya fallback `execCommand('copy')` dan tetap memanggil `toastStore.copied(...)` meski clipboard gagal.
- **Rekomendasi:** Gunakan helper salin clipboard bersama dengan fallback dan toast kondisional.

#### 11. Aksi "Pesan" Paket Kombo di `/promo` mengabaikan return `cartStore.addItem()` & melewati kustomisasi
- **Lokasi:** `frontend/src/views/PromoView.vue:350-415`
- **Bukti:** `cartStore.addItem()` tidak dicek `res.ok` / `res.clamped` dan langsung memilih varian/addon pertama secara diam-diam.
- **Rekomendasi:** Tangani hasil `addItem` dan arahkan item bervarian/addon ke detail/sheet kustomisasi.

#### 12. Copy empty state `/notifikasi` Tab Info masih menjanjikan "pembaruan status pesanan" + dead code `guest_order`
- **Lokasi:** `frontend/src/views/NotificationsView.vue:13, 379-385, 447`, `frontend/src/stores/notifications.ts:14, 96`, `frontend/src/utils/notificationsApi.ts:90-99`
- **Bukti:** Store sudah bersih hanya memuat `guest_broadcast`, tetapi empty state Tab Info masih menyebut *"pembaruan status pesanan"* dan menyisakan branch/export mati `guest_order`.
- **Rekomendasi:** Ubah copy empty state khusus pengumuman/info outlet dan bersihkan dead code `guest_order`.

#### 13. Default tab `/notifikasi` selalu `promo` meski unread hanya ada di `info` + tanpa listener `SANGRAY_PUSH_RECEIVED`
- **Lokasi:** `frontend/src/views/NotificationsView.vue:34, 134-143`
- **Bukti:** `activeTab` selalu `'promo'` dan view tidak mendengar `SANGRAY_PUSH_RECEIVED` dari service worker.
- **Rekomendasi:** Auto-pilih tab `'info'` pada load awal jika `promoUnreadCount === 0 && infoUnreadCount > 0`, dan pasang listener `SANGRAY_PUSH_RECEIVED`.

#### 14. `/akun` belum memiliki pintasan/toggle Notifikasi & Web Push
- **Lokasi:** `frontend/src/views/AccountView.vue:378-492`
- **Bukti:** Pengaturan notifikasi hanya dapat diakses dari `/notifikasi`, tidak ada pintasan/indikator status push di `/akun`.
- **Rekomendasi:** Tambahkan satu baris **"Notifikasi & Pengumuman"** dengan indikator status atau pintasan ke `/notifikasi`.

#### 15. Koordinat GPS lama tetap tersimpan saat alamat diubah/dihapus manual di `/akun`
- **Lokasi:** `frontend/src/views/AccountView.vue:146-178, 695-709`
- **Bukti:** Mengedit atau mengosongkan `formAddress` tidak mereset `formLatitude`/`formLongitude` dan tidak ada tombol hapus titik GPS.
- **Rekomendasi:** Tambahkan tombol *"Hapus titik"* dan reset koordinat ke `null` saat `formAddress.trim()` kosong.

#### 16. Redundansi 4 tombol berbeda di `/akun` membuka modal editor profil yang identik
- **Lokasi:** `frontend/src/views/AccountView.vue:257-264, 304-310, 384-403, 405-433`
- **Bukti:** Tombol header, tombol `Edit Data`, baris `Data Diri`, dan baris `Alamat Antar Utama` seluruhnya membuka `openProfileEditor()` yang sama.
- **Rekomendasi:** Bedakan peran aksi (mis. baris `Alamat Antar Utama` langsung membuka `AddressMapSheet` / fokus ke bagian alamat).

#### 17. `window.history.length > 1` di `404` & `/notifikasi` berisiko melempar user keluar aplikasi
- **Lokasi:** `frontend/src/views/NotFoundView.vue:7-13` & `frontend/src/views/NotificationsView.vue:50-56`
- **Bukti:** `router.back()` dipanggil berdasarkan `window.history.length > 1`, bukan `window.history.state?.back`.
- **Rekomendasi:** Cek `Boolean(window.history.state?.back)` sebelum `router.back()`, jika tidak ada lakukan `router.replace(...)`.

---

### [P3 — Minor]

#### 18. Clipping tombol `"X di Keranjang"` di `/promo/:slug` & tombol salin kecil di `/promo`
- **Lokasi:** `frontend/src/views/PromoDetailView.vue:847-865` & `frontend/src/views/PromoView.vue:664-677`
- **Rekomendasi:** Tambah `shrink-0 whitespace-nowrap` dan gunakan minimal tinggi `h-9`/`min-h-9`.

#### 19. Copy `PreorderView.vue` menyebut "Segera Hadir / Pre-Order terjadwal" & dead seed lokal
- **Lokasi:** `frontend/src/views/PreorderView.vue:53-61` & `frontend/src/utils/promoStorage.ts:11, 261-273`
- **Rekomendasi:** Ganti copy menjadi *"Layanan Belum Tersedia"* dan bersihkan dead seed `banner-seed-preorder-jadwal`.

#### 20. Potensi kartu terbawah `/notifikasi` tertutup `FloatingOrderBar`, status `server_error` push hilang, & tombol retry `< 44px`
- **Lokasi:** `frontend/src/views/NotificationsView.vue:147, 223-287, 318-324` & `frontend/src/App.vue:118-135`
- **Rekomendasi:** Tambah `pb-24` (atau sembunyikan `FloatingOrderBar` di `/notifikasi`), tampilkan pesan `server_error`, dan besarkan tombol retry minimal `min-h-[44px]`.

#### 21. `aria-label` lonceng `AppHeader.vue` belum menyertakan jumlah unread
- **Lokasi:** `frontend/src/components/AppHeader.vue:163`
- **Rekomendasi:** Sertakan jumlah `unreadCount` pada `aria-label`.

#### 22. Polish `/akun`: badge internal `"V2"`, `select-none`, copy privasi, tombol close `< 44px`, & tombol simpan non-sticky
- **Lokasi:** `frontend/src/views/AccountView.vue:207, 487-489, 535-542, 547, 631-638, 730-735`
- **Rekomendasi:** Hapus badge `"V2"`, sesuaikan copy ke *"patokan alamat untuk kurir"*, hapus `select-none` dari konten teks, perbesar area sentuh tombol close, dan buat tombol simpan sticky di footer drawer.
