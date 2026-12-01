# Laporan Implementasi Standarisasi Vaul Vue & Kalkulasi Realtime Checkout

- **Pelaksana:** `role-frontend`
- **Tanggal:** 2026-11-12
- **Terkait Tiket:** `docs/handoff/012-inspektur-to-frontend.md` (Status: Done)
- **Status Akhir:** SELESAI & DIVERIFIKASI (Build 100% lulus, 30/30 backend tests pass)

---

## 1. Rincian Pekerjaan yang Diselesaikan

### A. Perbaikan Kalkulasi Realtime & Reaktivitas Kurir (DS-01 & DS-02)
- **Frontend ([CheckoutView.vue#L295](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue#L295)):**
  - Rumus `deliveryFee` kini reaktif penuh membaca `selectedDeliveryType.value`.
  - Jika `selectedDeliveryType === 'gosend_estimate'`, ongkir menjadi Rp 12.000 (atau tarif quote GoSend).
  - Jika `selectedDeliveryType === 'cafe_courier'`, ongkir menjadi Rp 5.000 (atau tarif quote Kurir Kafe).
  - Saat pembeli mengklik salah satu kurir, angka total di bawah langsung bergeser seketika secara realtime.
- **Backend ([pricing.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.service.ts) & [orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts)):**
  - Endpoint quote dan checkout kini mendukung parameter `preferredDeliveryType`.
  - Backend tidak lagi menimpa pilihan GoSend menjadi kurir kafe jika jarak $\le 3$ km.
- **Pinia Reaktivitas ([cart.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/cart.ts)):**
  - Re-assignment array `items.value = [...items.value]` diterapkan pada `updateQuantity`, `updateItem`, dan `removeItem` untuk menjamin pemicu reaktivitas mutlak di seluruh watcher & computed.

### B. Standarisasi Bottom Sheet dengan `vaul-vue` (Anti-Reinventing the Wheel)
- Pustaka resmi `vaul-vue@0.4.1` dipasang di folder `frontend/`.
- Komponen reusable baru dibuat: `src/components/ui/AppDrawer.vue` berbasis primitive Radix/Reka UI (`DrawerRoot`, `DrawerPortal`, `DrawerOverlay`, `DrawerContent`, `DrawerTitle`, `DrawerDescription`).
- Seluruh 4 Bottom Sheet di `CheckoutView.vue` dimigrasikan ke `AppDrawer`:
  1. Drawer Pilihan Metode Pemesanan (Pesan Antar vs Pickup)
  2. Drawer Kupon Promo & Voucher Diskon
  3. Drawer Pilihan Metode Pembayaran (GoPay ➔ BCA ➔ COD)
  4. Drawer Tambah/Edit Catatan Item Menu
- **Keuntungan Pengguna:** Sheet kini mendukung gestur sentuhan alami mobile (*drag-to-dismiss* / swipe ke bawah), animasi pegas (*spring physics*), backdrop blur halus, dan focus management otomatis.

### C. Penataan Sesuai Gambar 1 & Gambar 2
- **Gambar 1 (Modal Pembayaran):**
  - Urutan baru:
    1. 📱 **GoPay QRIS Instan** (Pilihan utama & ada badge "Rekomendasi")
    2. 🏦 **Transfer Bank BCA** (Pilihan kedua)
    3. 💵 **Bayar Tunai di Tempat (COD)** (Pilihan **terakhir** dengan proteksi limit Rp 50.000 & kalkulator kembalian)
  - Default payment method terpilih di awal adalah **GoPay QRIS**.
- **Gambar 2 (Sticky Bottom Bar Ramping):**
  - Teks `"TOTAL"` **dihapus**.
  - Ukuran teks dibuat seimbang dan proporsional.
  - Ikon penanda bersih di sebelah metode (`📱 GoPay QRIS` + `ChevronUp`) dengan angka total tagihan tebal `tabular-nums text-base`.
- **A11y Opsi Kurir:**
  - Ditambahkan `role="radio"`, `:aria-checked`, dan navigasi keyboard `@keydown.enter` / `@keydown.space`.

---

## 2. Bukti Pengujian & Verifikasi

1. **Frontend Build:**
   ```bash
   cd frontend && npm run build
   # Hasil: ✓ built in 9.73s (0 errors, dist bundle siap produksi)
   ```
2. **Backend Tests:**
   ```bash
   npm test
   # Hasil: 30/30 unit & e2e tests lulus (Catalog, Orders, Payments, Pricing)
   ```
3. **Dokumen & Konvensi:**
   - [docs/conventions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/conventions.md) diperbarui dengan doktrin standarisasi komponen interaktif.
   - [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) diperbarui.
   - [docs/handoff/012-inspektur-to-frontend.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/012-inspektur-to-frontend.md) ditandai done.
