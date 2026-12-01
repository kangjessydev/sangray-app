# Brief: Penyesuaian Kartu Bar/Kitchen Orderan V2 & Detail Order V2

- **Untuk:** role-frontend   **Dari:** role-asisten   **Tanggal:** 2026-11-16
- **Disetujui user:** ya

## Tujuan
Menyesuaikan hierarki informasi kartu antrean Bar/Kitchen pada `AdminOrdersV2View.vue` (`/v2/admin/pesanan`) serta menyelaraskan desain halaman Detail Order `AdminOrderDetailV2View.vue` (`/v2/admin/orders/:id`) dengan bahasa desain V2 (Kurir/Orderan V2), tetap menggunakan data dummy frontend tanpa menyentuh backend/database.

## Konteks
- Hasil audit `/role-asisten` atas screenshot `/v2/admin/pesanan` menunjukkan kartu antrean Bar/Kitchen saat ini masih meniru urutan Kurir (alamat & patokan terlalu dominan, blok COD terlalu tinggi).
- Seluruh pekerjaan tetap fokus **Frontend-only + data dummy (`DEMO_ADMIN_ORDERS` di `src/utils/adminOrderHelpers.ts`)**.

## Yang diminta
1. **`frontend/src/views/AdminOrdersV2View.vue` (Kartu Antrean Bar/Kitchen):**
   - **Hapus blok Alamat & Patokan dari kartu list** (informasi alamat & patokan cukup tampil di halaman Detail Order).
   - **Naikkan Daftar Item (Kitchen Checklist) ke posisi utama** tepat di bawah baris Pelanggan & Layanan (`qty` + nama menu + subteks varian/addon lembut + smooth expand bila `> 2` item).
   - Tambahkan pill jadwal/PO ringkas bila relevan (`ASAP` / `Terjadwal` / `PO`) di baris layanan bersama `Antar` / `Pickup`, serta tampilkan kotak `Catatan:` pelanggan (bila ada) dekat daftar item.
   - **Ringkas blok pembayaran menjadi 1 baris strip** (`LUNAS • QRIS • Rp 62.000`, `COD • Rp 43.000`, atau `BELUM BAYAR • Transfer Bank • Rp 56.000`) tanpa rincian pecahan/kembalian COD di kartu list.
   - Pertahankan tombol aksi 1-baris `[WA] [Print] [Aksi Utama]` dan klik kartu untuk membuka `/v2/admin/orders/:id`.
2. **`frontend/src/views/AdminOrderDetailV2View.vue` (Detail Order Gaya V2):**
   - Selaraskan dengan desain V2 (`#F3F7F4` background, topbar menyatu `#F3F7F4/95`, kartu `rounded-3xl`, inner box `#F7FAF8`, tombol `rounded-full`).
   - Topbar: Tombol Back bulat, `#orderNumber`, pill status, serta ikon **Print** (membuka `vaul-vue` BottomSheet Cetak/Unduh/Kirim Email struk) & **Refresh**.
   - Kartu 1 (Pelanggan & Layanan): Avatar inisial 2 huruf, Nama + No. HP, tombol ikon **WA hijau** & **Telepon**, pill `Antar / Pickup` + jadwal (`ASAP / Slot / PO`). **Khusus Antar:** kotak `#F7FAF8` berisi Alamat lengkap + tombol `Maps` + `Patokan:`.
   - Kartu 2 (Kitchen Checklist): Daftar lengkap seluruh item (tanpa lipatan), varian/addon, badge `PO`, **subtotal per item (`tabular-nums`)**, dan kotak `Catatan Pelanggan`.
   - Kartu 3 (Rincian Tagihan / Struk Mini): Status bayar + metode, breakdown (`Subtotal Menu`, `Ongkos Kirim`, `Diskon`, `Total Tagihan`), plus `Uang Pelanggan` & `Siapkan Kembalian` jika COD.
   - Kartu 4 (Timeline Riwayat Status) + tombol sekunder `Batalkan Pesanan` (`vaul-vue` BottomSheet).
   - Sticky Bottom Bar (`rounded-full`): 1 tombol utama sesuai tahap status + pintasan ke `/v2/kurir` jika status `ready` & `delivery`.

## Di luar cakupan
- Tidak mengubah file backend (`src/`) maupun skema database.
- Tidak mengubah `CourierV2View.vue`.

## Kriteria selesai
1. Kartu di `/v2/admin/pesanan` tidak menampilkan Alamat/Patokan, daftar item berada di posisi utama, dan blok bayar ringkas 1 baris.
2. `/v2/admin/orders/:id` tampil seragam dengan gaya V2 dan berfungsi interaktif dengan data dummy (`ord-demo-*`) termasuk BottomSheet Print/Email, Konfirmasi Lunas, Ubah Status, dan Batalkan Pesanan.
3. `npm --prefix frontend run build` (`vue-tsc -b && vite build`) keluar dengan exit code `0`.

## Pertanyaan terbuka
- Tidak ada (seluruh 3 poin telah disetujui user).
