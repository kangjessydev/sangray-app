# Handoff 012: role-inspektur → role-frontend

- **Dari:** role-inspektur   **Untuk:** role-frontend
- **Tanggal:** 2026-11-12
- **Status:** done
- **Prioritas:** tinggi

## Masalah / kebutuhan
Terdapat desync kalkulasi ongkir kurir di halaman checkout yang menyebabkan angka total tagihan tidak realtime saat beralih antara Kurir Kafe Sangray dan GoSend. Selain itu, seluruh Bottom Sheet masih dibangun secara native manual kaku tanpa library gesture standar industri, dan tata letak sticky bottom bar serta urutan metode pembayaran belum sesuai arahan user.

## Bukti
1. `frontend/src/views/CheckoutView.vue:294-298`: `deliveryFee` tidak membaca `selectedDeliveryType.value`.
2. `src/modules/orders/orders.repository.ts:248-256`: Backend `calculateQuote` selalu memaksakan `cafe_courier` jika jarak $\le 3$ km, menimpa tarif GoSend.
3. `frontend/src/views/CheckoutView.vue:1088`: Urutan metode pembayaran diawali COD alih-alih GoPay QRIS.
4. `frontend/src/views/CheckoutView.vue:857`: Teks `"TOTAL"` membuat visual jomplang.
5. `npm view vaul-vue version`: Paket resmi `vaul-vue@0.4.1` tersedia untuk standarisasi bottom sheet dengan gestur swipe alami.

## Tindakan yang disarankan
1. **Perbaiki Reaktivitas Ongkir & Kalkulasi Realtime:**
   - Di `CheckoutView.vue`: Jadikan `deliveryFee` reaktif penuh terhadap `selectedDeliveryType.value` (Kurir Kafe = Rp 5.000, GoSend = Rp 12.000 atau quote API).
   - Di backend `pricing.service.ts` & `orders.repository.ts`: Dukung parameter `preferredDeliveryType` agar saat user memilih GoSend, backend menagih tarif GoSend yang sah.
2. **Urutan Metode Pembayaran & Sticky Bottom Bar:**
   - Urutkan metode: 1. GoPay QRIS, 2. Transfer BCA, 3. Tunai (COD).
   - Hapus label `"TOTAL"`, selaraskan ukuran teks metode & nominal harga, letakkan icon chevron indikator di sampingnya.
3. **Standarisasi Bottom Sheet dengan `vaul-vue`:**
   - Pasang `vaul-vue` di frontend.
   - Buat komponen reusable `<AppDrawer>` atau gunakan primitive `vaul-vue` untuk seluruh 5 Bottom Sheet di aplikasi (Detail Produk, Metode Pemesanan, Kupon, Pembayaran, Catatan Item).
4. **Perbaiki Aksesibilitas Kartu Kurir:**
   - Berikan `role="radio"` dan `aria-checked` pada opsi kurir.

## Di luar cakupan
- Tidak mengubah skema database tabel `orders`.
- Tidak mengubah logika batas COD Rp 50.000 (ADR-007).

## Kriteria selesai
1. Klik kartu kurir GoSend langsung merubah ongkir menjadi Rp 12.000 dan total bayar bertambah secara realtime di layar.
2. Urutan metode pembayaran di modal menampilkan GoPay QRIS pertama dan COD terakhir.
3. Teks label `"TOTAL"` di sticky bottom bar hilang, teks metode dan harga berukuran seimbang.
4. Bottom sheet dapat ditarik/swipe ke bawah secara alami dengan animasi pegas via `vaul-vue`.
5. `cd frontend && npm run build` dan `npm test` lulus 100% tanpa error.

## Disetujui user
ya (2026-11-12)
