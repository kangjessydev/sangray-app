# Brief Handoff: Tahap 2 — Penyelarasan Katalog Produk, Varian, & Addon (User V2 <-> Admin & Kurir)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (mengacu pada temuan audit `role-inspektur` & `docs/contract/v2-order-syntax-contract.md`)

## Latar Belakang
Pada hasil audit, nama produk, harga, varian, dan addon di `DEMO_ADMIN_ORDERS` (`adminOrderHelpers.ts`), `DEMO_COURIER_ORDERS` (`CourierV2View.vue`), dan fallback demo (`OrdersV2View.vue`, `TrackingV2View.vue`, `InvoiceV2View.vue`, `PaymentV2View.vue`) masih berbeda dengan produk yang ada di katalog user (`MenuV2View.vue` & `ProductDetailV2View.vue`).

## Ruang Lingkup Perubahan

### 1. Samakan Produk & Harga dengan Katalog User V2 (`MenuV2View.vue` & `ProductDetailV2View.vue`)
- Baca daftar produk, harga, varian, dan addon aktual yang ada di `MenuV2View.vue` dan `ProductDetailV2View.vue` terlebih dahulu.
- Perbarui seluruh item di:
  - `frontend/src/utils/adminOrderHelpers.ts` (`DEMO_ADMIN_ORDERS`)
  - `frontend/src/views/CourierV2View.vue` (`DEMO_COURIER_ORDERS`)
  - Fallback demo di `OrdersV2View.vue`, `TrackingV2View.vue`, `InvoiceV2View.vue`, dan `PaymentV2View.vue` (bila ada item non-katalog)
- Ganti produk yang tidak ada di katalog user (seperti `Cold Brew Sangray Klasik`, `Roti Bakar Srikaya Pasundan`, `Matcha Latte Ceremonial`, `Croissant Almond`, `Artisan V60 Gayo Wine`, `Aren Oat Latte`, `Caffe Latte Sangray`, `Butter Croissant Hangat` Rp 14.000, `Pain au Chocolat` Rp 12.000) dengan **produk, harga, dan varian/addon aktual yang benar-benar ada di katalog User V2** (mis. `Artisan Cold Brew Aceh Gayo` Rp 28.000, `Kopi Susu Aren Sangray` Rp 22.000, `Cafe Latte Velvety` Rp 24.000, `Artisan Matcha Uji Latte` Rp 27.000, `Americano Gayo Mandheling` Rp 20.000, `Butter Croissant Renyah` Rp 18.000, `Pain Au Chocolat Noir` Rp 22.000, dll.), serta sesuaikan `subtotal` & `totalAmount` order agar hitungan matematisnya 100% akurat!

### 2. Samakan Struktur Varian & Grup Addon antara `ProductDetailV2View` -> `CheckoutV2View` -> `Admin/Kurir`
- Pastikan saat user menambahkan produk di `ProductDetailV2View.vue` & `MenuV2View.vue` (mis. `Suhu: Iced`/`Hot` sebagai `variantName` atau `Gula`, `Tingkat Es`, `Susu`, `Topping` sebagai `selectedAddons` atau terstruktur rapi):
  - **Minuman** memiliki opsi/addon minuman yang selaras dengan katalog user (`Suhu`, `Gula`, `Tingkat Es`, `Susu`, `Topping`: `Extra Espresso Shot`, `Coffee Jelly Kenyal`, `Sea Salt Cream Cloud` sesuai yang ada di `ProductDetailV2View.vue`).
  - **Makanan / Pastry** (`Butter Croissant Renyah`, `Pain Au Chocolat Noir`, dll.) **tidak** membawa opsi minuman, dan hanya menggunakan opsi/catatan yang memang tersedia untuk kategori makanan di katalog user (mis. `note` seperti `"Hangatkan sebentar"`).
- Pastikan jika di `ProductDetailV2View.vue` opsi Gula/Tingkat Es/Susu saat ini tergabung di `variantName` sedangkan di Admin diharapkan terbaca per baris grup (`Suhu`, `Gula`, `Tingkat Es`, `Susu`, `Topping`) di `AdminOrderDetailV2View.vue`, buatlah pemetaan yang konsisten di `CheckoutV2View.vue` / `ProductDetailV2View.vue` atau `getKitchenOptionRows` agar tampilan dari Checkout User sampai Detail Admin selalu rapi dan konsisten 100%!

## Batasan
- Hanya ubah file frontend V2 terkait (`MenuV2View.vue`/`ProductDetailV2View.vue`/`CheckoutV2View.vue` bila perlu penyelarasan opsi, plus `adminOrderHelpers.ts`, `CourierV2View.vue`, `OrdersV2View.vue`, `TrackingV2View.vue`, `InvoiceV2View.vue`, `PaymentV2View.vue`).
- Jangan sentuh `src/` (backend).

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
