# Laporan Tahap S1 — Perbaikan Promo Dinamis, Persistensi Keranjang, & Filter Voucher

- **Peran:** `role-backend` & `role-frontend`
- **Tanggal:** 2026-11-27
- **Referensi:** [2026-11-27-inspektur-deep-audit-admin-customer-gaps.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-27-inspektur-deep-audit-admin-customer-gaps.md) (`[A1]`, `[A2]`, `[B1]`, `[B2]`)

## Ringkasan Perubahan
1. **`[A1]` DTO Promo & Pricing Dinamis (Backend):**
   - [promotions.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.dto.ts): mengubah `deliveryType`, `paymentMethodCode`, `applicableCourier`, dan `targetPaymentMethod` dari enum lama hardcoded (`cafe_courier`/`gosend_estimate`/`gopay_qris`) menjadi kode string dinamis (`z.string().trim().max(50)`).
   - [pricing.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.dto.ts#L51) & [orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts#L107): membuka kode dinamis & memperhalus pesan error pengiriman.
2. **`[A2]` Persistensi Keranjang Belanja di `localStorage`:**
   - [cart.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/cart.ts): menambahkan `loadPersistedCartItems()` & `savePersistedCartItems()` pada key `sangray_cart_items_v1` dengan serialisasi aman `BigInt` → string & re-hidrasi `sanitizeCartItem()`. Refresh browser di halaman Checkout tidak lagi mengosongkan keranjang.
   - [cart.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/tests/cart.spec.ts): membersihkan `localStorage` di `beforeEach`.
3. **`[B1]` Urutan & Status Disabled Voucher di Checkout:**
   - [CheckoutPromoSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/checkout/CheckoutPromoSheet.vue): mengurutkan voucher yang memenuhi syarat di paling atas (`sortedVoucherList`), sedangkan voucher yang belum memenuhi minimal belanja ditaruh di bawah dengan status `:disabled` (tidak bisa diklik), ikon gembok, dan badge *"Belum Memenuhi Syarat"*.
4. **`[B2]` Sanitasi Pesan Error Teknis Promo:**
   - [useCheckoutPromosAndExitIntent.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCheckoutPromosAndExitIntent.ts#L294-L304): menyaring pesan validasi Zod teknis agar tidak tampil mentah ke pelanggan.

## Bukti Verifikasi
- Backend: `npm run lint && npm run build` (0 error) + unit tests `orders-checkout-dto.spec.js` & `structured-pricing.spec.js` → **PASS**.
- Frontend: `npm run verify:fe` (`vue-tsc --noEmit`, `vitest run` **18/18**, `vue-tsc -b && vite build`) → **PASS**.
