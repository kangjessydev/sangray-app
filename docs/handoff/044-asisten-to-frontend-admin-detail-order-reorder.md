# Brief Handoff: Pindahkan Ikon Copy ke Samping Teks Nomor Order, Naikkan Daftar Pesanan, & Ubah Label

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (permintaan langsung user)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminOrderDetailV2View.vue`)

1. **Tombol Copy Tepat di Ujung Kanan Teks Nomor Pesanan:**
   - Ubah baris nomor pesanan dari `flex items-center justify-between` menjadi **`inline-flex items-center gap-1.5`** (sama persis seperti pola tombol salin nomor HP `08215566778 [copy]`), sehingga ikon `<Copy class="h-3.5 w-3.5" />` menempel tepat di sebelah kanan teks `#SG-20261113-1004`, bukan terlempar ke pojok kanan kartu.

2. **Pindahkan Urutan Kartu (Daftar Pesanan Naik ke Atas):**
   - Susun urutan kartu dari atas ke bawah menjadi:
     1. **Kartu Nomor Pesanan & Tanggal** (tepat di bawah topbar)
     2. **Kartu Daftar Pesanan** (dipindahkan ke atas, tepat di bawah Kartu Nomor Pesanan, agar admin/bar langsung melihat daftar item pesanan)
     3. **Kartu Catatan Pelanggan** (jika ada, tepat di bawah Kartu Daftar Pesanan)
     4. **Kartu Profil Pemesan & Pengiriman** (dipindahkan ke bawah Daftar Pesanan / Catatan Pelanggan)
     5. **Kartu Rincian Pembayaran & Riwayat Status** (tetap di bawah)

3. **Ganti Label `"KITCHEN CHECKLIST"` menjadi `"Daftar Pesanan"`:**
   - Ubah teks header kartu dari `KITCHEN CHECKLIST ({{ totalChecklistItems }})` menjadi **`Daftar Pesanan ({{ totalChecklistItems }})`** (hapus `uppercase` bila perlu agar tampil rapi sesuai penulisan `"Daftar Pesanan"`, tetap `font-extrabold text-xs text-gray-600`).

## Batasan
- Hanya ubah `frontend/src/views/AdminOrderDetailV2View.vue`.
- Jangan sentuh `src/` (backend) maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
