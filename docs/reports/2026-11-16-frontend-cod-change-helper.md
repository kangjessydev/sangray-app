# Laporan Fase 2: Pilihan Pecahan Uang Tunai COD & Info Kembalian Kurir

- **Tanggal:** 2026-11-16
- **Peran:** `role-frontend`
- **Status:** Selesai & Terverifikasi Build

## Ringkasan Perubahan
1. **[CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue)**
   - Saat metode pembayaran `cash` (Tunai / COD) dipilih, pengguna dapat memilih pecahan uang (`Uang Pas`, `Rp 50.000`, `Rp 100.000`, atau `Lainnya`) dengan preview estimasi kembalian real-time.
   - Saat checkout dikirim, informasi tersebut disisipkan ke `customerNote` (`[COD: Uang Pas]` atau `[COD Bayar: <nominal>]`) sehingga tetap kompatibel dengan skema database `orders.customer_note` tanpa memerlukan migrasi tabel.
2. **[CourierV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierV2View.vue)**
   - Menambahkan `parseOrderNoteAndCod` untuk membersihkan tag COD dari tampilan catatan biasa dan menampilkan informasi *"Bayar pakai Rp ... • Siapkan kembalian Rp ..."* atau *"Pelanggan menyiapkan uang pas"* langsung di dalam kotak `WAJIB TAGIH TUNAI (COD)`.

## Verifikasi Build
- `npm --prefix frontend run build` (`vue-tsc -b && vite build`): keluar kode `0`, `✓ 2327 modules transformed.`, `✓ built in 15.46s`.
