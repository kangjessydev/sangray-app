# Laporan Peran: `role-frontend` — Halaman Invoice V2 (`/v2/invoice`) Fase 2 (Final)

**Tanggal:** 2026-11-15  
**Peran Pelaksana:** `role-frontend`  
**Status:** Selesai & Terverifikasi Build (`vue-tsc -b && vite build`)

---

## 1. Ringkasan Tugas
Menyelesaikan Fase 2 (fase akhir) pada [InvoiceV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/InvoiceV2View.vue) dengan membangun kartu struk kertas V2, aksi **Simpan PDF**, **BottomSheet Drawer Kirim Email**, serta 1 Primary CTA tunggal **Lacak Pesanan Sekarang** menuju `/v2/tracking`.

---

## 2. Perubahan yang Dilakukan
1. **Kartu Struk Kertas V2:**
   - Header `Sangray Kopi & Culture` (`Outlet Soreang • Jl. Sukaramai No. 111`), info pengantaran/ambil di kafe, dan pemisah sobekan (notch kiri-kanan + garis putus).
   - Rincian menu dan rincian biaya (`Subtotal Produk`, `Ongkos Kirim`, `Diskon Produk`, `Diskon Ongkir`, `Total Pembayaran`) dengan `tabular-nums shrink-0 whitespace-nowrap` (menghapus halusinasi Stitch seperti `+40 Poin Loyalitas`).
   - Barcode visual dan kode referensi `SNG-SOREANG-<orderNumber>`.
2. **Aksi Sekunder & BottomSheet Email (`vaul-vue`):**
   - Tombol sejajar **Simpan PDF** (`window.print()` dengan blok cetak bersih `hidden print:block`) dan **Kirim Email** (`openEmailDrawer`).
   - Drawer BottomSheet `vaul-vue` dengan validasi alamat email, token focus input standar V2 (`bg-[#F0F5F2] border-[#E2ECE5] focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10`), dan feedback pengiriman.
3. **Hierarki CTA Tunggal:**
   - Tombol solid `#0F3822` **Lacak Pesanan Sekarang** yang mengarah langsung ke `/v2/tracking?code=...&t=...`, diikuti tautan **Kembali ke Beranda Sangray** (`/v2`).
4. **Dokumentasi:**
   - Memperbarui [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md).

---

## 3. Verifikasi & Bukti
- **Perintah:** `npm --prefix frontend run build` (`vue-tsc -b && vite build`)
- **Hasil:** Exit code `0`, `✓ 2304 modules transformed.`, `✓ built in 11.87s` (menghasilkan `dist/assets/InvoiceV2View-DMXA9npY.js` `21.66 kB`).
- **Catatan:** Pengiriman email saat ini baru berupa simulasi UI + validasi di frontend; pengiriman email sungguhan melalui server nantinya memerlukan endpoint dari `role-backend`. Pengujian interaksi klik langsung di browser belum dijalankan pada sesi ini.
