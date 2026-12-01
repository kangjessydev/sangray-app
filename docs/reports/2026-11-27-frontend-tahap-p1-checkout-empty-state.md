# Laporan Tahap P1 — Perbaikan Checkout Saat DB Kosong / Metode Belum Dibuat

- **Peran:** `role-backend` & `role-frontend`
- **Tanggal:** 2026-11-27
- **Referensi:** [111-asisten-to-team-checkout-empty-and-admin-forms-backlog.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/111-asisten-to-team-checkout-empty-and-admin-forms-backlog.md)

## Ringkasan Perubahan
1. **Backend — [pricing.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.service.ts#L189-L275):**
   - Menambahkan pengecekan bila `deliveryMethods.length === 0` dengan pesan ramah pelanggan (*"Layanan pesan antar belum tersedia saat ini. Silakan pilih Ambil Sendiri atau hubungi kasir kafe."*).
   - Menghapus pesan error kode teknis mentah `"Metode pengiriman '${dto.preferredDeliveryType}' tidak ditemukan"`. Bila `preferredDeliveryType` tidak ditemukan di DB namun ada metode aktif lain, otomatis memilih metode aktif pertama.
2. **Frontend Composable — [useCheckoutDeliveryAndSlots.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCheckoutDeliveryAndSlots.ts):**
   - Menambahkan `fetchPublicShippingMethodsFromApi()`, `publicShippingMethods`, dan `hasLoadedShippingMethods` dari `GET /api/v1/shipping-methods`.
   - `isPickupActive` dan `isDeliveryActive` kini 100% mengikuti metode aktif nyata di PostgreSQL (bukan default `localStorage`).
   - Melewati pemanggilan `/pricing/delivery-quote` saat `isDeliveryActive` bernilai `false`, serta menghapus angka ongkir fiktif (`Rp 5.000` / `Rp 12.000`) saat belum ada quote server.
3. **Frontend Fulfillment UI — [CheckoutFulfillmentSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/checkout/CheckoutFulfillmentSection.vue):**
   - Menghapus seluruh blok kartu fallback hardcoded *Kurir Kafe Rp 5.000* & *Estimasi GoSend Rp 12.000* (`-136` baris).
   - Menambahkan *empty state* jujur saat 0 metode pengiriman aktif, saat pin peta belum ditandai, atau saat quote sedang dimuat.
4. **Frontend Payment Sheet & Submit — [CheckoutPaymentSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/checkout/CheckoutPaymentSheet.vue), [useCheckoutSubmit.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCheckoutSubmit.ts), & [CheckoutView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue):**
   - Menghapus blok fallback pembayaran hardcoded (*QRIS/GoPay*, *Transfer Bank*, *COD*) (`-71` baris) dan menggantinya dengan *empty state* jujur.
   - Menambahkan `hasLoadedPaymentMethods` agar label pembayaran menampilkan `'Belum tersedia'` dan tombol **Pesan Sekarang** dinonaktifkan bila 0 metode pengiriman atau 0 metode pembayaran aktif di DB, sekaligus mendukung validasi kode metode pembayaran dinamis custom dari admin.

## Bukti Verifikasi
- Backend: `npm run lint && npm run build && node --test dist/modules/pricing/structured-pricing.spec.js` → **PASS** (`5/5` tests).
- Frontend: `npm run verify:fe` (`vue-tsc --noEmit`, `vitest run`, `vue-tsc -b && vite build`) → **PASS** (`18/18` tests, 0 TS errors).
- `CHANGELOG.md` diperbarui pada bagian `[Unreleased]` → `Dihapus & Alasan`.
