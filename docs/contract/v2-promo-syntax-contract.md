# Kontrak Baku Sistem Promo, Diskon, Banner Beranda, & *Exit-Intent* V2 (Acuan FE, BE, & DB)

- **Tujuan:** Acuan tunggal penamaan field, enum, aturan gabung (*stacking*), masa berlaku, banner beranda, dan perhitungan diskon V2 agar sinkron antara Frontend, Backend, dan Database.
- **Sumber Induk:** [database-schema.md](./database-schema.md) (tabel `promotions`) & [v2-order-syntax-contract.md](./v2-order-syntax-contract.md).

## 1. Enum Baku Promo (`V2PromoRule`)
- `promoType`: `'voucher' | 'payment_method' | 'delivery' | 'exit_intent'`
  - `'voucher'`: kode promo yang diketik/dipilih user di Checkout (potong subtotal menu).
  - `'payment_method'`: diskon otomatis saat user memilih `targetPaymentMethod`.
  - `'delivery'`: diskon ongkir otomatis/promo untuk `targetDeliveryType`.
  - `'exit_intent'`: promo penyelamat batal checkout (*countdown modal* ala ShopeeFood).
- `discountType`: `'fixed' | 'percentage'`
- `targetPaymentMethod`: `'cash' | 'bank_transfer' | 'gopay_qris' | null` (khusus `promoType === 'payment_method'`, selalu kode mesin baku).
- `targetDeliveryType`: `'cafe_courier' | 'gosend_estimate' | null` (khusus `promoType === 'delivery'`, atau `null` = semua metode antar berbayar).

## 2. Field Baku Entitas Promo (`V2PromoRule`)
- `id`: string
- `code`: string (unik huruf kapital untuk `voucher`, atau kode internal untuk promo otomatis/exit-intent)
- `title`: string (nama singkat promo)
- `description`: string (ringkasan penjelasan promo)
- `promoType`: `'voucher' | 'payment_method' | 'delivery' | 'exit_intent'`
- `discountType`: `'fixed' | 'percentage'`
- `discountValue`: number (`Rp` jika `fixed`; `1–100` jika `percentage`)
- `maxDiscountAmount`: number | null (batas atas `Rp` untuk `percentage`)
- `minSubtotal`: number (minimal subtotal menu, `0` = tanpa minimum)
- `isStackable`: boolean (`true` = boleh digabung dengan promo jenis lain; `false` = eksklusif, tidak boleh digabung dengan promo lain)
- `targetPaymentMethod`: `'cash' | 'bank_transfer' | 'gopay_qris' | null`
- `targetDeliveryType`: `'cafe_courier' | 'gosend_estimate' | null`
- `countdownSeconds`: number (khusus `exit_intent`, default `300` detik / 5 menit)
- `isActive`: boolean
- `createdAt`: ISO-8601 string
- `validUntil?`: string | null (tanggal ISO lokal `YYYY-MM-DD`; bila `null`/kosong berarti *"Berlaku setiap hari"*)
- `terms?`: string (Syarat & Ketentuan tambahan yang ditulis Admin, selain S&K otomatis dari `minSubtotal`, `targetPaymentMethod`, `targetDeliveryType`, dan `isStackable`)
- `howToUse?`: string (Cara Pakai opsional; bila kosong UI menampilkan panduan standar sesuai `promoType`)

## 3. Aturan Perhitungan, Masa Berlaku, & *Stacking*
1. **Masa Berlaku (`validUntil`):**
   - Promo dengan `validUntil < today` (perbandingan tanggal lokal `YYYY-MM-DD`) dianggap **kedaluwarsa** dan otomatis dikecualikan dari evaluasi Checkout maupun simulasi partner stacking.
   - Jika pengguna mengetik kode voucher yang sudah kedaluwarsa, sistem mengembalikan pesan error eksplisit (*"Kode promo ... sudah berakhir masa berlakunya"*).
2. **Voucher & Promo Otomatis (`payment_method` / `delivery`):**
   - Promo non-stackable (`isStackable === false`) tidak dapat digabung dengan promo lain; bila user memakai voucher non-stackable, promo otomatis non-stackable/eksklusif tidak ikut ditumpuk (atau sistem memilih kombinasi terbaik sesuai aturan).
   - Diskon ongkir (`delivery`) dibatasi maksimal sebesar `deliveryFee` (`deliveryDiscount <= deliveryFee`).
   - Total diskon menu (`productDiscountTotal`) dibatasi maksimal sebesar `subtotal` (`productDiscountTotal <= subtotal`).
3. **Exit-Intent (`exit_intent`):**
   - Dapat muncul meskipun user sudah memakai voucher (nilai kecil sebagai dorongan terakhir), dengan cooldown `1x per sesi/hari`.
4. **Simulasi Margin (*Worth It vs Nombok*):**
   - `grossProfit = sampleSubtotal * (marginPercent / 100)`
   - `netAfterDiscount = grossProfit - totalPromoDiscount`
   - Status: `'aman'` (`netAfterDiscount >= grossProfit * 0.35` dan `> 0`), `'tipis'` (`netAfterDiscount > 0`), `'nombok'` (`netAfterDiscount <= 0`).
   - Ongkir sampel pada simulator Admin membaca `loadDeliveryOperations().cafeCourierFee` dari `v2OperationalStorage.ts` (tidak di-hardcode).

## 4. Entitas Banner Beranda (`V2HomeBanner`)
- **Storage Key:** `sangray_v2_home_banners`
- **Enum Tema (`V2HomeBannerTheme`):** `'forest' | 'espresso' | 'sage'`
- **Field Baku:**
  - `id`: string
  - `slug`: string (kebab-case unik untuk tautan `/promo/:slug`)
  - `badge`: string (label singkat di atas judul, mis. `'Promo Hari Ini'`)
  - `title`: string (judul utama banner)
  - `subtitle`: string (deskripsi singkat)
  - `ctaText`: string (teks tombol aksi, mis. `'Lihat Promo'`)
  - `targetPath`: string (rute tujuan bersih, mis. `'/promo'`, `'/menu'`, `'/preorder'`, atau `'/promo/:slug'`)
  - `theme`: `'forest' | 'espresso' | 'sage'`
  - `isActive`: boolean
  - `sortOrder`: number (urutan tampil menaik `>= 1`)
  - `promoCode?`: string | null (kode promo/voucher opsional yang dikaitkan ke banner)

## 5. Selected Checkout Voucher Bridge & Proteksi Storage
- **Storage Key Voucher Terpilih:** `sangray_v2_selected_voucher_code`
- **Custom Event Sinkronisasi:** `sangray-v2-promos-updated` (dipancarkan pada `window` setiap mutasi promo, banner, atau kode voucher terpilih berhasil disimpan).
- **Helper Bridge:** `saveSelectedCheckoutVoucherCode(code: string | null)` dan `getSelectedCheckoutVoucherCode(): string | null` untuk meneruskan kode voucher dari halaman Promo/Beranda langsung ke Checkout.
- **Proteksi `QuotaExceededError`:** Seluruh operasi simpan memakai `safeLocalStorageSetItem()` dari `v2OperationalStorage.ts` dan mengembalikan `{ ok, isQuotaExceeded, data }` tanpa menelan error diam-diam agar UI Admin dapat menampilkan toast error jujur.
