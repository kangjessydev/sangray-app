# Brief Handoff: Tambah Tombol Copy Kecil pada Kartu Nomor Pesanan di Detail Pesanan Admin

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Normal (permintaan langsung user)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminOrderDetailV2View.vue`)
- Pada kartu pembungkus Nomor Pesanan & Tanggal di bawah topbar (baris ~425–433):
  - Tambahkan tombol ikon `<Copy />` kecil (mis. `h-3.5 w-3.5`, warna lembut `text-gray-400 hover:text-[#0F3822]`, dengan area sentuh nyaman `p-1.5 -m-1 rounded-lg`) di ujung kanan atas sejajar baris nomor pesanan (`flex items-center justify-between gap-2`).
  - Saat diklik, salin `order.orderNumber` ke clipboard (`navigator.clipboard.writeText`), tampilkan umpan balik visual singkat (mis. ikon berubah menjadi `<Check class="h-3.5 w-3.5 text-emerald-600" />` selama 1.5–2 detik + `toastStore.copied('Nomor pesanan disalin')`).

## Batasan
- Hanya ubah `frontend/src/views/AdminOrderDetailV2View.vue`.
- Jangan sentuh `src/` (backend) maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
