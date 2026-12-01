# Laporan Pengerjaan `Fix-11` — Frontend Upload Bukti Bayar (WebP), QRIS, Invoice API/QR Lokal & Pesan Lagi

- **Tanggal:** 2026-11-24
- **Peran:** `role-frontend`
- **Fase Roadmap:** `Fix-11` (Gelombang 6 — P0) pada [2026-11-24-master-fix-roadmap.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-24-master-fix-roadmap.md)
- **Temuan Ditutup:** `F-C12` *(FE bukti bayar)*, `F-C13` *(FE filter SVG)*, `F-C19`, `F-H14` *(FE)*, `F-H18`, `F-M10`, `F-M11`, `F-M12`
- **Keputusan Terkunci Diterapkan:** Keputusan #1 (Opsi A — kompresi WebP FE <= 450 KB + tolak SVG) & Keputusan #2 (Opsi A — sembunyikan/hapus tombol mock "Kirim Struk ke Email")
- **Status:** **SELESAI & TERVERIFIKASI BUILD (`exit 0`)**

---

## 1. Pencarian Utilitas Eksisting & Verifikasi Dependensi (Live Registry Ping)

- **Cari Dulu, Baru Tulis:** Hasil inspeksi `frontend/src/utils/` menemukan utilitas [imageWebp.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/imageWebp.ts) (`compressImageToWebpDataUrl`) sudah ada dan dipakai ulang di `PaymentBankTransferCard.vue` (diperkuat dengan `isAllowedRasterImageFile()` untuk penolakan SVG serta kompresi adaptif `maxSizeKb` agar siap dipakai ulang di `Fix-13`).
- **Live Registry Ping (2026-11-24):** Untuk menghasilkan QR Code lokal di browser tanpa layanan eksternal (`F-M12`):
  - `npm view qrcode version` ➔ `1.5.4` (terpasang `qrcode@^1.5.4` di `frontend/package.json`)
  - `npm view @types/qrcode version` ➔ `1.5.6` (terpasang `@types/qrcode@^1.5.6` di `frontend/package.json`)

---

## 2. Ringkasan Perubahan Per Berkas

| Berkas | Baris (`+/-`) | Temuan | Ringkasan Perubahan & Bukti Lokasi (`file:baris`) |
| :--- | :---: | :--- | :--- |
| [imageWebp.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/imageWebp.ts) | `+89 / -23` | `F-C12`, `F-C13` | Menambahkan `ALLOWED_RASTER_IMAGE_MIMES` & `isAllowedRasterImageFile()` (L1–L24) untuk menolak SVG/non-raster sebelum decode; menambahkan opsi `maxHeight` & kompresi adaptif `maxSizeKb` dengan penurunan kualitas bertahap + fallback JPEG (L88–L166). |
| [PaymentBankTransferCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/payment/PaymentBankTransferCard.vue) | `+73 / -37` | `F-C12`, `F-C13` | Mengganti `FileReader` mentah dengan `compressImageToWebpDataUrl` (`maxWidth: 1280`, `maxHeight: 1280`, `quality: 0.82`, `maxSizeKb: 450`) + pengecekan eksplisit `isAllowedRasterImageFile()` sebelum decode (L52–L97); membatasi input `<input type="file" accept="image/png,image/jpeg,image/webp" />` (L194–L200); menambahkan indikator kompresi & pesan error ramah. |
| [PaymentQrisCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/payment/PaymentQrisCard.vue) | `+49 / -137` | `F-M10`, `F-H14` | Menghapus matriks QR dummy `QR_MODULES` & NMID palsu `ID1026000123456`; menolak URL placeholder `placehold.co` (L17–L24); menampilkan state kosong jujur `"QRIS belum dikonfigurasi oleh toko, silakan gunakan Transfer Bank atau hubungi kasir."` bila `qrisImageUrl` kosong (L83–L97). |
| [PaymentV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue) | `+414 / -110` | `F-C12`, `F-H14`, `F-H18`, `F-M10`, `F-M11` | Membatasi `isExplicitDemo` hanya di `import.meta.env.DEV` (L66–L70); memperketat `isPaymentConfirmed` murni dari `paymentStatus === 'paid'` (L151–L155); mengalihkan pesanan COD langsung ke `/tracking/:id?t=...` (L417–L427); menambahkan `fetchInstructionsForOrder()` & kartu error + tombol `Muat Ulang Instruksi` bila `GET /payments/instructions/:orderNumber` gagal (L318–L359, L1100–L1122); menggunakan `paymentExpiresAt` dari server untuk countdown (L455–L468); menjadikan respons API `POST /orders/:orderNumber/payment-proof?token=...` sebagai sumber kebenaran status bukti bayar (L773–L864); memperbarui `handleReorder()` dengan revalidasi `fetchPublicCatalog({ availableOnly: true })` dan mapping `a.addonOptionId \|\| a.optionId` (L541–L738). |
| [InvoiceV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/InvoiceV2View.vue) | `+117 / -170` | `F-C19`, `F-M12` | Menyambungkan `loadInvoice()` ke `GET /api/v1/orders/:orderNumber?token=...` sehingga `/invoice/:id?t=...` berfungsi lintas-tab/incognito (L306–L350); mengganti `api.qrserver.com` dengan generator QR Code lokal `QRCode.toDataURL` (L154–L180, L837–L856); menghapus tombol/drawer mock "Kirim Email" dan menggantinya dengan aksi "Bagikan Struk" (L743–L763). |
| [AdminOrderReceiptSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderReceiptSheet.vue) | `+4 / -62` | `F-C19` | Menghapus form & handler mock `handleSendEmailReceipt` (`setTimeout`) sesuai Keputusan #2; menyederhanakan judul sheet menjadi `"Cetak & Unduh Struk"` (L47–L115). |
| [package.json](file:///home/kangjessy/Documents/projects/sangray-app/frontend/package.json) | `+2 / -0` | `F-M12` | Menambahkan `qrcode@^1.5.4` dan `@types/qrcode@^1.5.6`. |

---

## 3. Bukti Verifikasi Konkret

### A. Build & Type-Check Produksi (`vue-tsc -b && vite build`)
```text
$ cd /home/kangjessy/Documents/projects/sangray-app/frontend && npm run build
> sangray-cafe-pwa@0.1.0 build
> vue-tsc -b && vite build

✓ 2454 modules transformed.
dist/assets/imageWebp-CTckNMIM.js            2.27 kB │ gzip:  1.14 kB
dist/assets/PaymentV2View-CEMrzHUN.js       39.22 kB │ gzip: 11.76 kB
dist/assets/InvoiceV2View-DOiKaS32.js       52.96 kB │ gzip: 17.75 kB
dist/assets/index-GTpxMNnZ.js              239.40 kB │ gzip: 83.21 kB
✓ built in 15.19s
Exit code: 0
```

### B. Audit `grep -rn` Kebersihan Kode
```text
=== 1. qrserver ===
grep -rn "qrserver" frontend/src/           -> 0 matches

=== 2. Kirim Struk / Email ===
grep -rn "Kirim Struk ke Email\|sendReceiptEmail\|emailStruk\|handleSendEmail" frontend/src/
                                            -> 0 matches

=== 3. accept=image/* in payment ===
grep -rn 'accept="image/\*"' frontend/src/components/v2/payment/
                                            -> 0 matches

=== 4. NMID dummy & QR_MODULES ===
grep -rn "ID1026000123456\|QR_MODULES" frontend/src/
                                            -> 0 matches
```

---

## 4. Checklist SOP & Standar Produksi (`role-frontend`)

- [x] **Anti-AI-Slop & Data Nyata:** Seluruh matriks QR dummy, NMID palsu, layanan QR eksternal (`api.qrserver.com`), dan fitur mock email (`setTimeout`) dihapus total; state kosong QRIS dan error instruksi pembayaran ditampilkan jujur.
- [x] **Zero CLS & Tabular Numbers:** Gambar QR Code lokal pada `InvoiceV2View.vue` memiliki dimensi eksplisit `width="144" height="144"`; seluruh nominal uang dan countdown tetap menggunakan `tabular-nums`.
- [x] **Transisi Spesifik:** Menghapus `transition-all` pada tombol yang disentuh di `PaymentBankTransferCard.vue`, `PaymentQrisCard.vue`, dan `InvoiceV2View.vue`, menggantinya dengan `transition-[background-color,transform]`.
- [x] **Disiplin Jejak Perubahan (`CHANGELOG.md`):** Pembaruan tercatat lengkap di `CHANGELOG.md` bagian `[Unreleased]` termasuk sub-bagian `Dihapus & Alasan`.
- [x] **Roadmap Tracker:** Status `Fix-11` diperbarui menjadi `DONE` di `docs/reports/2026-11-24-master-fix-roadmap.md`.
- [ ] **Uji E2E Browser Live (incognito `/invoice/:id?t=...`, upload bukti > 500 KB, Pesan Lagi):** *Belum terverifikasi secara interaktif di browser* — akan diverifikasi penuh pada fase `Fix-17` (Final Re-Audit & Smoke Live).
