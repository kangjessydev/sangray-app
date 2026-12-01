# Brief: Refaktor V2MenuFilterDrawer dengan Vaul-Vue & Mobile Back Gesture

- **Untuk:** role-frontend   **Dari:** role-asisten   **Tanggal:** 2026-11-15
- **Disetujui user:** ya
- **Status:** Selesai & Terverifikasi Audit Inspektur (2026-11-15)

## Tujuan
Merefaktor komponen `V2MenuFilterDrawer.vue` pada rute `/v2/menu` agar menggunakan fondasi `vaul-vue` untuk gestur sentuh alami (*drag-to-dismiss* & *velocity tracking*) serta terintegrasi dengan History API untuk penanganan tombol Back ponsel.

## Konteks
- Referensi desain: Google Stitch mobile catalog filter drawer.
- Pustaka pendukung: `vaul-vue` sudah terpasang di proyek (contoh implementasi di [AppDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/ui/AppDrawer.vue)).
- File sasaran: [V2MenuFilterDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2MenuFilterDrawer.vue) dan [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue).

## Yang diminta
1. **Fondasi Vaul-Vue**:
   - Menggunakan `DrawerRoot`, `DrawerPortal`, `DrawerOverlay`, dan `DrawerContent` dari `vaul-vue`.
   - Mengaktifkan fitur drag bawaan (*drag-to-dismiss*, *velocity flick*, *resistance*, dan *snap-back*).
2. **Penanganan Tombol Back Ponsel (History API)**:
   - Ketika drawer dibuka (`open === true`): jalankan `history.pushState({ v2FilterDrawer: true }, '')`.
   - Pasang listener `window.addEventListener('popstate', onPopState)`. Jika tombol Back ponsel ditekan, tutup drawer tanpa memindahkan halaman.
   - Saat drawer ditutup manual via tombol `X`, swipe down, atau tombol "Terapkan Filter": lakukan pengecekan riwayat dan panggil `history.back()` secara rapi agar stack riwayat tidak menumpuk.
3. **Isolasi Scroll (Anti Scroll-Chaining)**:
   - Konten di dalam drawer menggunakan `overflow-y-auto overscroll-contain`.
   - Pastikan drag hanya terpicu jika scroll posisi konten berada di titik paling atas (`scrollTop === 0`).
4. **Preservasi Visual & Fungsional**:
   - Mempertahankan 100% gaya visual dan pilihan yang sudah disepakati (Kategori multi-select, Suhu sajian segmented switcher, Preferensi diet pastel peach `#FCE0CB`, Rentang harga slider & preset cepat, Radio grid pengurutan menu, tombol Reset & Terapkan Filter).

## Di luar cakupan
- Mengubah rute produksi `/` atau skema database.
- Menghapus komponen legacy `AppDrawer.vue`.

## Kriteria selesai
- `npm --prefix frontend run build` selesai tanpa error TypeScript/Vite (exit code 0).
- Filter drawer dapat dibuka melalui tombol filter di samping search bar `/v2/menu`.
- Filter drawer dapat ditutup dengan drag ke bawah maupun tombol `X`.
- Drawer siap diaudit oleh `role-inspektur`.
