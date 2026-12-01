# Brief Handoff: Putus Koneksi Backend di User V2 (Mode Frontend-Only)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-17
- **Status:** `open`
- **Prioritas:** Tinggi (memblokir pengujian user di alur Checkout -> Pembayaran -> Tracking -> Invoice)

## Latar Belakang
Saat ini beberapa halaman user V2 masih memanggil API backend (`request(...)` dari `@/api/client`), terutama `POST /checkout` di `CheckoutV2View.vue`, sehingga pengujian frontend gagal ketika backend/database bermasalah. User meminta koneksi ke backend di sisi user V2 diputus sementara agar seluruh alur belanja dapat diuji 100% di frontend menggunakan `localStorage` dan data dummy.

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/CheckoutV2View.vue`
- **Putus `request('/checkout')` di `submitOrder()`:**
  - Jangan memanggil `request('/checkout', ...)`.
  - Buat `orderId` dummy dengan format `SG-${YYYYMMDD}-${random4Digit}` (mis. `SG-20261117-4821`) dan `rawAccessToken` dummy (mis. `demo-token-${Date.now()}`).
  - Bangun `pendingSnapshot` lengkap (sertakan juga `paymentMethodCode`, `subtotal`, `deliveryFee`, `discountAmount`, `promoCode`, `totalAmount`, `customerName`, `customerPhone`, `orderType`, `deliveryAddress`, `notes`, `createdAt`, `status: isCod ? 'placed' : 'awaiting_payment'`, `items` beserta varian/catatan).
  - **Simpan `pendingSnapshot` ke `localStorage` (`sangray_v2_pending_payment_${orderId}`) untuk SEMUA metode pembayaran** (baik `cash`/COD maupun `gopay_qris`/`bank_transfer`), agar halaman Tracking dan Invoice dapat membacanya langsung.
  - Kosongkan keranjang (`cartStore.clearCart()`), lalu arahkan:
    - `cash` (COD) → `/v2/tracking/${orderId}`
    - Non-COD (`gopay_qris` / `bank_transfer`) → `/v2/pembayaran/${orderId}`
- **Putus `request('/promotions/validate')` di `applyPromo()`:**
  - Validasi kode promo langsung terhadap `AVAILABLE_PROMOS` lokal (cek `minSubtotal` dan hitung diskonnya), tanpa memanggil API backend.

### 2. `frontend/src/views/TrackingV2View.vue` & `frontend/src/views/InvoiceV2View.vue`
- Pastikan keduanya membaca dari `localStorage` (`sangray_v2_pending_payment_${id}` + `sangray_v2_payment_proofs`) serta mendukung fallback data demo lokal **tanpa** memanggil `request('/orders/...')` ke backend.
- Jika ID tidak ditemukan di `localStorage` maupun demo preset, tampilkan pesan ramah bahwa pesanan tidak ditemukan di penyimpanan lokal browser (mode frontend-only).

### 3. Halaman User V2 Lainnya (`HomeV2View.vue`, `PreorderV2View.vue`, `PromoV2View.vue`, `PromoDetailV2View.vue`)
- Matikan panggilan `request(...)` ke backend pada halaman-halaman tersebut (tandai dengan komentar `// [FRONTEND-ONLY MODE]`) dan pastikan tetap merender fallback data dummy/kosong secara bersih tanpa error konsol atau spinner menggantung.

## Batasan
- **Hanya ubah sisi user V2 di `frontend/`**.
- **Jangan sentuh** `src/` (backend), halaman `Admin*`, maupun `CourierV2View.vue`.
- Pastikan kode tetap bersih, rapi, dan sesuai gaya V2.

## Kriteria Selesai & Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan keluar dengan **exit code `0`**.
- Laporkan daftar file yang diubah serta hasil verifikasi build.
