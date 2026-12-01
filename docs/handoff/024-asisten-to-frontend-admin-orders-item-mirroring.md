# Brief: Harga Per Item di Kartu Orderan & Cermin Addon Detail Produk di Detail Order V2

- **Untuk:** role-frontend   **Dari:** role-asisten   **Tanggal:** 2026-11-16
- **Disetujui user:** ya

## Tujuan
Menambahkan harga per item pada kartu list `/v2/admin/pesanan` dengan format opsi item 1-baris yang ringkas, serta menyelaraskan daftar addon/kustomisasi di Detail Order (`/v2/admin/orders/:id`) agar mencerminkan grup opsi di `ProductDetailV2View.vue` dan menampilkan `"-"` jika tidak diisi.

## Konteks
- Hasil review user atas screenshot `/v2/admin/pesanan` dan `/v2/admin/orders/:id` pada 2026-11-16.
- Grup opsi di `ProductDetailV2View.vue` meliputi: `Penyajian/Suhu`, `Takaran Gula`, `Tingkat Es Batu`, `Pilihan Susu`, `Tambahan Topping`, serta `Catatan untuk Barista`.
- Tetap **Frontend-only + data dummy** (`DEMO_ADMIN_ORDERS` di `frontend/src/utils/adminOrderHelpers.ts`).

## Yang diminta
1. **`frontend/src/views/AdminOrdersV2View.vue` (Kartu List Orderan):**
   - Kembalikan rincian opsi item ke **1 baris ringkas** (`getItemOptionsText(item)`, mis. `Es • Gula Normal`) agar lebih enak dibaca di kartu antrean.
   - **Tambahkan harga per item** (`formatRupiah(item.subtotal || 0)`) rata kanan (`tabular-nums`) pada setiap baris item (baik 2 item pertama maupun item ekspansi).
   - Pertahankan `Catatan:` per-item di bawah baris opsi (hanya tampil jika `item.note` ada).
2. **`frontend/src/utils/adminOrderHelpers.ts` & `frontend/src/views/AdminOrderDetailV2View.vue` (Detail Order — Kitchen Checklist):**
   - Tambahkan helper `getProductDetailOptionRows(item): Array<{ label: string; value: string }>` di `adminOrderHelpers.ts` yang memetakan item ke daftar poin grup opsi sesuai `ProductDetailV2View.vue`:
     - `Suhu / Penyajian` (dari `variantNameSnapshot`, atau `'-'`)
     - `Takaran Gula` (atau `'-'`)
     - `Tingkat Es` (atau `'-'`)
     - `Pilihan Susu` (atau `'-'`)
     - `Tambahan Topping` (gabungan topping, atau `'-'`)
     - `Catatan` (`item.note`, atau `'-'`)
   - Pada `AdminOrderDetailV2View.vue` (Kitchen Checklist), tampilkan poin-poin tersebut per baris ke bawah dengan nilai `"-"` bila tidak diisi.

## Di luar cakupan
- Tidak mengubah backend (`src/`), database, maupun `CourierV2View.vue`.

## Kriteria selesai
1. Kartu list `/v2/admin/pesanan` menampilkan opsi item 1 baris ringkas dan harga per item (`tabular-nums`) di kanan setiap item.
2. Detail Order `/v2/admin/orders/:id` menampilkan poin kustomisasi yang mencerminkan grup di `ProductDetailV2View.vue` dengan nilai `"-"` jika kosong.
3. `npm --prefix frontend run build` (`vue-tsc -b && vite build`) keluar dengan exit code `0`.

## Pertanyaan terbuka
- Tidak ada.
