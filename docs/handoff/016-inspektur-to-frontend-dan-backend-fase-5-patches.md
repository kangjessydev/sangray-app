# Handoff 016: role-inspektur → role-frontend & role-backend

- **Dari:** role-inspektur   **Untuk:** role-frontend & role-backend
- **Tanggal:** 2026-11-14
- **Status:** done
- **Prioritas:** tinggi

## Masalah / kebutuhan
Ditemukan dua celah kritis (*blocker*) pada implementasi Fase 5 yang menyebabkan *runtime crash* saat membuka modal produk Pre-Order di `/preorder` (karena `variants` dan `addonGroups` belum dimuat di respons `getActiveBatch()`) dan penolakan checkout jika pelanggan memilih metode Ambil Mandiri (Pickup) untuk pesanan Pre-Order.

## Bukti
1. [PreorderView.vue:115, 121, 144](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PreorderView.vue#L115) memanggil `prod.variants.length` dan melakukan iterasi pada `addonGroups`, sedangkan `batchRes.products` dari `GET /api/v1/preorder/active-batch` tidak memuat kedua properti tersebut.
2. [CheckoutView.vue:688](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue#L688) mengirim `deliveryTimingType: 'asap'` saat `orderType === 'pickup'`, memicu penolakan `BadRequestException` di [orders.repository.ts:248](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts#L248).
3. [PreorderView.vue:406](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PreorderView.vue#L406) dan [HomeView.vue:426](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L426) menggunakan elemen non-semantik `@click` tanpa dukungan keyboard.

## Tindakan yang disarankan
1. **Frontend:**
   - Di `PreorderView.vue`, padukan `batchRes.products` dengan item katalog dari `/catalog?availableOnly=true` berdasarkan `id` agar varian & addon lengkap terisi, serta gunakan guard defensif `(prod.variants || []).length` dan `(activeModalProduct.value?.addonGroups || [])`.
   - Di `CheckoutView.vue`, jika pesanan mengandung PO (`hasPreorderItems === true`), kunci metode pemenuhan menjadi khusus Pesan Antar (Delivery Serentak) dan berikan label penjelasan, atau pastikan `deliveryTimingType: 'scheduled'` tetap digunakan jika pickup dimungkinkan.
   - Tambahkan aksesibilitas keyboard `role="button"` dan `@keydown.enter` pada kartu menu PO dan banner PO di beranda.
2. **Backend:**
   - Di `PreorderService.getActiveBatch()`, lengkapi pemuatan relasi `variants` dan `addonGroups` menggunakan transaksi/query serupa `CatalogService.listPublicCatalog()`.

## Di luar cakupan
- Pengerjaan fitur baru Fase 6 (Banner Promosi CMS & Restrukturisasi Beranda).

## Kriteria selesai
- Membuka modal produk PO di `/preorder` tidak memicu runtime error.
- Alur checkout PO dapat diproses tanpa error `400 Bad Request`.
- `npm test` dan `npm --prefix frontend run build` lulus 100%.

## Disetujui user
menunggu
