# Brief: Halaman Pembayaran V2 (`/v2/pembayaran/:id`), Perbaikan Flow Checkout → Tracking → Invoice, & Preview Bukti di Admin

- **Untuk:** role-frontend   **Dari:** role-asisten   **Tanggal:** 2026-11-17
- **Disetujui user:** ya

## Tujuan
Membangun halaman Pembayaran V2 (`/v2/pembayaran/:id`) bergaya Xendit versi Sangray untuk metode Non-COD (QRIS & Transfer Bank), memperbaiki alur pasca-checkout agar COD langsung ke Tracking dan Non-COD ke Pembayaran lalu Tracking, menyediakan akses `Lihat Struk / Invoice` di halaman Tracking, serta menampilkan preview bukti transfer pada BottomSheet `Verifikasi Pembayaran` di Admin.

## Konteks
- Hasil diskusi arsitektur flow oleh `/role-asisten` dan disetujui user pada 2026-11-17.
- Tetap **Frontend-only + data dummy / `localStorage`** (tidak mengubah backend `src/`).
- `App.vue`: pastikan `/v2/pembayaran/` masuk dalam `isV2SubPage()` agar `V2BottomNav` pelanggan tersembunyi di halaman pembayaran.

## Yang diminta
1. **`frontend/src/views/PaymentV2View.vue` (Route `/v2/pembayaran/:id`, `name: 'payment-v2'`):**
   - Gaya V2 (`#F3F7F4` background, topbar menyatu `#F3F7F4/95`, kartu `rounded-3xl`, inner box `#F7FAF8`, tombol `rounded-full`, `tabular-nums`, tanpa emoji — hanya ikon Lucide).
   - Muat data order dari `localStorage` (`sangray_v2_pending_payment_${id}` atau fallback dummy agar route `/v2/pembayaran/demo-qris` & `/v2/pembayaran/demo-transfer` juga bisa langsung diuji).
   - **Header & Countdown Timer:** Nomor order `#SG-...`, badge countdown batas bayar (`15:00` untuk `gopay_qris`, `30:00` untuk `bank_transfer`), dan **Total Tagihan** besar + tombol **`Salin Nominal`**.
   - **Mode `QRIS` (`gopay_qris`):**
     - Tampilkan gambar QRIS Sangray (SVG/canvas QRIS hardcode sementara yang bersih & bisa diunduh), tombol **`Unduh QRIS`** (download file PNG/SVG), akordion **Petunjuk Pembayaran QRIS**, dan tombol utama **`Saya Sudah Bayar`** (tanpa wajib upload bukti).
   - **Mode `Transfer Bank` (`bank_transfer`):**
     - Kartu **Rekening Tujuan** (mis. BCA `7750-1234-56` a.n. `Sangray Cafe Indonesia`) + tombol **`Salin No. Rekening`**, akordion **Petunjuk Transfer**, dan **Wajib Upload Bukti Transfer** (input gambar `accept="image/*"`, preview thumbnail + tombol ganti, validasi wajib ada gambar) + tombol **`Kirim Bukti Pembayaran`**.
   - Setelah klik `Saya Sudah Bayar` / `Kirim Bukti Pembayaran`: simpan bukti & status ke `localStorage` (`sangray_v2_payment_proofs`), tampilkan toast sukses, dan arahkan ke `/v2/tracking/${id}`.
2. **`frontend/src/router/index.ts` & `frontend/src/App.vue`:**
   - Daftarkan route `/v2/pembayaran/:id` (`name: 'payment-v2'`).
   - Tambahkan `path.startsWith('/v2/pembayaran/')` ke `isV2SubPage()` di `App.vue`.
3. **`frontend/src/views/CheckoutV2View.vue` (Perbaikan Flow Pasca-Checkout):**
   - Saat order berhasil dibuat (atau fallback demo):
     - Jika `paymentMethodCode === 'cash'` (COD): arahkan langsung ke **`/v2/tracking/${orderId}`** (bukan `/v2/invoice/${orderId}`).
     - Jika Non-COD (`gopay_qris` atau `bank_transfer`): simpan payload ringkas order ke `localStorage` (`sangray_v2_pending_payment_${orderId}`) lalu arahkan ke **`/v2/pembayaran/${orderId}`**.
4. **`frontend/src/views/TrackingV2View.vue`:**
   - Tambahkan tombol/tautan **`Lihat Struk / Invoice`** menuju `/v2/invoice/${orderId}` (dengan query token jika ada) agar pelanggan bisa membuka invoice dari halaman Tracking.
   - Pastikan status `awaiting_payment` / `menunggu verifikasi` tampil jelas (*Menunggu Verifikasi Kasir*).
5. **`frontend/src/views/AdminOrdersV2View.vue` & `frontend/src/utils/adminOrderHelpers.ts`:**
   - Tambahkan contoh `paymentProofUrl` (atau baca dari `localStorage` `sangray_v2_payment_proofs` + SVG/data-URI struk transfer dummy untuk `ord-demo-1005`) sehingga di BottomSheet `Verifikasi Pembayaran`, thumbnail bukti transfer tampil dan bisa diketuk untuk perbesar!

## Di luar cakupan
- Tidak mengubah backend (`src/`), database, maupun `CourierV2View.vue`.

## Kriteria selesai
1. `/v2/pembayaran/:id` (QRIS & Transfer Bank) tampil rapi bergaya V2, bisa diuji langsung, dan mengarahkan ke `/v2/tracking/:id`.
2. Checkout COD langsung ke `/v2/tracking/:id`; Checkout Non-COD ke `/v2/pembayaran/:id`.
3. `TrackingV2View.vue` memiliki akses ke `/v2/invoice/:id`, dan Admin BottomSheet `Verifikasi Pembayaran` menampilkan preview bukti transfer.
4. `npm --prefix frontend run build` (`vue-tsc -b && vite build`) keluar dengan exit code `0`.

## Pertanyaan terbuka
- Tidak ada.
