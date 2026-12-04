# Laporan Audit Gelombang 3 — Operasional Harian Admin & Kurir

- **Tanggal:** 2026-12-04
- **Peran:** `role-inspektur` + `role-uiux`
- **Mode:** Audit-Only (Read-Only, tanpa perubahan kode)
- **Acuan Bisnis & Desain:** Tanpa Pre-Order, Tanpa Pengiriman Terjadwal, Full Cashless (QRIS & Transfer, ADR-017); layout lega & kontekstual mengacu pada [2026-12-04-uiux-referensi-layout-gobiz-admin.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-12-04-uiux-referensi-layout-gobiz-admin.md)
- **Cakupan (9 halaman):** `/login`, `/admin`, `/admin/orders`, `/admin/orders/:id`, `/admin/menu`, `/admin/products/new`, `/admin/products/:id/edit`, `/kurir`, `/antar/:token`
- **Ringkasan Temuan:** **0 P0 (Kritis)**, **11 P1 (Tinggi)**, **12 P2 (Sedang)**, **6 P3 (Minor)** — Total **29 temuan terverifikasi**.

---

## Ringkasan Status per Halaman

| No | Halaman | File Utama | Status | Ringkasan Utama |
|---|---|---|---|---|
| 1 | `/login` | `StaffLoginView.vue` | **Layak (Minor)** | Form bersih & ergonomis; catatan minor duplikasi `max-w-md` (`P3`). |
| 2 | `/admin` | `AdminView.vue` + `dashboard/*` | **Perlu Perbaikan (P1–P2)** | Rating baseline dummy `4.8 (0 ulasan)` & fallback `localStorage` (`P1`); belum ada Pill Status Toko cepat (`P1`) & toggle privasi omzet (`P2`); kartu AOV+Rating sempit (`P2`). |
| 3 | `/admin/orders` | `AdminOrdersView.vue` + `useAdminOrders.ts` | **Perlu Perbaikan (P1–P2)** | Self-trigger dering kasir & double beep (`P1`); sisa UI COD/PO/Terjadwal (`P1`); belum ada shortcut `⚙️` pengaturan notifikasi (`P1`); strip 4 kolom sempit (`P2`); tab Riwayat belum pisah `Selesai` vs `Batal` (`P2`); `window.print()` mencetak modal (`P2`). |
| 4 | `/admin/orders/:id` | `AdminOrderDetailView.vue` + `useAdminOrderDetail.ts` | **Perlu Perbaikan (P1–P2)** | Double fetch & race abort (`P1`); teks duplikat **`Ambil Sendiri • Ambil Sendiri`** (`P1`); sisa blok COD/PO (`P1`); jargon `"V2"` bocor ke DB `statusHistories` (`P2`); redirect `401` hilang URL target (`P2`). |
| 5 | `/admin/menu` | `AdminMenuView.vue` | **Perlu Perbaikan (P1/P3)** | Race condition full-catalog refetch saat toggle stok cepat (`P1`); layout mobile padat, metrik duplikat, & belum ada kartu *"Daftar menu habis"* ala GoBiz (`P1`); sisa badge `PO` kondisional (`P3`). |
| 6–7 | `/admin/products/new` & `/:id/edit` | `AdminProductFormView.vue` + `product-form/*` | **Perlu Perbaikan (P1–P2)** | Masih memanggil API `/admin/preorder/batches` & menampilkan blok UI `Mode Pre-Order (PO)` (`P1`); input belum punya `maxlength` selaras Zod backend (`P2`). |
| 8 | `/kurir` | `CourierView.vue` + `useCourierDashboard.ts` | **Perlu Perbaikan (P1–P2)** | 3-Layer Courier Gate tidak sinkron dengan API & `cafeCourierOfflineReason` tidak reaktif (`P1`); kolom KPI `Tagih COD` tampil permanen (`P1`); sisa copy `Instan + 2 Slot` & badge `Terjadwal` (`P2`); celah resync SSE saat reconnect (`P2`). |
| 9 | `/antar/:token` | `DeliveryPassView.vue` | **Cukup Baik (P2)** | Keamanan token (HMAC-SHA256 + `timingSafeEqual` + TTL 6 jam + auto `410` + rate limit) solid & bebas COD. Perlu pisahkan error jaringan + tombol Coba Lagi (`P2`) dan cegah overflow nama penerima/tombol 2 kolom (`P2`). |

---

## Daftar Temuan Terverifikasi

### [P1 — Tinggi]

#### 1. Self-Trigger Alarm Mode Kasir & Double Beep di `/admin/orders`
- **Lokasi:** `frontend/src/composables/useAdminCashierAlert.ts:7, 134-138`, `frontend/src/composables/useAdminOrders.ts:197-200, 261-271, 445-456`, `src/modules/payments/payments.module.ts:506-509`, `frontend/src/App.vue:74-91`
- **Bukti:** `useAdminCashierAlert` memicu `playNotificationBeep()` di `/admin/*`, lalu `useAdminOrders.ts:198-200` memanggil `playNotificationBeep()` lagi (double beep). Saat kasir menekan konfirmasi lunas, backend memancarkan SSE `order_update` (`placed`/`confirmed`) yang masuk `RING_TRIGGER_STATUSES`, sehingga alarm berbunyi karena aksi kasir sendiri; selain itu `stopCashierRinging()` tidak dipanggil otomatis saat kasir mengetuk kartu pesanan.
- **Rekomendasi:** Jadikan `useAdminCashierAlert.ts` satu-satunya sumber bunyi alarm, abaikan event dari mutasi kasir sendiri, dan hentikan dering saat kasir membuka/memproses pesanan.

#### 2. Double Fetch & Race Abort di `/admin/orders/:id`
- **Lokasi:** `frontend/src/composables/useAdminOrderDetail.ts:126-140, 237, 294, 327, 453-478`
- **Bukti:** Setelah mutasi (`updateStatus`, `handleConfirmCancel`, `confirmPayment`), view langsung fetch detail sekaligus menerima SSE `order_update` tanpa debounce atau guard `actionLoading`, memicu abort/double request; event `focus` + `visibilitychange` juga menembakkan 2x fetch beruntun.
- **Rekomendasi:** Tambah debounce ~250ms pada SSE listener, skip saat `actionLoading !== null`, dan tambah guard in-flight untuk foreground sync.

#### 3. Bug Teks Duplikat `"Ambil Sendiri • Ambil Sendiri"` + Sisa Label Pre-Order & Terjadwal
- **Lokasi:** `frontend/src/components/admin/orders/AdminOrderDetailCustomerCard.vue:95`, `AdminOrderActiveCard.vue:81, 210-220, 238-243, 275-280`, `AdminOrderDetailItemsCard.vue:74-79`, `frontend/src/utils/adminOrderHelpers.ts:108-121, 255-275`
- **Bukti:** Pada pesanan pickup, `getServiceBadgeLabel(order)` dan `formatDeliveryTiming(order)` sama-sama mengembalikan `'Ambil Sendiri'`, sehingga menghasilkan `Ambil Sendiri • Ambil Sendiri`. Badge `PO` & `Terjadwal` masih ikut dirender.
- **Rekomendasi:** Hilangkan penggabungan label kembar pada pickup dan sembunyikan badge/cabang `PO` & `Terjadwal` dari tampilan operasional aktif.

#### 4. Sisa UI & Copy COD / Tunai di 4 Komponen Operasional Admin (ADR-017)
- **Lokasi:** `AdminOrderActiveCard.vue:350-380`, `AdminOrderPrepSheet.vue:145-196`, `AdminOrderDetailBillingCard.vue:65-100`, `AdminOrderPickupHandoverSheet.vue:95-106`, `adminOrderHelpers.ts:58-75, 139-162, 288-290`
- **Bukti:** Blok `Tagihan COD` / `Uang Pas` / `Siapkan Kembalian` masih tampil; `AdminOrderPrepSheet.vue:169` melabeli status non-paid sebagai `'COD'`; `AdminOrderPickupHandoverSheet.vue:95-106` meminta kasir menagih uang tunai di kasir.
- **Rekomendasi:** Hapus blok pecahan/kembalian COD untuk order cashless dan ubah peringatan serah terima menjadi instruksi verifikasi pembayaran digital (QRIS/Transfer).

#### 5. Data Baseline Dummy `4.8 (0 ulasan)` & Fallback `localStorage` Bocor ke `/admin`
- **Lokasi:** `frontend/src/views/AdminView.vue:69-76, 321-327` & `frontend/src/utils/orderReviewStorage.ts:286-287, 311-325, 455-464`
- **Bukti:** Saat `realReviewCount === 0`, dashboard menampilkan `★ 4.8 (0 ulasan)` dari `BASELINE_RATING`, dan jika API gagal, endpoint admin fallback ke `localStorage` browser lokal.
- **Rekomendasi:** Tampilkan `Belum ada ulasan` saat `0`, dan hilangkan fallback `localStorage` pada fetcher admin.

#### 6. Kurang Kontrol Cepat Operasional di Header `/admin` & `/admin/orders` (Acuan GoBiz)
- **Lokasi:** `frontend/src/views/AdminView.vue:211-229` & `frontend/src/views/AdminOrdersView.vue:88-110`
- **Bukti:** Header `/admin` belum punya Pill Status Toko (`Buka/Tutup`); header `/admin/orders` masih melempar pill status ke `/admin/account` dan belum punya ikon `⚙️` untuk pengaturan notifikasi/Mode Kasir.
- **Rekomendasi:** Tambah Pill Status Toko interaktif (BottomSheet cepat) di `/admin` & `/admin/orders`, serta shortcut `⚙️` `AccountNotificationSettingsSheet` di `/admin/orders`.

#### 7. `/kurir` — 3-Layer Courier Gate (ADR-017) Tidak Sinkron API & `cafeCourierOfflineReason` Tidak Reaktif
- **Lokasi:** `frontend/src/composables/useCourierDashboard.ts:137-152, 507-543` & `frontend/src/views/CourierView.vue:25, 98-114`
- **Bukti:** `useCourierDashboard` hanya membaca `localStorage` tanpa memanggil `fetchOperationalSettingsFromApi()` saat mounted dan tanpa berlangganan `subscribeOperationalSettingsUpdated()`, serta `courierOfflineReason` berupa fungsi non-reaktif.
- **Rekomendasi:** Sinkronkan dari API saat mounted, jadikan `courierOfflineReason` `ref` reaktif, dan dengarkan `subscribeOperationalSettingsUpdated`.

#### 8. `/kurir` — Kolom KPI `Tagih COD` Tampil Permanen (ADR-017)
- **Lokasi:** `frontend/src/views/CourierView.vue:117-143` (baris `130-136`)
- **Bukti:** Strip `grid-cols-4` selalu menampilkan kolom `Tagih COD` (`Rp 0` / `0 tunai`) meski seluruh transaksi Full Cashless.
- **Rekomendasi:** Jadikan `grid-cols-3` (**Siap Antar | Di Jalan | Selesai**) agar lebih lega di layar ponsel.

#### 9. `/admin/products/new` & `/:id/edit` — Sisa API `/admin/preorder/batches` & Blok UI Pre-Order
- **Lokasi:** `frontend/src/views/AdminProductFormView.vue:61, 193-223` & `frontend/src/components/admin/product-form/ProductPricingScheduleSection.vue:191-286`
- **Bukti:** Setiap membuka form produk, app memanggil `GET /admin/preorder/batches` dan menampilkan blok `Mode Pre-Order (PO)` ("Segera Hadir").
- **Rekomendasi:** Hentikan pemanggilan `/admin/preorder/batches` dan sembunyikan blok UI PO (pertahankan payload default `isPreorder: false, poBatchId: null`).

#### 10. `/admin/menu` — Race Condition & Overhead Full-Catalog Refetch saat Toggle Stok Cepat
- **Lokasi:** `frontend/src/views/AdminMenuView.vue:296-314`
- **Bukti:** `handleToggleAvailability` memanggil `refreshCatalog(false)` (refetch seluruh kategori & produk) setelah mutasi, berisiko stale UI bila beberapa menu di-toggle cepat berurutan.
- **Rekomendasi:** Perbarui item langsung di `products.value` dari return value `toggleAdminProductAvailability()`.

#### 11. `/admin/menu` — Layout Mobile Padat, Metrik Duplikat, & Belum Ada Kartu "Daftar menu habis" (GoBiz)
- **Lokasi:** `frontend/src/views/AdminMenuView.vue:551-693, 798-942`
- **Bukti:** Bagian atas menumpuk KPI 3-kolom yang diduplikasi oleh Segmented Pill 3-tab, kartu item 2 lantai tinggi (~145px/item) hanya muat 2–3 produk per layar, dan belum ada kartu sorotan `Daftar menu habis`.
- **Rekomendasi:** Hilangkan duplikasi KPI vs tab, tampilkan kartu sorotan **`Daftar menu habis (N)`** di atas daftar, dan buat baris menu lebih lega dengan 1 toggle cepat.

---

### [P2 — Sedang]

12. **Strip Ringkasan 4 Kolom di `/admin/orders` Sempit & Mencampur Omzet (`AdminOrdersView.vue:115-147`):** Fokuskan pada 3 status antrean kasir; pindahkan fokus omzet ke `/admin`.
13. **Tab `/admin/orders` Belum Memisahkan `Selesai` vs `Batal` (`AdminOrdersView.vue:150-177, 200`):** Terapkan 3 tab bersih ala GoBiz (`Diproses | Selesai | Batal`).
14. **Kartu KPI AOV+Rating di `/admin` Sempit & Belum Ada Privasi Omzet (`AdminView.vue:281-329`):** Tambah tombol sembunyikan omzet (`👁️`) dan pisahkan rating dari kartu AOV.
15. **Tombol `Cetak / PDF` di `AdminOrderReceiptSheet.vue:29-31` Memanggil `window.print()` Tanpa Template Cetak:** Arahkan ke `/invoice/:orderNumber` atau siapkan area cetak `@media print`.
16. **Jargon Internal `"V2"` Bocor ke DB `statusHistories` (`useAdminOrderDetail.ts:313`):** Ubah note konfirmasi pembayaran menjadi kalimat produksi yang bersih.
17. **Redirect `401` di `/admin/orders/:id` Kehilangan URL Target (`useAdminOrderDetail.ts:134, 161`):** Arahkan ke `staff-login` dengan `query: { redirect: route.fullPath }`.
18. **Kartu `AdminOrderActiveCard.vue:153-424` Padat & Tombol Batal Tersembunyi (`AdminOrderDetailView.vue:240-252`):** Sederhanakan sub-blok kartu aktif dan pindahkan aksi Batal ke posisi yang lebih mudah ditemukan.
19. **`/kurir` — Sisa Copy & Badge Terjadwal (`CourierView.vue:72`, `operationalStorage.ts:146`, `CourierActiveOrderCard.vue:79-85`):** Ganti subtitle `Instan + 2 Slot` dan sembunyikan badge `Terjadwal`.
20. **`/kurir` — Celah Resync SSE saat Reconnect (`useAdminOrderStream.ts:33-36, 59-62`, `useCourierDashboard.ts:510-535`):** Trigger resync otomatis pada `onopen` setelah pernah `onerror`.
21. **`/antar/:token` — Error Jaringan/5xx Tampil sebagai "Tautan Tidak Berlaku" (`DeliveryPassView.vue:108-115, 160-174`):** Bedakan `410/404` vs error jaringan dan tambah tombol `Coba Lagi`.
22. **`/antar/:token` — Potensi Overflow Nama Penerima & Tombol 2 Kolom Sempit (`DeliveryPassView.vue:192-215, 265-284`):** Tambah `max-w-full` pada tombol salin nama dan atur padding/label tombol bawah.
23. **`/admin/products/*` — Input Belum Punya `maxlength` Selaras Zod Backend (`ProductIdentitySection.vue:232-397`, `catalog.dto.ts:267-281`):** Tambah `maxlength` sesuai batas backend (`150/180/2000/1000/60/40`).

---

### [P3 — Minor]

24. **Inkonsistensi Warna & Label Status (`Pickup`/`Delivery`)** di `DashboardTablesSection.vue:15-36, 139` & `AdminOrderActiveCard.vue:46-75` — sentralisasi ke `adminOrderHelpers.ts`.
25. **Dead Responsive Class `sm:grid-cols-2`** di `DashboardCompositionDonuts.vue:58` (shell `max-w-md` 448px < 640px).
26. **Duplikasi `max-w-md mx-auto`** di `StaffLoginView.vue:74`, `AdminOrdersView.vue:75`, dan `AdminOrderDetailView.vue:76`.
27. **Checklist Dapur `<button>`** di `AdminOrderDetailItemsCard.vue:41-51` mencegah select teks catatan.
28. **Sisa Badge `PO` Kondisional** di `AdminMenuView.vue:821-826`.
29. **Pill `Online / Offline` di `CourierView.vue:82-92, 108-113`** masih melempar ke `/admin/account` (lebih ergonomis jika membuka BottomSheet langsung).

---

## Aspek yang Terverifikasi Baik
- **Keamanan `/antar/:token`:** Token HMAC-SHA256 + `timingSafeEqual`, TTL 6 jam, auto `410 Gone` saat selesai/batal, rate limit `30/mnt`, bebas instruksi COD.
- **Upload Gambar WebP:** Validasi raster (menolak SVG) + kompresi WebP maks 450 KB selaras batas backend 2 MB.
- **CRUD Produk & RBAC:** Payload atomik, proteksi hapus kategori bertransaksi (`FOR UPDATE`), dan RBAC rute staf berjalan konsisten.
