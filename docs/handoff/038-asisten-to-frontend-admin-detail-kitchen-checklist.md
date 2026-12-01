# Brief Handoff: Redesign Kitchen Checklist Detail Pesanan Admin (Sesuai Stitch + UX KDS)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-17
- **Status:** `open`
- **Prioritas:** Tinggi (disetujui user berdasarkan referensi Stitch Gambar 2 + standar KDS)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminOrderDetailV2View.vue`)

Perbarui Kartu 2 (`KITCHEN CHECKLIST`) & Kartu `CATATAN PELANGGAN`:

1. **Header Kitchen Checklist:**
   - Kiri: ikon `<ClipboardCheck />` atau `<ShoppingBag />` + **`KITCHEN CHECKLIST ({{ (order.items || []).length }} ITEM)`**.
   - Kanan: pill lembut **`Bar & Kitchen`** (`bg-[#F3F7F4] text-[#0F3822] border border-emerald-200/70 px-2.5 py-0.5 rounded-full text-[11px] font-bold`), atau tampilkan progres **`X/Y Beres`** apabila ada item yang sudah ditandai selesai.

2. **Tata Letak Per-Item (Mirip Stitch Gambar 2, Tanpa Baris Checkbox):**
   - Setiap item dibungkus area klik (`<button type="button">` atau `<div role="button" tabindex="0">`) agar **seluruh blok item dapat diketuk** untuk toggle status selesai/beres (`checkedItemIds[itemKey]`, juga mendukung `Enter`/`Space`).
   - **Baris atas item:**
     - Kiri: kotak qty `{{ item.quantity }}x` (`h-7 w-7 rounded-lg border border-emerald-200/80 bg-[#F3F7F4] text-[#0F3822] text-xs font-extrabold tabular-nums`). Saat item ditandai selesai, kotak ini berubah menjadi ikon `<Check />` hijau lembut (`bg-emerald-600 text-white border-emerald-600`).
     - Tengah: nama produk `text-[13px] font-bold text-gray-900` (saat selesai: `line-through text-gray-500`).
     - Kanan: subtotal harga `tabular-nums text-[13px] font-black text-gray-900` (saat selesai: `text-gray-400`).
   - **Kotak Opsi/Addon Grid 2-Kolom (`rounded-2xl bg-[#F7FAF8] border border-gray-200/70 px-3.5 py-2.5`):**
     - Tampilkan seluruh field opsi dalam **`grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs`**.
     - **Tanpa badge warna-warni** pada nilai opsi:
       - Label opsi (`Suhu:`, `Gula:`, `Tingkat Es:`, `Susu:`, `Topping:` atau opsi lainnya): `text-gray-500`.
       - Nilai yang terisi (selain `-`): **`font-bold text-[#0F3822]`** (teks biasa tebal hijau solid Sangray, seragam dengan `2.6 km`).
       - Nilai kosong (`-`): `text-gray-300 font-normal`.
   - **Kotak Catatan Per-Item (jika `item.note` ada):**
     - Kotak terpisah di bawah grid opsi (`rounded-xl bg-amber-50/80 border border-amber-200/70 px-3 py-2 text-xs text-amber-950`): **`Catatan:`** `font-bold` + isi catatan `italic`.
   - **State Selesai (Strikethrough + Dimming):**
     - Saat item diketuk beres, seluruh blok item meredup (`opacity-55 transition-opacity`) dengan nama produk dicoret (`line-through`), tanpa menghapus item dari daftar.
   - **Tanpa baris checkbox `"Sudah Diracik di Bar | STATION #BAR-1"`** (tidak perlu ditampilkan).

3. **Kartu Catatan Pelanggan (`cleanNote`):**
   - Pertahankan gaya kotak amber lembut (`bg-amber-50/75 border-amber-200/80 rounded-2xl p-3.5`) di bawah kartu Kitchen Checklist dengan label `CATATAN PELANGGAN:` dan teks kutipan/catatan yang rapi.

## Batasan
- Hanya ubah `frontend/src/views/AdminOrderDetailV2View.vue`.
- Jangan sentuh `src/` (backend) maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
