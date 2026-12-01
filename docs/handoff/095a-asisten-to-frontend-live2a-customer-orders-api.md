---
id: 095a-asisten-to-frontend-live2a-customer-orders-api
from: role-asisten
to: role-frontend
status: open
date: 2026-11-23
---

# Handoff 095a: Fase Live-2A — Customer Transaksi 100% PostgreSQL (`CheckoutV2View`, `PaymentV2View`, `TrackingV2View`, `OrdersV2View`)

## Konteks
Fase Live-1A & Live-1B telah menyambungkan seluruh Katalog Admin & Customer ke PostgreSQL dengan UUID asli.
Pada Fase Live-2A ini, kita hapus seluruh *silent fallback* `localStorage` pada alur transaksi Customer sehingga setiap pesanan, pembayaran, tracking, dan daftar pesanan benar-benar membaca & menulis ke PostgreSQL via Backend API!

## Kontrak Endpoint Backend Aktual (WAJIB baca `src/modules/orders/orders.dto.ts` & `orders.module.ts`)
- `POST /checkout` (header `Idempotency-Key`, payload sesuai `checkoutSchema` Zod `.strict()` — periksa field persisnya di `orders.dto.ts` agar tidak ditolak Zod!)
- `GET /orders/:orderNumber?token=...` (mengembalikan detail order lengkap dari PostgreSQL termasuk `status`, `paymentStatus`, `paymentProofUrl`, `paymentSubmittedAt`, `prepEstimateMinutes`, `items`, `delivery`, `statusHistories`)
- `POST /orders/:orderNumber/payment-proof` (`{ paymentProofUrl?, accessToken? }`)
- `GET /payments/instructions/:orderNumber`

## Prinsip Storage yang Benar (Sesuai Keputusan Arsitektur)
- **`localStorage` (`sangray_v2_user_orders`) HANYA sebagai indeks bookmark guest browser** (`{ orderNumber, accessToken, createdAt, status?, ... }` untuk mengingat pesanan apa saja yang pernah dibuat di browser ini agar bisa di-fetch ulang dari PostgreSQL).
- **Sumber kebenaran status, harga, & bukti bayar adalah 100% PostgreSQL API.** DILARANG menelan error API dengan `catch {}` lalu membuat order palsu di `localStorage`!

## Ruang Lingkup Fase Live-2A (4 View)

### 1. `frontend/src/views/CheckoutV2View.vue`
- Pada `handleSubmitCheckout()`:
  - Baca `src/modules/orders/orders.dto.ts` (`checkoutSchema`) agar bentuk payload `POST /checkout` 100% cocok (termasuk UUID `productId`/`variantId`/`addonOptionIds`, `orderType`, `paymentMethodCode`, `delivery`, `promoCode`, `customerName`, `customerPhone`, `customerEmail`, `customerNotes`, `deliveryTimingType`, `deliverySlotStart`, `deliverySlotEnd`).
  - **HAPUS *silent fallback* `catch {}` yang membuat order palsu di `localStorage` bila `POST /checkout` gagal!** Tampilkan toast error jujur dari server agar user/developer langsung tahu jika ada error validasi atau server mati.
  - Saat `POST /checkout` **berhasil**:
    - Simpan indeks guest (`orderNumber`, `accessToken`, status & ringkasan terbaru dari response server) ke `sangray_v2_user_orders` & panggil `notifyV2OrdersUpdated()` (agar `V2FloatingOrderBar` & `OrdersV2View` tahu daftar `orderNumber` milik browser ini).
    - Kosongkan keranjang (`cartStore.clearCart()`) & `saveSelectedCheckoutVoucherCode(null)`.
    - Arahkan non-cash (`qris` / `bank_transfer`) ke `/pembayaran/${orderNumber}?t=${accessToken}`, dan `cash` (COD) langsung ke `/tracking/${orderNumber}?t=${accessToken}`.

### 2. `frontend/src/views/PaymentV2View.vue`
- Saat `loadOrder()`:
  - Muat detail order nyata dari **`GET /orders/:orderNumber?token=...`** (bila token tidak ada di query, cek indeks `sangray_v2_user_orders` untuk `accessToken` order tersebut).
  - Muat instruksi pembayaran dari `GET /payments/instructions/:orderNumber` bila perlu.
  - Tampilkan loading state & error/not-found state jujur bila API gagal atau order tidak ditemukan.
- Saat `handleSubmitPayment()` (klik *"Saya Sudah Bayar"* / kirim bukti transfer):
  - **Wajib berhasil ke `POST /orders/:orderNumber/payment-proof`** — **HAPUS *silent fallback* `catch {}`!** Jika API gagal, tampilkan toast error spesifik dan JANGAN redirect ke Tracking.
  - Bila berhasil: perbarui cache status/indeks lokal (`sangray_v2_user_orders` + `notifyV2OrdersUpdated()`) agar `V2FloatingOrderBar` langsung muncul, lalu `router.replace('/tracking/...')`.

### 3. `frontend/src/views/TrackingV2View.vue`
- Ganti `[FRONTEND-ONLY MODE]` pembacaan `localStorage` dengan fetch nyata ke **`GET /orders/:orderNumber?token=...`** dari PostgreSQL!
- Perbarui status terbaru ke indeks `sangray_v2_user_orders` + `notifyV2OrdersUpdated()` setiap kali data order berhasil di-fetch (sehingga `V2FloatingOrderBar` & `OrdersV2View` selalu sinkron dengan status terbaru dari Kasir/Kurir!).
- Tambahkan polling ringan (misal setiap 15 detik selama status bukan `completed`/`cancelled`, dengan cleanup di `onUnmounted`) atau tombol refresh agar perubahan status dari Kasir/Kurir otomatis muncul di Tracking!

### 4. `frontend/src/views/OrdersV2View.vue`
- Ambil daftar indeks `{ orderNumber, accessToken }` milik browser guest dari `sangray_v2_user_orders`, lalu **refresh status & detail terbaru masing-masing order dari PostgreSQL (`GET /orders/:orderNumber?token=...`)** saat mount / focus!
- Sinkronkan hasil terbaru dari server ke `sangray_v2_user_orders` + `notifyV2OrdersUpdated()` sehingga status di tab *Sedang Berjalan* dan *Riwayat Selesai* (termasuk badge `completed` untuk rating inline!) selalu 100% sesuai PostgreSQL.

## Verifikasi Fase Live-2A
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-23-frontend-live2a-customer-orders-api.md`.
