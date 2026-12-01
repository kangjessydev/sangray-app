# Handoff: 018-inspektur-to-frontend-fase-7-calibrations

- **Tanggal:** 2026-11-14
- **Dari:** `role-inspektur`
- **Kepada:** `role-frontend`
- **Status:** done
- **Selesai Pada:** 2026-11-14
- **Diverifikasi Oleh:** `role-frontend` (Build 0 Error, npm test 61/61 Pass)

---

## 1. Konteks
Audit independen Fase 7 menemukan adanya ketidaksinkronan titik koordinat Kafe Sangray di `frontend/src/stores/location.ts` dengan titik koordinat resmi kontrak backend (`CAFE_LOCATION` di `src/modules/pricing/pricing.service.ts` dan `docs/project-brief.md`), yang berjarak ~2.94 km sehingga berpotensi menimbulkan perbedaan status jangkauan kurir antara Beranda dan Halaman Pembayaran. Selain itu ada 2 item polish ergonomis.

---

## 2. Rincian Tindakan yang Diminta

### Tindakan 1: Samakan Titik Koordinat Kafe di Frontend (`location.ts`)
- Ubah `SANGRAY_CAFE_COORDS` di [frontend/src/stores/location.ts:5-9](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/location.ts#L5-L9):
  ```ts
  export const SANGRAY_CAFE_COORDS = {
    lat: -7.027893,
    lng: 107.545364,
    address: 'Jl. Sukaramai no.111 Cingcin, Soreang, Bandung (kmp. cingcin kolot)',
  };
  ```
- Sesuaikan preset lokasi sekitar Soreang di [frontend/src/views/HomeView.vue:41-47](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L41-L47) agar akurat dihitung dari titik patokan resmi.

### Tindakan 2: Perbesar Area Sentuh (*Touch Target*) Tombol Kuantitas (`CartDrawer.vue`)
- Pada [frontend/src/components/CartDrawer.vue:159-173](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/CartDrawer.vue#L159-L173):
  Ubah tombol minus dan plus dari `h-6 w-6` menjadi `h-7 w-7` (atau `h-8 w-8`) dengan ikon `h-3.5 w-3.5` agar nyaman disentuh jempol saat di mobile screen.

### Tindakan 3: Tambahkan Fallback Nominatim Reverse Geocoding (`CheckoutView.vue`)
- Pada [frontend/src/views/CheckoutView.vue:260-277](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue#L260-L277):
  Pastikan pada blok `catch` atau fallback, koordinat numerik tetap tersimpan ke `locationStore.setLocation(lat, lon, `${lat.toFixed(5)}, ${lon.toFixed(5)}`)` dan `detectedAddress.value` terisi string koordinat agar tidak kosong saat Nominatim timeout atau gagal.

---

## 3. Kriteria Penyelesaian (Definition of Done)
1. Koordinat toko kafe di frontend sama 100% dengan backend `CAFE_LOCATION` (`-7.027893, 107.545364`).
2. Perhitungan jangkauan awal (Early Range Check) di `HomeView.vue` sinkron dengan hasil `/pricing/delivery-quote` di `CheckoutView.vue`.
3. Tombol kuantitas di `CartDrawer.vue` memiliki touch target minimal 28x28px.
4. `npm --prefix frontend run build` dan `npm test` lulus tanpa error.
