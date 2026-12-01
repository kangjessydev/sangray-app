# Laporan Audit Independen: Fase 7 — Cek Jangkauan Awal, Drawer Keranjang, & Kalibrasi GPS

- **Tanggal:** 2026-11-14
- **Auditor:** `role-inspektur` (Audit-Only Mode: Read-Only, tanpa perubahan kode sepihak)
- **Topik Audit:** Verifikasi Mutu Fase 7 (Early Delivery Range Check Bar, Cart Drawer Bottom Sheet via `vaul-vue`, Leaflet GPS Calibration & Sync)
- **Status Akhir:** **Layak Produksi dengan Catatan Kalibrasi Koordinat (Siap Rilis setelah Patch Kalibrasi Selesai)**

---

## 1. Ringkasan Eksekutif & Skor Kesehatan Kode

| Aspek Pemeriksaan | Status | Skor / Keterangan |
| :--- | :--- | :--- |
| **Kompilasi Frontend (TypeScript & Vite)** | ✅ Hijau Penuh | `vue-tsc -b && vite build` lulus 100% tanpa error |
| **Suite Pengujian Backend (`npm test`)** | ✅ Hijau Penuh | 61/61 tes di 25 suites lulus 100% |
| **Ergonomi Drawer Keranjang (`CartDrawer.vue`)** | ✅ Sangat Baik | Menggunakan `vaul-vue`, semantik tombol penuh, angka `tabular-nums` |
| **Integrasi Antar Halaman (`Home`, `Preorder`, `Promo`)** | ✅ Sinkron Penuh | Seluruh floating cart bar terhubung ke `CartDrawer` |
| **Sinkronisasi Koordinat Kafe (Frontend vs Backend)** | ⚠️ Perlu Kalibrasi | Ditemukan deviasi koordinat patokan kafe antara `location.ts` vs backend/kontrak |
| **Kepatuhan Anti-AI Slop & Aksesibilitas** | ✅ Mematuhi | Tidak ada `<div onClick>`, tidak ada `outline-none` telanjang, tombol ber-aria label |

---

## 2. Matriks Sinkronisasi Alur Data (UI ➔ API ➔ DB)

| Fitur / Komponen | Komponen UI | Sumber Data / Endpoint | Kontrak / Database | Status Alur Data |
| :--- | :--- | :--- | :--- | :--- |
| **Deteksi Lokasi GPS** | `HomeView.vue`, `location.ts` | Browser Geolocation API | `localStorage` (`sangray_user_lat`, `sangray_user_lng`) | ✅ Sinkron & Persisten |
| **Reverse Geocoding** | `location.ts`, `CheckoutView.vue` | OpenStreetMap Nominatim | `localStorage` (`sangray_user_address`) | ✅ Sinkron & Responsif |
| **Early Delivery Range Check** | `HomeView.vue` (Header Bar) | `useLocationStore.straightLineDistanceM` | Formula Haversine (Radius 3.000m) | ⚠️ Deviasi Titik Pusat Kafe |
| **Ringkasan Keranjang** | `CartDrawer.vue` (Bottom Sheet) | `useCartStore` | Reactive Pinia State | ✅ Sinkron Penuh |
| **Kuantitas & Subtotal Item** | `CartDrawer.vue` | `useCartStore.updateItem / removeItem` | Pinia State + BigInt Formatting | ✅ Sinkron & Tabular |
| **Peta Interaktif Checkout** | `CheckoutView.vue` (Leaflet Map) | `POST /pricing/delivery-quote` | `CAFE_LOCATION` di `pricing.service.ts` | ✅ Terkalibrasi & Sinkron |
| **Guard Keranjang Kosong** | `CheckoutView.vue` | `cartStore.items.length === 0` | Menghentikan call quote/slots & redirect CTA | ✅ Aman & Anti-Crash |

---

## 3. Temuan Detail & Bukti Lapangan

### Temuan 1: Deviasi Titik Koordinat Kafe Patokan Antara Frontend dan Backend (Kritis-Menengah)
- **Lokasi Kode Frontend:** [frontend/src/stores/location.ts:5-9](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/location.ts#L5-L9)
  ```ts
  export const SANGRAY_CAFE_COORDS = {
    lat: -7.0312,
    lng: 107.5189,
    address: 'Jl. Sukaramai no.111 Cingcin, Soreang, Bandung',
  };
  ```
- **Lokasi Kontrak & Backend (Single Source of Truth):**
  - [src/modules/pricing/pricing.service.ts:21-27](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.service.ts#L21-L27):
    ```ts
    export const CAFE_LOCATION = {
      name: 'Sangray',
      address: 'Jl. Sukaramai no.111 Cingcin, Soreang, Bandung, Jawa Barat 40914 (kmp. cingcin kolot)',
      latitude: -7.027892859620936,
      longitude: 107.54536381349256,
      ownDeliveryRadiusM: 3000,
    };
    ```
  - `docs/project-brief.md:14-16`: Latitude `-7.027892859620936`, Longitude `107.54536381349256`.
  - `docs/decisions.md:27`: Lokasi kafe ditetapkan di Soreang Bandung (`-7.0278929, 107.5453638`).
- **Analisis & Dampak:**
  Jarak antara `-7.0312, 107.5189` (frontend) dan `-7.027893, 107.545364` (backend) terpaut sejauh **2.944 meter (~2.94 km)**.
  Dampaknya: Pelanggan yang memeriksa jangkauan awal di beranda mungkin melihat status *"Dalam Jangkauan Kurir Kafe"* (misal 1.5 km dari `-7.0312`), namun ketika masuk ke Checkout, server backend menghitung jarak dari `-7.027893, 107.545364` yang menghasilkan jarak 4.1 km sehingga otomatis beralih ke GoSend estimate!
- **Rekomendasi Perbaikan:**
  Ubah `SANGRAY_CAFE_COORDS` pada [frontend/src/stores/location.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/location.ts) agar mengacu persis pada koordinat resmi kontrak:
  `lat: -7.027893, lng: 107.545364`, serta sesuaikan nilai preset lokasi Soreang di [HomeView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue).

---

### Temuan 2: Sentuhan Ergonomis Tombol Kuantitas pada `CartDrawer.vue` (Penyempurnaan Polish)
- **Lokasi Kode:** [frontend/src/components/CartDrawer.vue:159-173](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/CartDrawer.vue#L159-L173)
  ```html
  <button
    type="button"
    @click="handleDecreaseQuantity(item)"
    class="flex h-6 w-6 items-center justify-center rounded-md bg-white text-stone-700 shadow-2xs transition hover:bg-stone-100 active:scale-95"
    aria-label="Kurangi jumlah"
  >
  ```
- **Analisis & Dampak:**
  Ukuran tombol `h-6 w-6` (24x24 px) tergolong sempit untuk sentuhan jempol pelanggan pada perangkat ponsel saat berada di dalam modal bottom sheet.
- **Rekomendasi Perbaikan:**
  Tingkatkan dimensi tombol menjadi `h-7 w-7` (28x28 px) atau `h-8 w-8` (32x32 px) dengan ikon `h-3.5 w-3.5` agar tap target jempol lebih nyaman (*thumb-friendly*).

---

### Temuan 3: Ketahanan Fallback Nominatim pada `CheckoutView.vue` (Penyempurnaan Polish)
- **Lokasi Kode:** [frontend/src/views/CheckoutView.vue:260-277](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue#L260-L277)
  ```ts
  async function reverseGeocode(lat: number, lon: number) {
    isReverseGeocoding.value = true;
    try {
      const res = await fetch(...);
      if (res.ok) {
        const data = await res.json();
        detectedAddress.value = data.display_name || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
        locationStore.setLocation(lat, lon, detectedAddress.value);
      }
    } catch (err) {
      console.error('Reverse geocode error', err);
    } finally {
      isReverseGeocoding.value = false;
    }
  }
  ```
- **Analisis & Dampak:**
  Jika koneksi internet lambat atau Nominatim mengalami rate-limit (`catch`), `detectedAddress.value` tidak terisi fallback koordinat string dan `locationStore.setLocation` tidak dipanggil, sehingga koordinat baru hasil drag belum tersimpan di `locationStore`.
- **Rekomendasi Perbaikan:**
  Tambahkan penanganan fallback pada blok `catch` atau setelah `if (!res.ok)`: jika geocoding gagal, tetap simpan koordinat ke `locationStore.setLocation(lat, lon, `${lat.toFixed(5)}, ${lon.toFixed(5)}`)`.

---

## 4. Kesimpulan & Tiket Handoff

Secara keseluruhan, arsitektur Fase 7 sangat solid, bersih dari error kompilasi, bebas data dummy/mocking tersembunyi, dan memberikan peningkatan pengalaman belanja yang signifikan.
Tiket handoff perbaikan telah diterbitkan ke `role-frontend`:
- **Tiket Handoff:** [docs/handoff/018-inspektur-to-frontend-fase-7-calibrations.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/018-inspektur-to-frontend-fase-7-calibrations.md)
