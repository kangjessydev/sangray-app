# Brief Handoff: Penyempurnaan UX Expired & Awaiting Verification di Pembayaran & Tracking V2

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-17
- **Status:** `open`
- **Prioritas:** Normal-Tinggi (sesuai keputusan UX bersama user)

## Konteks
User menyetujui rekomendasi UX untuk dua skenario di alur pembayaran V2:
1. Saat countdown pembayaran habis (`isExpired`).
2. Saat user sudah menekan **Saya Sudah Bayar** / **Kirim Bukti Pembayaran** dan pesanan menunggu konfirmasi admin (`awaiting_payment`).

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/CheckoutV2View.vue` (Snapshot item untuk Pesan Ulang)
- Pada `pendingSnapshot.items` di `handleSubmitCheckout()`, ikut sertakan metadata cart yang dibutuhkan untuk fitur "Pesan Ulang" (seperti `productId`, `variantId`, `productSlug`, `unitPrice`, `imageUrl`, `note`, `selectedAddons`) selain `id`, `productNameSnapshot`, `variantNameSnapshot`, `quantity`, `subtotal`.

### 2. `frontend/src/views/PaymentV2View.vue` (UX Expired & Re-upload)
- **Saat countdown habis (`remainingSeconds <= 0`):**
  - Jika status order belum `awaiting_payment` / `paid`, perbarui status order di `localStorage` (`sangray_v2_pending_payment_${id}`) menjadi `'cancelled'` (dengan keterangan `cancelReason: 'payment_expired'`).
  - Tampilkan kartu/banner *Expired* yang tenang (nuansa amber/netral, tidak agresif) dengan penjelasan: waktu pembayaran habis, pesanan dibatalkan otomatis, dan tidak ada dana terpotong jika belum transfer.
  - Sediakan tombol utama **"Pesan Ulang"**: jika `order.items` memiliki data item yang cukup, pulihkan ke `useCartStore()` lalu arahkan ke `/v2/checkout`; jika tidak (mis. link demo), arahkan ke `/v2/menu`.
  - Sediakan tautan sekunder **"Sudah terlanjur bayar? Hubungi Kasir (WhatsApp)"** yang membuka `https://wa.me/6281234567890?text=...` dengan teks otomatis berisi nomor order dan nominal.
  - Simpan tautan kecil/halus *"Reset Timer (Mode Demo)"* agar pengujian tetap mudah.
- **Dukungan Unggah Ulang Bukti:**
  - Jika halaman pembayaran dibuka kembali untuk order berstatus `awaiting_payment` dengan metode `bank_transfer` (mis. dari tombol *Unggah Ulang Bukti* di halaman Tracking), izinkan user mengganti/mengunggah ulang bukti transfer (jangan langsung terkunci oleh timer expired jika `status === 'awaiting_payment'`).

### 3. `frontend/src/views/TrackingV2View.vue` (UX Awaiting Verification & Expired)
- **Untuk status `awaiting_payment` (*Menunggu Verifikasi Kasir*):**
  - Tampilkan banner *Reassurance-First* dengan poin jelas:
    - *"Pesanan tidak akan dibatalkan otomatis selama sedang dicek kasir."*
    - Estimasi waktu pengecekan: *"Estimasi verifikasi kasir: 1–5 menit pada jam operasional."*
  - Sediakan 2 aksi bantuan di dalam/bawah banner:
    - **"Hubungi Kasir (WhatsApp)"** (pre-filled nomor pesanan).
    - Khusus `bank_transfer`: **"Ganti / Unggah Ulang Bukti"** yang mengarah ke `/v2/pembayaran/${orderData.orderNumber}`.
- **Untuk status `cancelled` (`payment_expired`):**
  - Tampilkan status yang jelas (*Pesanan Dibatalkan Otomatis — Batas Waktu Pembayaran Berakhir*) beserta tombol **"Pesan Ulang"** menuju `/v2/menu`.

## Batasan
- Tetap Frontend-only + `localStorage`.
- Jangan sentuh `src/` (backend), `Admin*`, maupun `CourierV2View.vue`.
- Gunakan ikon Lucide yang konsisten dengan V2 (tanpa emoji).

## Verifikasi
- Jalankan `npm --prefix frontend run build` dan pastikan exit code `0`.
