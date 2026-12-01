# Brief: Penyelarasan Kartu Orderan Bar/Kitchen V2 Mengikuti Desain Stitch (Gambar 5–8)

- **Untuk:** role-frontend   **Dari:** role-asisten   **Tanggal:** 2026-11-17
- **Disetujui user:** ya

## Tujuan
Menyelaraskan desain kartu orderan pada `AdminOrdersV2View.vue` (`/v2/admin/pesanan`) mengikuti referensi Stitch (Gambar 5–8) agar lebih bersih, terstruktur, dan mudah dipindai oleh kasir/barista, sambil mempertahankan klik kartu ke Detail Order serta efek highlight `Pesanan Baru`.

## Konteks
- Perbandingan langsung Gambar 1–4 (tampilan lama) vs Gambar 5–8 (Stitch) yang disetujui user pada 2026-11-17.
- Tetap **Frontend-only + data dummy** (`DEMO_ADMIN_ORDERS` di `frontend/src/utils/adminOrderHelpers.ts`).

## Yang diminta
1. **`frontend/src/views/AdminOrdersV2View.vue` (Kartu Antrean Bar/Kitchen Gaya Stitch):**
   - **Hapus `border-l-4` tebal di sisi kiri kartu**; gunakan kartu `rounded-3xl bg-white border border-gray-200/75 shadow-sm` yang utuh. Pertahankan efek `.new-order-glow` lembut + ping dot untuk kartu `placed` yang belum dibuka.
   - **Kotak Daftar Item (`rounded-2xl bg-[#F8FAF9] border border-gray-200/60`):**
     - Qty (`1x`, `2x`) dibungkus badge kotak abu-abu lembut (`bg-gray-100 text-gray-700 rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums`).
     - Tambahkan pemisah tipis antar item (`divide-y divide-gray-200/60`).
     - Subteks varian/addon berlabel ringkas (`Suhu: Es • Gula: Normal`, dll.) menggunakan `text-[11px] text-gray-500`.
     - Catatan per-item (`item.note`) tampil sebagai teks miring oranye hangat (`italic text-[#C75A1F] text-[11px]`) tanpa kotak pembungkus.
     - Tombol expand (`> 2` item) menampilkan petunjuk nama item berikutnya, mis. `+1 item lainnya (Butter Croissant Hangat)`.
   - **Kotak Catatan Transaksi Terpisah di Luar Kotak Item:**
     - Jika ada `cleanNote`, tampilkan sebagai kotak tersendiri berwarna krem/amber lembut (`rounded-2xl bg-amber-50/70 border border-amber-200/70 px-3.5 py-2.5`) di bawah kotak item (pakai ikon Lucide `FileText`/`Info`, tanpa emoji).
   - **Strip Pembayaran Penuh (Tanpa Terpotong):**
     - Penuh 1 baris: kiri status + metode (dengan ikon Lucide: `Banknote`, `AlertTriangle`, `ShieldCheck`/`CheckCircle2`), kanan nominal `tabular-nums`, tanpa dijejali `Detail >` agar teks seperti `BELUM BAYAR • Transfer Bank` tidak terpotong.
   - **Baris Aksi Bawah (`[ Print ]` + `[ Aksi Utama ]`):**
     - Kiri: tombol ikon `Printer` (`h-10 w-10 rounded-xl border border-gray-200 bg-white`, `@click.stop="openPrintSheet(order)"`).
     - Kanan (`flex-1`): 1 tombol utama (`rounded-xl`/`rounded-full`, `whitespace-nowrap`, `@click.stop`) sesuai status:
       - `awaiting_payment` (belum lunas non-COD): `Cek Mutasi / Konfirmasi` (outline/soft rose atau netral seperti Stitch)
       - `placed`: `Terima & Racik →` (`bg-[#0F3822] text-white`)
       - `confirmed`: `Mulai Racik →` (`bg-[#C75A1F] text-white`)
       - `preparing`: `Selesai Diracik (Siap)` (`bg-[#C75A1F] text-white`)
       - `ready` (Pickup): `Serahkan ke Pelanggan` (`bg-gray-100 text-gray-800` / `bg-[#0F3822] text-white`) atau `ready` (Delivery): `Mulai Antar →` (`bg-[#0F3822] text-white`)
       - `delivering`: `Selesai` (`bg-[#C75A1F] text-white`)
     - Ketuk kartu tetap membuka `/v2/admin/orders/:id`.

## Di luar cakupan
- Tidak mengubah backend (`src/`), database, maupun `CourierV2View.vue`.

## Kriteria selesai
1. Kartu `/v2/admin/pesanan` tampil serasi dengan referensi Stitch Gambar 5–8 (tanpa `border-l-4`, kotak item ber-divider + badge qty + catatan item miring oranye, kotak catatan transaksi terpisah, strip bayar utuh tidak terpotong, dan tombol `[Print] [Aksi Utama]`), sambil mempertahankan klik kartu ke Detail Order dan glow `Pesanan Baru`.
2. `npm --prefix frontend run build` (`vue-tsc -b && vite build`) keluar dengan exit code `0`.

## Pertanyaan terbuka
- Tidak ada.
