# Laporan Pengerjaan: Rapikan Layout Tracking, Fix Navigasi Back, & Polish Invoice V2

- **Tanggal:** 2026-11-20
- **Peran:** `role-frontend`
- **Handoff Acuan:** [074-asisten-to-frontend-tracking-layout-back-nav-and-invoice.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/074-asisten-to-frontend-tracking-layout-back-nav-and-invoice.md)

## Ringkasan Perubahan

### 1. [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue)
- **Topbar & Badge Status (baris 515–545):** Memindahkan badge status pill (`getStatusInfo(orderData.status)`) ke sisi kanan topbar sticky dengan kelas `whitespace-nowrap shrink-0` dan indikator titik berdenyut untuk status aktif, serta menambahkan `truncate` pada judul topbar agar tidak meluap di layar sempit (`max-w-md`).
- **Header Kartu Atas (baris 655–670):** Menyajikan tombol salin nomor pesanan `#{{ orderData.orderNumber }}` dan tanggal `Dipesan {{ formatDate(orderData.createdAt) }} WIB` dengan ruang penuh sehingga tanggal tidak patah menjadi dua baris sempit.
- **Log Aktivitas Pembayaran (baris 386–433):** Memperbarui `loadLocalPendingOrder` agar ketika `resolvedStatus === 'awaiting_payment'` dan bukti/konfirmasi pembayaran sudah dikirim (`proof?.submittedAt || parsed.paymentSubmittedAt || parsed.paymentProofUrl`), catatan awal dari checkout (*"Pesanan dibuat, menunggu pembayaran pelanggan."*) diganti menjadi *"Bukti pembayaran dikirim, menunggu verifikasi kasir."*.
- **Navigasi Back (baris 61–69):** Mengubah `handleBack()` agar mengarahkan ke `/v2/pesanan` apabila `window.history.state?.back` mengandung `/v2/pesanan` atau `/v2/orders`, dan selain itu mengarahkan ke `/v2` (Beranda), sehingga tidak pernah kembali ke `/v2/pembayaran`.

### 2. [PaymentV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue)
- **Redirect Pasca Submit (baris 584–588):** Mengganti `router.push(...)` menjadi `router.replace(...)` saat mengarahkan ke `/v2/tracking/:id` setelah user menekan tombol kirim/konfirmasi pembayaran agar halaman pembayaran tidak tersimpan di riwayat navigasi.
- **Tombol Back Topbar (baris 613–620):** Mengganti `@click="router.back()"` menjadi `@click="router.push('/v2')"` dengan `aria-label="Kembali ke beranda"` agar tidak kembali ke `/v2/checkout`.

### 3. [InvoiceV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/InvoiceV2View.vue)
- **Tombol Back Header (baris 267–281 & 360–367):** Menambahkan `handleHeaderBack()` untuk tombol Back di header. Jika `window.history.state?.back` ada dan bukan `/v2/checkout` maupun `/v2/pembayaran` serta `window.history.length > 1`, tombol memanggil `router.back()` (kembali ke `Tracking` atau `Pesanan`); jika berasal dari `/v2/pesanan` atau `/v2/orders` diarahkan ke `/v2/pesanan`, dan fallback lainnya diarahkan ke `/v2`. CTA bawah (*Kembali ke Beranda Sangray*) tetap menggunakan `handleAttemptExit()`.

## Verifikasi
- Menjalankan `npm run build` (`vue-tsc -b && vite build`) di direktori `frontend/`:
  - **Hasil:** Exit code `0`, `2363 modules transformed`, selesai dalam `19.51s` tanpa error TypeScript maupun Vite.
- Pembaruan dokumentasi:
  - [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) diperbarui pada bagian `[Unreleased] -> ### Diperbaiki`.
