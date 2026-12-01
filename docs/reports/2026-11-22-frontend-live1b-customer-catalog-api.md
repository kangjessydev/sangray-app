# Laporan Pelaksanaan `role-frontend`: Fase Live-1B — Koneksi 100% PostgreSQL API untuk Customer Katalog

- **Tanggal:** 2026-11-22
- **Peran:** `role-frontend`
- **Handoff Acuan:** [094b-asisten-to-frontend-live1b-customer-catalog-api.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/094b-asisten-to-frontend-live1b-customer-catalog-api.md)
- **Status:** Selesai & Terverifikasi (`vue-tsc -b && vite build` exit code 0)

---

## Ringkasan Perubahan

Seluruh halaman dan komponen Customer yang membaca daftar produk/kategori telah diputus dari `loadV2Products()` / `loadV2Categories()` (`localStorage`) dan disambungkan ke PostgreSQL API melalui `fetchPublicCatalog()` dan `fetchPublicProductBySlug()` di [v2CatalogApi.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2CatalogApi.ts). Seluruh pemanggilan `cartStore.addItem(...)` kini mengirim UUID asli PostgreSQL (`product.id`, `variant.id`, `option.id`) sesuai syarat validasi `POST /checkout`.

### 1. Customer Core Catalog Views
- [HomeV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeV2View.vue): Mengganti `loadV2Categories()` & `loadV2Products()` dengan `fetchPublicCatalog()`, menambahkan skeleton loading 2-kolom zero-CLS dan error state jujur + tombol *Coba Lagi*. Quick-add kini mengirim `productId: product.id` (UUID) dan `productSlug: product.slug`. Favorit guest (`sangray_v2_favorite_products`) tetap di `localStorage`.
- [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue): Mengganti `loadV2Categories()` & `loadV2Products()` dengan `fetchPublicCatalog()`, menambahkan skeleton loading list dan error state jujur + tombol *Coba Lagi*. Quick-add mengirim `productId: product.id` (UUID), `productSlug: product.slug`, dan `variantId: defaultVariant?.id` (UUID).
- [ProductDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/ProductDetailV2View.vue): Mengganti `loadV2Products()`/`loadV2Categories()` dengan `fetchPublicProductBySlug(slug)` (beserta fallback pencocokan UUID jika tautan lama memakai UUID), menambahkan skeleton loading `aspect-[16/11]`, error state jujur + tombol *Coba Lagi*, serta not-found state 404. `handleAddToCart()` mengirim `productId: prod.id` (UUID), `productSlug: prod.slug`, `variantId` (UUID), dan `selectedAddons[].optionId` (UUID).
- [PreorderV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PreorderV2View.vue): Mengganti `loadV2Products()` dengan `await fetchPublicCatalog({ availableOnly: true })` lalu memfilter `isActive && isAvailable && isPreorder`. Mengubah pencocokan `getProductCartCount`, `existingItem`, dan `addModalToCart` agar menggunakan `prod.id` (UUID) serta menyimpan `productSlug: prod.slug`.

### 2. Customer Transaksi, Upsell, Promo, & Reorder
- [CheckoutCartUpsellSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutCartUpsellSection.vue): Mengganti `loadV2Products()` dengan `await fetchPublicCatalog({ availableOnly: true })` pada `onMounted` (sembunyi rapi bila kosong/error), menyertakan `id` (UUID) serta `defaultVariantId` (UUID) pada `CheckoutUpsellProduct`.
- [CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue), [V2QuickCartDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2QuickCartDrawer.vue), & [types/index.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/types/index.ts): Menambahkan `productSlug?: string` pada `CartItem`, memperbarui `handleQuickUpsell` agar mengirim `productId: item.id` (UUID) & `variantId: item.defaultVariantId` (UUID), serta memperbarui `handleEditCartItem`/`handleEditItem` agar menavigasi dengan `item.productSlug || item.productId`.
- [PromoV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoV2View.vue) & [PromoDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoDetailV2View.vue): Mengganti `loadV2Products()`/`loadV2Categories()` dengan `fetchPublicCatalog({ availableOnly: true })`, mengganti hardcode `categoryId === 'cat-paket'` di `PromoDetailV2View.vue` dengan deteksi kategori kombo dinamis dari API, serta mengirim `productId: product.id` (UUID) & `productSlug: product.slug`.
- [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue) & [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue): Mengubah `handleReorder()` dan `handleReorderCancelled()` menjadi `async` menggunakan `await fetchPublicCatalog({ availableOnly: true })`, memvalidasi & memetakan UUID produk, varian, dan opsi addon aktual ke `cartStore.addItem()`.

---

## Bukti Verifikasi

1. **Build & Type-Check (`cd frontend && npm run build`):**
   - Perintah: `vue-tsc -b && vite build`
   - Hasil: **Exit code 0** (`✓ 2407 modules transformed.`, `✓ built in 18.34s`).
2. **Audit Bebas `loadV2Products` / `loadV2Categories` pada Customer Views & Components:**
   - Perintah: `grep -rnE "loadV2Products|loadV2Categories" frontend/src/views/ frontend/src/components/`
   - Hasil: **0 kecocokan** di seluruh Customer views & components (hanya tersisa `AdminV2View.vue:28,110` sesuai catatan handoff untuk Fase Live-2).
3. **Audit UUID `productId` pada seluruh `cartStore.addItem`:**
   - Perintah: `grep -rn "productId:" frontend/src/views/ frontend/src/components/`
   - Hasil: Seluruh payload `cartStore.addItem()` di `HomeV2View.vue:347`, `MenuV2View.vue:570`, `ProductDetailV2View.vue:479`, `PreorderV2View.vue:384`, `CheckoutV2View.vue:289`, `PromoV2View.vue:372`, `PromoDetailV2View.vue:320,424`, `OrdersV2View.vue:613`, dan `TrackingV2View.vue:394` mengirim UUID asli (`product.id` / `prod.id` / `item.id`).
4. **Changelog:**
   - [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) telah diperbarui pada bagian `[Unreleased] -> Diubah`.
