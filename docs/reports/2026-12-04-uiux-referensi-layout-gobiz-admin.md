# Referensi Desain Layout & Penempatan Data GoBiz untuk Admin Sangray

- **Tanggal:** 2026-12-04
- **Peran:** `role-uiux` / `role-asisten`
- **Status:** Referensi Desain & Backlog Peningkatan Admin
- **Sumber:** 15 tangkapan layar aplikasi GoBiz Merchant (terverifikasi 15/15)

---

## 1. Prinsip Inti Layout & Penempatan Data

Tujuan utama meniru pola GoBiz bukan sekadar menyalin widget atau menumpuk fitur, melainkan menata informasi agar **rapi, lega, tidak sempit, dan data tampil sesuai konteks tugas**:

1. **Lega & Tidak Sempit (*Breathing Room*)**
   - Satu kartu fokus pada satu tujuan utama.
   - Setiap baris daftar hanya memuat informasi inti (nama, harga, status) dan maksimal satu aksi cepat (toggle atau chevron `>`), sehingga tidak terasa sesak di layar ponsel.
2. **Data Tampil Sesuai Konteks Tugas**
   - Pisahkan operasional harian yang butuh kecepatan (buka/tutup toko, mematikan menu habis) dari konfigurasi struktural yang jarang diubah (edit deskripsi, harga modal, pengaturan jadwal mingguan).
   - Jangan meletakkan angka atau menu yang tidak relevan dengan pekerjaan kasir saat jam sibuk.
3. **Hierarki Visual Konsisten**
   - Peringatan atau status paling penting ditempatkan di bagian paling atas (mis. pill status toko di header, kartu jumlah menu habis di atas daftar kategori).
   - Aksi kontekstual diletakkan langsung di header layar terkait (mis. ikon `⚙️` pengaturan notifikasi di header Pesanan).
   - Modal/BottomSheet memakai footer sticky dengan maksimal 2 tombol yang tegas (`Batal` / `Simpan`).

---

## 2. Pola Konkret yang Siap Diadopsi (Prioritas & Backlog)

### Prioritas 1 (Quick-Win Operasional)
- **Pill Status Toko (`Buka / Tutup v`) di Header Beranda & Pesanan Admin:** Memungkinkan kasir/owner melihat status kafe dan melakukan buka/tutup cepat langsung dari layar utama tanpa harus masuk ke menu Akun.
- **Ikon `⚙️` Shortcut Pengaturan Notifikasi / Mode Kasir di Header Pesanan:** Kasir dapat langsung mengatur bunyi alarm/ringing dan Mode Kasir tanpa meninggalkan layar antrean pesanan.
- **Kartu `Daftar menu habis` + Toggle Stok Instan Terpisah dari Form Edit:** Mengumpulkan seluruh menu berstatus habis dalam satu kartu sorotan di atas daftar kategori lengkap dengan toggle cepat per baris, agar kasir tidak lupa menyalakan kembali menu dan tidak perlu membuka form edit penuh hanya untuk mengubah stok.

### Prioritas 2 (Peningkatan Lanjutan)
- **Tombol Privasi Sembunyikan Omzet (`👁️`) di Beranda Admin:** Melindungi angka pendapatan saat layar kasir atau ponsel terlihat pelanggan/orang lain.
- **Tab Pesanan 4 Status yang Bersih:** `Dalam proses | Terjadwal (kondisional jika allowScheduledOrders aktif) | Selesai | Batal`.
- **Kontrol Stok Level Variasi/Opsi:** Mematikan satu opsi yang habis (mis. susu oat atau tingkat kepedasan) sekaligus untuk seluruh menu terkait melalui grup variasi. *(Catatan prasyarat: perlu evaluasi skema DB grup variasi bersama terlebih dahulu).*

---

## 3. Yang Sengaja Tidak Ditiru (Anti-Bloat & Batas Teknis PWA)

- **Fitur Ekosistem Aggregator:** `GoPay Pinjam`, `GoModal`, `MyAds`, `Skor resto`, `Resto terlihat`, dan `BizTips` tidak relevan untuk PWA satu merek seperti Sangray dan hanya menambah kebisingan visual.
- **Toggle `Aktifkan notifikasi saat silent`:** PWA web tidak memiliki akses tingkat OS untuk memaksa audio menembus mode silent ponsel; fitur ini tidak boleh dijanjikan di UI web.
- **Kuota Stok Berulang Harian (`Atur stok penjualan`):** Untuk saat ini toggle biner **Tersedia / Habis** lebih cepat dan minim salah input dibanding manajemen kuota angka, kecuali nanti Sangray rutin menjual menu *limited batch*.
