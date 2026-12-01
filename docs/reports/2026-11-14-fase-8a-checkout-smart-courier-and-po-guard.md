# Laporan Penyelesaian: Fase 8A — Proteksi Kurir > 3 km, Smart Auto-Select Kurir Hemat, & Guard Menu PO

- **Tanggal Pelaksanaan:** 2026-11-14
- **Peran:** `role-frontend`
- **Topik:** UI/UX Checkout Guards, Radius Kurir > 3 km Locking, Smart Auto-Select Kurir Termurah, & PO Menu Cross-selling Hiding
- **Status:** Selesai (Terverifikasi Build & Tes 100%)

---

## 1. Ringkasan Eksekutif
Fase 8A mengeksekusi perbaikan cepat antarmuka checkout berdasarkan temuan audit kelayakan `role-inspektur`:
1. **Penguncian Kurir Kafe > 3 km:** Memastikan opsi Kurir Kafe tidak dapat dipilih jika jarak pengantaran melebihi 3 km (`isCafeCourierAvailable = false`). Kartu dinonaktifkan secara visual dengan badge *"Di luar jangkauan (> 3 km)"* dan pilihan otomatis terkunci ke GoSend.
2. **Smart Auto-Select Kurir Termurah:** Sistem membandingkan tarif Kurir Kafe vs GoSend secara otomatis, memilih opsi yang biayanya lebih hemat sebagai default, dan menyematkan badge *"Paling Hemat"*.
3. **Penyembunyian Banner Tambah Menu pada PO:** Menyembunyikan banner cross-selling *"Mau tambah cemilan atau kopi?"* jika pesanan adalah produk Pre-Order (`v-if="!hasPreorderItems"`), mencegah pelanggan berpindah ke menu reguler yang dilarang dicampur dengan PO.

---

## 2. Rincian Implementasi Teknis

### A. Evaluasi Ketersediaan Kurir Kafe ([CheckoutView.vue:540-580](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue#L540-L580))
- Dihitung reaktif melalui `isCafeCourierAvailable`:
  ```ts
  const isCafeCourierAvailable = computed(() => {
    if (orderType.value !== 'delivery') return true;
    if (deliveryQuote.value?.quoteType === 'gosend_estimate') return false;
    if (locationStore.straightLineDistanceM !== null && locationStore.straightLineDistanceM > 3000) return false;
    return true;
  });
  ```
- Fungsi `selectCourierType(type)` memblokir interaksi klik maupun keyboard jika `type === 'cafe_courier'` dan `!isCafeCourierAvailable`.
- Watcher otomatis mengalihkan nilai `selectedDeliveryType` ke `'gosend_estimate'` jika pengguna menggeser pin peta ke luar radius 3 km.

### B. Smart Auto-Select Kurir Paling Hemat
- Dihitung melalui `cheapestDeliveryType`:
  ```ts
  const cheapestDeliveryType = computed<'cafe_courier' | 'gosend_estimate'>(() => {
    if (!isCafeCourierAvailable.value) return 'gosend_estimate';
    return cafeCourierFee.value <= gosendFee.value ? 'cafe_courier' : 'gosend_estimate';
  });
  ```
- Saat `fetchDeliveryQuote` menerima quote dari server, nilai `selectedDeliveryType` diatur secara otomatis ke opsi paling hemat.
- Di template radiogroup:
  - Kartu yang lebih hemat disematkan badge: `<span class="bg-emerald-100 text-emerald-800 font-extrabold text-[10px] px-2 py-0.5 rounded-full">Paling Hemat</span>`.
  - Jika Kurir Kafe nonaktif, GoSend diberi penanda: `<span class="bg-blue-100 text-blue-800 font-extrabold text-[10px] px-2 py-0.5 rounded-full">Opsi Pengiriman Utama</span>`.

### C. Guard Menu Cross-Selling PO ([CheckoutView.vue:1456-1470](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue#L1456-L1470))
- Kontainer banner cross-selling diberi direktif `v-if="!hasPreorderItems"`.
- Jika pesanan saat ini adalah Pre-Order, banner tersembunyi sehingga pelanggan tidak terdorong mengklik tombol yang mengarah ke `/` (katalog menu reguler).

---

## 3. Bukti Verifikasi Mutu

### A. Frontend Compilation & Type-Check
```bash
npm --prefix frontend run build
```
**Output:**
```
> sangray-cafe-pwa@0.1.0 build
> vue-tsc -b && vite build

vite v6.4.6 building for production...
✓ 2266 modules transformed.
dist/index.html                                 1.10 kB │ gzip:   0.60 kB
dist/assets/index-CBZ10-2L.css                 77.17 kB │ gzip:  16.26 kB
dist/assets/PromoDetailView-BkEXVbmX.js        17.23 kB │ gzip:   5.69 kB
dist/assets/PreorderView-D6dEUl3k.js           19.04 kB │ gzip:   6.16 kB
dist/assets/AdminProductFormView-CFjuaG6b.js   22.41 kB │ gzip:   6.10 kB
dist/assets/AdminOrderDetailView-OCUbPlH6.js   27.17 kB │ gzip:   7.74 kB
dist/assets/index-CTwpZ6VT.js                 586.48 kB │ gzip: 169.12 kB
✓ built in 13.88s
```
**Status:** Lulus 100% (0 error TypeScript & Vite).

### B. Backend Automated Test Suite
```bash
npm test
```
**Output:**
```
ℹ tests 61
ℹ suites 25
ℹ pass 61
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 15134.029524
```
**Status:** Lulus 100% (61/61 tests di 25 test suites).

---

## 4. Kesimpulan & Langkah Selanjutnya
Fase 8A telah tuntas dan terverifikasi penuh. Sistem siap untuk melangkah ke **Fase 8B (Tiered Delivery Engine & Voucher Ongkir PO di Database/Backend/Admin)** sesuai persetujuan user.
