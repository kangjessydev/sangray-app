# Laporan Pengerjaan `role-frontend`: Fase Live-2A — Customer Transaksi 100% PostgreSQL API

- **Tanggal:** 2026-11-23
- **Peran:** `role-frontend`
- **Handoff Acuan:** [095a-asisten-to-frontend-live2a-customer-orders-api.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/095a-asisten-to-frontend-live2a-customer-orders-api.md)
- **Kontrak Backend Diverifikasi:** [orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts), [orders.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.module.ts), [orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts), [payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts)

---

## Ringkasan Perubahan

Seluruh alur transaksi pelanggan (*Checkout → Pembayaran → Pelacakan → Daftar Pesanan*) kini terhubung 100% ke Backend PostgreSQL API tanpa *silent fallback* `localStorage`. Penyimpanan `localStorage` (`sangray_v2_user_orders`) diposisikan ketat sebagai indeks bookmark guest browser (`{ orderNumber, accessToken, ... }`) yang selalu disegarkan dari respons aktual PostgreSQL.

| File | Perubahan Baris | Inti Perubahan |
|---|---|---|
| [CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue) | `+74 / -143` (net `-69`) | Menyelaraskan payload `POST /checkout` dengan `checkoutSchema` Zod (UUID `productId`/`variantId`/`addonOptionId`, `deliveryTimingType` mendukung `'asap' \| 'scheduled' \| 'preorder'`, `Idempotency-Key`); menghapus silent fallback `catch {}` dan generator order lokal palsu; menampilkan error server jujur via banner & toast; menyimpan indeks guest dari respons server ke `sangray_v2_user_orders` + `notifyV2OrdersUpdated()`. |
| [PaymentV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue) | `+231 / -200` (net `+31`) | Mengubah `loadOrder()` menjadi async fetch ke `GET /orders/:orderNumber?token=...` + `GET /payments/instructions/:orderNumber?token=...` (fallback lookup token dari indeks guest bila `?t=` absen); menambahkan loading state, error/not-found state jujur + tombol *Coba Muat Ulang*; menghapus silent fallback pada `POST /orders/:orderNumber/payment-proof` agar kegagalan API tidak pernah mengalihkan user ke Tracking; menyinkronkan indeks guest tanpa menyimpan base64 besar ke `localStorage`. |
| [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue) | `+222 / -246` (net `-24`) | Menghapus `[FRONTEND-ONLY MODE]` (`loadLocalPendingOrder`, `DEMO_ORDER`, `fillDemoOrder`) dan menggantinya dengan `GET /orders/:orderNumber?token=...`; menyinkronkan status terbaru ke `sangray_v2_user_orders` + `notifyV2OrdersUpdated()`; menambahkan polling ringan 15 detik selama status non-terminal (`completed`/`cancelled`) dengan penjagaan `document.visibilityState` & cleanup penuh di `onUnmounted()`, refresh saat window `focus`, dan tombol *Perbarui* manual. |
| [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue) | `+94 / -9` (net `+85`) | Menambahkan `refreshOrdersFromServer()` saat mount, window `focus` (throttled 5 detik), dan tombol segarkan manual untuk me-refresh hingga 25 pesanan guest dari `GET /orders/:orderNumber?token=...` via `Promise.allSettled`, lalu menyinkronkan status & detail terbaru PostgreSQL ke `sangray_v2_user_orders` + `notifyV2OrdersUpdated()`. |

---

## Verifikasi Kontrak Payload Backend (Zod)

1. **`POST /checkout`** ([CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L776-L824) ↔ [orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts#L21-L94)):
   - Header `Idempotency-Key` wajib dikirim.
   - `customerName`, `customerPhone` (cleaned regex `^(\+62|62|0)[0-9]{8,15}$`), `customerNote`, `orderType`, `deliveryTimingType`, `deliverySlotStart`, `deliverySlotEnd`, `deliveryAddress`, `latitude`, `longitude`, `deliveryType`, `paymentMethodCode`, `promoCode`, dan `items` (`productId`, `variantId` opsional tanpa string kosong, `quantity` integer >= 1, `note` trim opsional, `addons: [{ addonOptionId }]`) 100% cocok dengan `checkoutSchema`.
2. **`GET /orders/:orderNumber?token=...`** ([orders.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.module.ts#L104-L129)):
   - Dipanggil dengan query `token` ter-encode pada [PaymentV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue#L334-L336), [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue#L171-L173), dan [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue#L338-L341).
3. **`POST /orders/:orderNumber/payment-proof`** ([PaymentV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue#L561-L573) ↔ [orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts#L163-L175)):
   - Mengirim `{ paymentProofUrl: proofPreviewUrl.value || null, accessToken }` + query `?token=...` sesuai `submitPaymentProofSchema`.

---

## Bukti Verifikasi Build

Perintah:
```bash
cd frontend && npm run build
```

Hasil:
- **Exit code:** `0` (`vue-tsc -b && vite build`)
- `✓ 2407 modules transformed.`
- `✓ built in 17.82s`
- Chunk hasil build:
  - `CheckoutV2View-CcYqBGBv.js`: `62.57 kB` (gzip `16.80 kB`)
  - `PaymentV2View-DPcu27es.js`: `36.24 kB` (gzip `11.01 kB`)
  - `TrackingV2View-jYs0nCmA.js`: `33.60 kB` (gzip `10.10 kB`)
  - `OrdersV2View-BSps0LAS.js`: `29.08 kB` (gzip `9.28 kB`)

---

## Checklist SOP

- [x] Kontrak Zod backend (`orders.dto.ts`, `orders.module.ts`, `payments.module.ts`) diverifikasi sebelum mengubah kode.
- [x] Seluruh silent fallback `localStorage` pada alur Checkout, Payment Proof, dan Tracking telah dihapus.
- [x] Polling 15 detik & event listener `focus` di `TrackingV2View.vue` serta `OrdersV2View.vue` dibersihkan di `onUnmounted()`.
- [x] `cd frontend && npm run build` (`vue-tsc -b && vite build`) lulus dengan **exit code 0**.
- [x] `CHANGELOG.md` bagian `[Unreleased]` (`Dihapus & Alasan` & `Diubah`) telah diperbarui.
- [ ] Uji E2E langsung dengan server backend + PostgreSQL aktif: *belum terverifikasi* (menunggu verifikasi integrasi/inspektur).
