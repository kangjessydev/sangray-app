# Laporan Eksekusi: Penyempurnaan Ergonomi Kartu Admin & Alur Detail Pesanan

- **Tanggal:** 2026-11-13
- **Peran:** `role-frontend`, `role-mobile`, `role-asisten`
- **Topik:** Akordion item menu kartu, penyelarasan vertikal status pembayaran, pemusatan tombol aksi tunggal ke sticky bottom bar, dan eliminasi risiko salah sentuh pembatalan.
- **Status:** Selesai & Terverifikasi (Build 0 Error, 30/30 Tests Pass).

---

## 1. Rangkuman Perubahan

Berdasarkan tinjauan visual (Gambar 1, 2, 3, 4) dan masukan pengguna:

### Gambar 1: Kartu Pesanan List Mode ([AdminView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminView.vue))
- **Akordion Item Menu:** Mencegah kartu memanjang berlebihan saat pesanan berisi banyak menu. Item pertama selalu terlihat, diikuti tombol toggle lipat/buka `+X item lainnya` dengan panah `ChevronDown`/`ChevronUp`. Dilengkapi `@click.stop` agar ketukan pada akordion tidak memicu navigasi ke halaman detail.
- **Pembersihan Kartu:** Menghapus tombol WA di kartu dan menghapus ikon panah `>` di samping badge status.
- **Penataan Pembayaran Vertikal:** Keterangan `via BANK_TRANSFER` / `via QRIS` kini berada tepat di bawah badge `LUNAS` / `BELUM BAYAR`.

### Gambar 2: Topbar Header ([AdminOrderDetailView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailView.vue))
- **Pembersihan Topbar:** Menghapus tombol `Chat WA` dari topbar karena sudah tersedia di Kartu Informasi Pemesan. Topbar kini bersih: hanya tombol kembali, nomor pesanan, dan tombol refresh.

### Gambar 3: Sticky Bottom Action Bar & Mitigasi Tombol Batal
- **1 Tombol Utama Tunggal (Full-Width):** Menghilangkan tombol berdampingan yang ukurannya tidak konsisten. Tombol kini selalu `w-full py-3.5` (tinggi ~48px ramah jempol), dengan teks bersih tebal tanpa ikon yang mendistorsi ruang.
- **Mitigasi Salah Sentuh Pembatalan:** Tombol "Batalkan" dikeluarkan dari Sticky Bottom Bar dan direlokasi ke bagian bawah konten sebagai teks tautan sekunder bergaris bawah (`Batalkan Pesanan Ini`) dengan modal konfirmasi.

### Gambar 4: Pemusatan Tombol "Konfirmasi Lunas" ke Sticky Bottom Bar
- **Alur Keputusan Terpadu:** Menghapus tombol konfirmasi dari dalam kartu pembayaran. Kasir/barista kini mengeksekusi semua keputusan di Sticky Bottom Bar:
  1. Jika pesanan belum lunas (`unpaid`), tombol utama bawah adalah: **"Konfirmasi Pembayaran Lunas"**.
  2. Begitu status lunas dikonfirmasi, tombol otomatis berganti ke tahap alur operasional berikutnya: **"Mulai Racik"** ➔ **"Pesanan Siap Saji"** ➔ **"Selesaikan Pesanan"**.

---

## 2. Bukti Verifikasi

1. **Vite & Vue-TSC Production Build:**
   ```bash
   cd frontend && npm run build
   # Hasil: ✓ 2250 modules transformed. Built in 9.66s. (Exit code 0, 0 error)
   ```
2. **Backend Unit & End-to-End Suite:**
   ```bash
   npm test
   # Hasil: 30 passed, 0 failed, 13 suites. (Exit code 0)
   ```
