# Brief Handoff: Polish Kartu Pelanggan & Alamat Detail Pesanan Admin (100% Sesuai Stitch)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-17
- **Status:** `open`
- **Prioritas:** Tinggi (disetujui user berdasarkan referensi Stitch Gambar 3)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminOrderDetailV2View.vue`)

Perbarui Kartu Pelanggan & Pengiriman (baris ~408–493) agar 100% mengikuti gaya visual & hierarki tipografi Stitch:

1. **Tombol WhatsApp Outline:**
   - Ganti SVG WhatsApp solid (`fill-current`) menjadi ikon WhatsApp **outline** (chat bubble + gagang telepon dengan `stroke="currentColor"`, `fill="none"`, `stroke-width="1.8"`), di dalam lingkaran `h-9 w-9 rounded-full border border-emerald-200 bg-emerald-50/50 text-emerald-600`, sehingga seimbang dengan tombol `<Phone />` di sebelahnya.

2. **Pill Kurir + Jadwal Menyatu:**
   - Gabungkan pill layanan dan jadwal menjadi **1 pill utuh**: `[Bike/Store] Kurir Kafe • Instan` (atau `GoSend • Instan` / `Pickup • ...` / `... • Pre-Order (PO)` / `... • Terjadwal`).
   - Gaya pill: `px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap`, dengan `bg-amber-50/90 text-amber-900 border border-amber-200/80` untuk `delivery` dan `bg-[#F3F7F4] text-[#0F3822] border border-emerald-200/80` untuk `pickup`.

3. **Badge Waktu Masuk (Subtle / Tidak Dominan):**
   - Tampilkan format **`Masuk {{ formatElapsedTime(order.createdAt) }}`** (mis. `Masuk 5 mnt lalu`).
   - **Hirarki warna lembut (non-dominan):** ganti class dinamis mencolok pada badge waktu ini dengan gaya netral halus `bg-gray-50/80 border border-gray-200/75 text-gray-500 text-[11px] font-medium tabular-nums` (ikon `<Clock class="h-3 w-3 text-gray-400" />`), agar tetap terbaca namun tidak mencuri fokus dari nama, metode kirim, dan alamat.

4. **Blok Lokasi & Patokan:**
   - **Header Alamat + Tombol `Maps`:**
     - Teks alamat dibuat tegas: `text-[13px] font-bold text-gray-900 leading-snug`.
     - Di kanan atas blok alamat, tambahkan tombol **`Maps`** (`rounded-xl bg-white border border-emerald-200/90 px-2.5 py-1.5 text-xs font-bold text-[#0F3822] shadow-2xs inline-flex items-center gap-1.5 shrink-0 hover:bg-emerald-50/40`) dengan ikon `<Map class="h-3.5 w-3.5" />` yang membuka Google Maps (`https://www.google.com/maps/search/?api=1&query=...` menggunakan koordinat `latitude,longitude` bila ada, atau `parsedAddress.address`).
   - **Jarak Estimasi:**
     - `Jarak estimasi:` memakai `text-[11px] text-gray-500`, sedangkan angkanya (`{{ (order.straightLineDistanceM / 1000).toFixed(1) }} km`) memakai **`font-bold text-[#0F3822]`**.
   - **Patokan:**
     - Ikon `<Flag class="h-3.5 w-3.5 text-rose-500 fill-rose-500/15 shrink-0 mt-0.5" />`.
     - Label **`Patokan:`** `font-bold text-gray-900`, dan isi patokan `text-gray-600 font-medium leading-snug`.

## Batasan
- Hanya ubah `frontend/src/views/AdminOrderDetailV2View.vue`.
- Jangan sentuh `src/` (backend) maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
