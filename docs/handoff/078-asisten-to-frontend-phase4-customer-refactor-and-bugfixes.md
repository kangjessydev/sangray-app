---
id: 078-asisten-to-frontend-phase4-customer-refactor-and-bugfixes
from: role-asisten
to: role-frontend
status: open
date: 2026-11-20
---

# Handoff 078: Fase 4 — Refactor & Bugfix Halaman Customer Menggunakan `v2OrderHelper.ts`

## Konteks
Fase 3 (`077`) telah selesai menyediakan Single Source of Truth di `frontend/src/utils/v2OrderHelper.ts`, `formatRupiah` yang tersanitasi di `frontend/src/api/client.ts`, serta kamus istilah food-delivery seragam di `docs/glossary.md`.
Pada Fase 4 ini, terapkan `v2OrderHelper.ts` dan bereskan seluruh temuan Audit Fase 1 (`2026-11-20-inspektur-phase1-adversarial-customer.md`) pada 4 berkas Customer berikut.

## Ruang Lingkup (4 Berkas)

### 1. `frontend/src/components/v2/V2FloatingOrderBar.vue`
- Gunakan `getV2OrderStatusMeta` dan `getV2OrderEtaText` dari `@/utils/v2OrderHelper`.
- Hapus `switch` status manual serta istilah `'Dikonfirmasi Kafe'` / `'Sedang Diracik'`; gunakan label seragam dari helper (`'Sedang Disiapkan'`, `'Menunggu Verifikasi Kasir'`, `'Menunggu Pembayaran'`, dll.).

### 2. `frontend/src/views/TrackingV2View.vue`
- Gunakan `getV2OrderStatusMeta`, `getV2OrderStepper`, `getV2OrderEtaText`, `safeFormatDateWib`, `formatV2OrderAddons`, `findStoredV2Order`, dan `hasSubmittedPaymentProof` dari `@/utils/v2OrderHelper`.
- Hapus duplikasi stepper, formatting tanggal, dan formatting addons inline.
- **Perbaikan Bug:**
  - Banner *"Pembayaran sedang dicek kasir"* HANYA tampil jika `orderData.status === 'awaiting_payment' && hasSubmittedPaymentProof(orderData)`. Jika `awaiting_payment` tapi belum upload bukti, tampilkan banner *"Menunggu Pembayaran"* dengan tombol CTA menuju `/v2/pembayaran/:id`.
  - Pastikan stepper menggunakan `getV2OrderStepper(orderData)` (width progress bar ter-clamp `0..100`, `awaiting_payment` belum bayar = `step: 0`, sudah upload bukti = `step: 1`).
  - Normalisasi `paramOrderId` / input kode (trim `#` dan case-insensitive saat lookup) + `watch(() => route.params.id, ...)` agar navigasi antar order di Tracking tetap reload.
  - Ganti penggunaan `BigInt(...)` pada kalkulasi subtotal/diskon/total dengan helper angka aman & `formatRupiah`.
  - Seragamkan istilah: `'Diseduh'` -> `'Disiapkan'`, `'GoSend Instan'` -> `'Estimasi GoSend'`, `'Barista'` -> `'Dapur'`, `'seduhan'` -> `'pesanan'`.
  - Pada tombol `'Pesan Ulang'` saat `cancelled`, gunakan helper/logika reorder yang aman (cek katalog & `canAddItem`) atau arahkan rapi ke `/v2/menu` jika item sudah tidak tersedia.

### 3. `frontend/src/views/OrdersV2View.vue`
- Gunakan `hydrateStoredV2Order`, `sortV2OrdersByNewest`, `getV2OrderStatusMeta`, `getV2OrderStepper`, `getV2OrderEtaText`, dan `safeFormatElapsedTime` dari `@/utils/v2OrderHelper`.
- **Perbaikan Bug:**
  - Pastikan order `awaiting_payment` yang sudah upload bukti (`hasSubmittedPaymentProof(order)`) menampilkan status `"Menunggu Verifikasi Kasir"` (`step: 1`) dan CTA `"Lihat Status"` ke Tracking — BUKAN `"Bayar Sekarang"`.
  - Ganti seluruh `Number(...).toLocaleString('id-ID')` di template dengan `formatRupiah(...)` agar tidak pernah merender `"Rp NaN"`.
  - Perbaiki `handleReorder(order)`:
    - Cek `order.items` tidak kosong.
    - Cek ketersediaan/status aktif produk di katalog (`v2CatalogStorage.ts`) & salin `imageUrl`.
    - Cek `cartStore.canAddItem(...)` sebelum menambah ke keranjang (jangan campur `preorder` dan `regular` tanpa konfirmasi/peringatan toast yang jelas).
    - Hanya tampilkan toast sukses jika minimal 1 item berhasil ditambahkan.
  - Seragamkan istilah: `'Diseduh'` -> `'Disiapkan'`, `'Barista'` / `'Barista Sangray'` -> `'Dapur Sangray'`, `'seduhan'` -> `'pesanan'`, `'KURIR KAFE'` -> `'Kurir Kafe'`.

### 4. `frontend/src/views/InvoiceV2View.vue`
- **KRITIS — Hapus Kebocoran Data Demo:** Hapus `{ ...DEMO_INVOICE, ...parsed }`! Gunakan `findStoredV2Order` dari `v2OrderHelper.ts` sehingga field kosong pada order nyata tidak pernah tertimpa nama/HP/alamat dummy (`Rian Ramadhan`). (`DEMO_INVOICE` hanya dipakai bila memang mode demo eksplisit).
- Gunakan `safeFormatDateWib`, `formatV2OrderAddons`, `getV2OrderEtaText`, dan `formatRupiah` (hapus `BigInt(...)` rawan crash di kalkulasi total/item).
- Seragamkan istilah: `'Ambil di Kafe'` -> `'Ambil Sendiri'`, `'GoSend Instan'` -> `'Estimasi GoSend'`.

## Verifikasi Fase 4
- Jalankan `npm run build` di `frontend/` dan pastikan exit code `0`.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-20-frontend-phase4-customer-refactor.md`.
