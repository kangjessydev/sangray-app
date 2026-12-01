# Handoff 017: inspektur → frontend

- **Dari:** role-inspektur   **Untuk:** role-frontend
- **Tanggal:** 2026-11-14
- **Status:** done
- **Prioritas:** sedang

## Masalah / kebutuhan
Berdasarkan hasil audit independen Fase 6, ditemukan 3 aspek penyempurnaan UI & kepatuhan skema:
1. Ketiadaan cincin penanda fokus (`focus-visible:ring-2`) pada slide carousel banner di `HomeView.vue`.
2. Form pengelola `AdminBannersModal.vue` belum mencerminkan kolom jadwal tanggal `startsAt` dan `endsAt` dari skema database (*Schema Mirroring Rule*).
3. Area sentuh kartu produk promo di `HomeView.vue` dan `PromoDetailView.vue` terbatas hanya pada tombol ikon plus kecil.

## Bukti
1. [HomeView.vue:426-434](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L426-L434): Slide banner memiliki keyboard handler tapi tanpa `focus-visible:ring-2`.
2. [AdminBannersModal.vue:40-51](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/AdminBannersModal.vue#L40-L51): `bannerForm` tidak memiliki field input tanggal `startsAt` dan `endsAt`.
3. [HomeView.vue:520](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L520) & [PromoDetailView.vue:424](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoDetailView.vue#L424): Hanya tombol `+` yang memiliki click listener.

## Tindakan yang disarankan
1. Tambahkan `focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none` pada slide carousel banner di `HomeView.vue`.
2. Tambahkan input tanggal opsional (`startsAt` & `endsAt`) dengan type `datetime-local` pada form `AdminBannersModal.vue` dan kirimkan dalam payload API admin.
3. Perluas touch target kartu produk promo di `HomeView.vue` dan `PromoDetailView.vue` agar mengetuk thumbnail atau nama produk juga membuka modal kustomisasi pesanan.

## Di luar cakupan
- Mengubah logika pricing, orders, atau database migrations.
- Memulai pekerjaan Fase 7 sebelum ketiga patch ini selesai.

## Kriteria selesai
- `npm --prefix frontend run build` sukses tanpa error TypeScript.
- Slide carousel memiliki penanda fokus visual saat dinavigasi keyboard.
- Form admin banner mencerminkan 100% kolom jadwal `startsAt` dan `endsAt`.
- Kartu produk promo responsif terhadap ketukan di seluruh area kartu/thumbnail.

## Disetujui user
ya (Diterapkan & Terverifikasi via build clean)
