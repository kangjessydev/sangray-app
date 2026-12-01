# Handoff 113: role-asisten → role-inspektur

- **Dari:** role-asisten   **Untuk:** role-inspektur
- **Tanggal:** 2026-11-28
- **Status:** done  <!-- open → accepted → done | rejected — Laporan: docs/reports/2026-11-28-inspektur-customer-full-audit.md -->
- **Prioritas:** tinggi
- **Mode:** Audit-Only (**DILARANG KERAS** mengubah satu baris kode aplikasi maupun skema/data database)
- **Disetujui user:** ya

## Masalah / kebutuhan
Selama rangkaian migrasi V1 → V2 dan pembaruan UI bertahap, pemilik aplikasi menemukan indikasi beberapa fitur, input, dan alur logika di sisi **pelanggan** ikut tertinggal atau terputus di tengah jalan (misalnya hilangnya tombol edit cepat catatan per item di Checkout, input catatan transaksi `customerNote`, baris patokan kurir yang tersembunyi saat kosong, bug slot jadwal *Ambil Sendiri*, tidak tampilnya info antrean kurir `queueInfo` dari server, serta hilangnya prefix `+62` pada input WhatsApp).

Dibutuhkan **audit menyeluruh sisi pelanggan (end-to-end)** yang memeriksa **seluruh 13 rute publik pelanggan**, seluruh komponen/drawer/composable/store terkait, dan keterhubungannya ke endpoint backend serta tabel PostgreSQL—tanpa melewatkan detail kecil maupun logika bisnis di dalamnya.

### Konteks Rujukan
- `docs/project-brief.md` (Profil risiko: **ketat**; single cafe; guest checkout tanpa akun; uang `bigint` rupiah; validasi harga/ongkir/promo server-side).
- `docs/conventions.md`, `docs/contract/api-specs.md`, `docs/contract/v2-order-syntax-contract.md`, `CHANGELOG.md`.
- `.agents/references/anti-ai-slop-ui.md` (Vercel Web Interface Guidelines — wajib atribusi terbuka saat melaporkan temuan).

## Bukti & Temuan Awal (Baseline Terkonfirmasi User — Wajib Diperiksa & Divalidasi)
Keputusan bisnis dan temuan awal berikut **sudah dikonfirmasi user (2026-11-28)** dan **wajib** masuk dalam cakupan verifikasi audit:
1. **Email Pelanggan (`customerEmail`):** **TIDAK diperlukan** karena belum ada akun pelanggan; cukup Nomor WhatsApp saja.
2. **Prefix `+62` Nomor WhatsApp:** **WAJIB** ada dan konsisten di seluruh form input nomor WhatsApp sisi pelanggan (termasuk `CheckoutReceiverSheet.vue`, `AccountView.vue`, `ProfileQuickDrawer.vue`, `TrackingSearchForm.vue` jika ada input kontak/nomor), lengkap dengan normalisasi format ke standar backend (`orders.dto.ts`).
3. **Catatan per Item (`item.note`) di Checkout:** Saat ini input *Catatan untuk Dapur* (`0/150`) hanya ada di `ProductCustomizationSection.vue` (`ProductDetailView.vue`), sedangkan di `CheckoutCartUpsellSection.vue:200-202` hanya merender teks jika sudah terisi. Diperlukan tombol cepat `Catatan` + BottomSheet edit catatan item langsung di Checkout.
4. **Catatan per Transaksi (`customerNote`):** Backend (`orders.dto.ts:53`, `orders.repository.ts:982`) mendukung `customerNote` maks. `300` karakter, namun di Checkout tidak ada inputnya; `useCheckoutSubmit.ts:442-467` saat ini hanya memakai `customerNote` untuk tag internal `[COD: Uang Pas]` / `[COD Bayar: ...]`. Perlu diaudit juga bagaimana Admin, Kurir, Tracking, dan Invoice mem-parsing/memisahkan catatan pelanggan vs tag `[COD ...]` agar tidak bocor mentah atau terpotong.
5. **Patokan & Catatan untuk Kurir (`addressNote`):** Saat ini field sudah ada di `CheckoutReceiverSheet.vue:113-124`, namun di `CheckoutFulfillmentSection.vue:175-177` disembunyikan bila kosong (`v-else-if="guestAddressNote"`). Keputusan user: **gabungkan patokan + catatan kurir menjadi 1 bar tunggal yang selalu terlihat** tepat di bawah kotak alamat pada *Pesan Antar* (ketika kosong tampilkan ajakan *"Tambah patokan / catatan untuk kurir... ✎"*, bukan disembunyikan).
6. **Bug Jadwal Terjadwal pada `Ambil Sendiri (Pickup)`:** Di `useCheckoutSubmit.ts:285-294` dan `452-457`, pengecekan dikunci ke `orderType.value === 'delivery'`, sehingga pelanggan yang memilih *Ambil Sendiri* + jadwal spesifik tetap mengirim `deliveryTimingType: 'asap'` dan slot jadwalnya terbuang.
7. **Estimasi Durasi & Antrean Kurir Kafe (`queueInfo` & `estimatedDurationMinutes`):** `pricing.service.ts:424-465` sudah menghitung `estimatedDurationMinutes` serta status `queueInfo` (*on-road* `+20 mnt` vs *batching* `+5 mnt`), tetapi `useCheckoutDeliveryAndSlots.ts:505-532` dan `CheckoutFulfillmentSection.vue` belum mengonsumsi/menampilkan `queueInfo` maupun estimasi durasi tersebut.

## Daftar Lengkap Rute & Berkas Sisi Pelanggan yang Wajib Diaudit (4 Gelombang)
Inspektur wajib memverifikasi **seluruh berkas di bawah ini** dengan bukti konkret (`file:baris`)—tidak boleh disampling sebagian:

### Gelombang 1 — Beranda, Katalog, Detail Produk, & Pre-Order
- **Rute & Views:**
  - `/` → `frontend/src/views/HomeView.vue`
  - `/menu` → `frontend/src/views/MenuView.vue`
  - `/menu/:slug` → `frontend/src/views/ProductDetailView.vue`
  - `/preorder` → `frontend/src/views/PreorderView.vue`
- **Komponen & Composable:**
  - `frontend/src/components/HomeBannerCarousel.vue`, `AppHeader.vue`, `OutletDrawer.vue`, `BottomNav.vue`, `FulfillmentSwitcher.vue`
  - `frontend/src/composables/useMenuCatalog.ts`, `frontend/src/components/menu/*`, `MenuFilterDrawer.vue`
  - `frontend/src/composables/useProductDetail.ts`, `frontend/src/components/product/ProductHeroInfoSection.vue`, `ProductCustomizationSection.vue`, `ShareMenuDrawer.vue`

### Gelombang 2 — Keranjang, Checkout, & Pembayaran
- **Rute & Views:**
  - `/checkout` → `frontend/src/views/CheckoutView.vue`
  - `/pembayaran/:id` → `frontend/src/views/PaymentView.vue`
- **Komponen, Composable, & Store:**
  - `frontend/src/components/QuickCartDrawer.vue`, `FloatingCartBar.vue`, `AddressMapSheet.vue`
  - `frontend/src/composables/useCartUndo.ts`, `useCheckoutDeliveryAndSlots.ts`, `useCheckoutPromosAndExitIntent.ts`, `useCheckoutSubmit.ts`
  - Seluruh 8 komponen di `frontend/src/components/checkout/*` (`CheckoutCartUpsellSection.vue`, `CheckoutExitIntentSheet.vue`, `CheckoutFulfillmentSection.vue`, `CheckoutPaymentSheet.vue`, `CheckoutPaymentSummarySection.vue`, `CheckoutPromoSheet.vue`, `CheckoutReceiverSheet.vue`, `CheckoutScheduleSheet.vue`)
  - `frontend/src/components/payment/*`
  - `frontend/src/stores/cart.ts`, `guestProfile.ts`, `location.ts`

### Gelombang 3 — Pelacakan, Riwayat Pesanan, Nota/Invoice, & Ulasan
- **Rute & Views:**
  - `/tracking/:id?` → `frontend/src/views/TrackingView.vue`
  - `/pesanan` → `frontend/src/views/OrdersView.vue`
  - `/invoice/:id?` → `frontend/src/views/InvoiceView.vue`
- **Komponen & Composable:**
  - `frontend/src/composables/useTrackingOrder.ts`, `useOrdersHistory.ts`
  - Seluruh komponen di `frontend/src/components/tracking/*` (`TrackingOrderSummaryCard.vue`, `TrackingSearchForm.vue`, `TrackingStatusCard.vue`, `TrackingReviewCard.vue`)
  - `frontend/src/components/orders/*`, `FloatingOrderBar.vue`, `OrderReviewModal.vue`

### Gelombang 4 — Promo, Akun Tamu, Notifikasi, & Primitif UI Bersama
- **Rute & Views:**
  - `/promo` → `frontend/src/views/PromoView.vue`
  - `/promo/:slug` → `frontend/src/views/PromoDetailView.vue`
  - `/akun` → `frontend/src/views/AccountView.vue`
  - `/notifikasi` → `frontend/src/views/NotificationsView.vue`
  - Fallback → `frontend/src/views/NotFoundView.vue`
- **Komponen, Store, & Router:**
  - `frontend/src/components/VoucherDetailSheet.vue`, `ProfileQuickDrawer.vue`
  - `frontend/src/components/BottomSheet.vue`, `NumericField.vue`, `TimePickerField.vue`, `DatePickerField.vue`, `ToastContainer.vue`
  - `frontend/src/stores/notifications.ts`, `toast.ts`, dan guard/rute publik di `frontend/src/router/index.ts`

## Tindakan yang disarankan (6 Dimensi Audit per Gelombang)
Untuk setiap gelombang dan setiap rute/modul, periksa 6 hal berikut dan catat bukti `file:baris`:
1. **Regresi & Fitur Tertinggal:** Bandingkan perilaku sekarang dengan `docs/project-brief.md`, `CHANGELOG.md`, dan `docs/contract/`. Cek tombol, input, filter, badge, banner, atau sheet yang pernah ada lalu hilang/terputus saat refactor.
2. **Integrasi End-to-End (UI → API → DB):** Lacak data yang dikirim UI vs DTO backend (`strict()` Zod) dan respons server yang dikembalikan vs yang benar-benar dipakai/ditampilkan UI (mis. `queueInfo`, `estimatedDurationMinutes`, `productDiscountTotal`, `completionNotes`, `customerNote`, `item.note`).
3. **Logika Bisnis & Edge Cases:**
   - Jam buka WIB (termasuk lewat tengah malam `closesNextDay`, hari libur/exception).
   - Pemilihan kurir termurah otomatis + perubahan koordinat pin peta + jarak batas kurir.
   - Aturan COD (batas nominal `minOrderAmount`/`maxOrderAmount`, `isPayOnFulfillmentSelected`, preset pecahan + validasi uang pas/lebih besar).
   - Jadwal ASAP vs Terjadwal (`delivery` dan `pickup`) vs `preorder` (`poBatch` + lead days).
   - Evaluasi promo & voucher (`isStackable` vs eksklusif, `payment_method`, `delivery`, `exit_intent`, kuota/kadaluwarsa, sinkronisasi `localStorage` vs server).
   - Idempotency checkout, guest access token pada `/pembayaran/:id`, `/tracking/:id`, dan `/invoice/:id` (termasuk fitur *Pesan Lagi / Reorder*).
   - Normalisasi & validasi input nomor WhatsApp ber-prefix `+62`.
4. **Sisa Dummy, Hardcode Kode Lama, & Dead Code:** Cari referensi usang `'cafe_courier'`, `'gosend_estimate'`, `'gopay_qris'`, `'bank_transfer'`, `'cash'`, data demo tersembunyi, prop/event tidak terpakai, atau komponen yatim.
5. **UI/UX & Anti-AI-Slop (Vercel Web Interface Guidelines):** Audit layout mobile-first (`360–430px`), potensi overflow horizontal/teks terpotong, aksesibilitas keyboard (`<button>` vs `<div>`, `aria-*`, focus ring), `tabular-nums` pada angka/harga/waktu, animasi GPU-only (`transform`/`opacity`, tanpa `transition: all`), serta nol input `type="number"`/`time`/`date` native.
6. **Rencana Phase-Gating Perbaikan:** Kelompokkan seluruh temuan berdasarkan tingkat keparahan (**KRITIS / TINGGI / SEDANG / RENDAH**) lalu susun ke dalam batch eksekusi bertahap (`<= 3–4` file atau `<= 200` baris per fase) untuk diajukan ke user sebelum diserahkan ke `role-frontend` / `role-backend`.

## Di luar cakupan
- **DILARANG KERAS mengubah satu baris kode pun** (kode aplikasi frontend, backend, maupun skema/migrasi DB).
- Tidak menyentuh data production ataupun mengedit baris database development lokal.
- Tidak mengaudit halaman internal Admin/Kurir secara menyeluruh, kecuali memeriksa titik temu kontrak/parsing data yang berasal dari pesanan pelanggan (mis. parsing `customerNote` vs tag `[COD ...]`, tampilan `item.note`, `deliveryTimingType`, dsb.).

## Kriteria selesai
1. Laporan audit lengkap tersimpan di `docs/reports/YYYY-MM-DD-inspektur-customer-full-audit.md` (menyesuaikan tanggal sesi pelaksanaan).
2. Terdapat checklist bukti untuk **seluruh 13 rute pelanggan**, composable/store terkait, dan ke-7 temuan baseline yang dikonfirmasi user—lengkap dengan `file:baris` dan status (`OK` / `BUG` / `TERTINGGAL` / `INKONSISTEN`).
3. Terdapat rekap temuan terklasifikasi (**KRITIS / TINGGI / SEDANG / RENDAH**), atribusi terbuka standar rujukan (Vercel Web Interface Guidelines), dan usulan urutan batch perbaikan *Phase-Gating* yang siap disetujui user untuk pembuatan handoff eksekusi berikutnya.

## Disetujui user
ya
