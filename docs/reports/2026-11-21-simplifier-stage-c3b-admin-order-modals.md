# Laporan Refactor `role-simplifier` — Tahap C3B (Ekstraksi Modal/Sheet Bersama Admin Orders)

- **Tanggal:** 2026-11-21
- **Peran:** `role-simplifier`
- **Dasar Handoff:** [085b-asisten-to-simplifier-stage-c3b-admin-order-modals.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/085b-asisten-to-simplifier-stage-c3b-admin-order-modals.md)
- **Jenis Perubahan:** *Behavior-preserving refactor* (tanpa perubahan fitur, kontrak API, maupun perilaku bisnis)

---

## 1. Ringkasan Eksekusi

Seluruh 11 BottomSheet berbasis `vaul-vue` mentah (`<DrawerRoot>`/`<DrawerPortal>`/`<DrawerOverlay>`/`<DrawerContent>`) dan 2 blok Lightbox bukti transfer yang terduplikasi di [AdminOrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrdersV2View.vue) (5 sheet + 1 lightbox) dan [AdminOrderDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue) (6 sheet + 1 lightbox) telah diekstrak ke 7 komponen bersama di `frontend/src/components/v2/admin/orders/` menggunakan wrapper standar [V2BottomSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2BottomSheet.vue).

### Komponen Bersama yang Diekstrak (`frontend/src/components/v2/admin/orders/`)
1. [AdminOrderReceiptSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderReceiptSheet.vue) (`174` baris) — Cetak / PDF, unduh `.txt` (`buildOrderReceiptText`), dan kirim email struk (beserta cleanup `emailReceiptTimer` di `onUnmounted`). Dipakai di kedua view.
2. [AdminOrderPaymentVerifySheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderPaymentVerifySheet.vue) (`207` baris) — Verifikasi pembayaran lunas, preview bukti transfer, dukungan mode `inlineReject` (dipakai `AdminOrdersV2View`) maupun delegasi ke sheet pembatalan (dipakai `AdminOrderDetailV2View`).
3. [AdminOrderPrepSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderPrepSheet.vue) (`349` baris) — Pemilihan estimasi dapur `prepEstimateMinutes` (`10, 15, 20, 30` menit), mendukung `variant="accept"` (ringkasan item, COD, catatan pelanggan, dan form tolak inline di `AdminOrdersV2View`) serta `variant="compact"` (di `AdminOrderDetailV2View`).
4. [AdminOrderPickupHandoverSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderPickupHandoverSheet.vue) (`110` baris) — Konfirmasi serah terima pesanan pickup beserta peringatan pembayaran belum lunas. Dipakai di kedua view.
5. [AdminOrderGoSendSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderGoSendSheet.vue) (`167` baris) — Konfirmasi serah terima ke driver GoSend (`mode="handover"` dengan input `gosendDriverNote`) dan penyelesaian pesanan (`mode="complete"`). Dipakai di kedua view.
6. [AdminOrderCancelSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderCancelSheet.vue) (`78` baris) — Konfirmasi pembatalan pesanan dengan alasan opsional (dipakai di `AdminOrderDetailV2View`).
7. [AdminPaymentProofLightbox.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminPaymentProofLightbox.vue) (`60` baris) — Lightbox perbesar bukti pembayaran lengkap dengan listener tombol `Escape` & cleanup otomatis di `onUnmounted`. Dipakai di kedua view.

---

## 2. Metrik Perbandingan Sebelum vs Sesudah

### A. Jumlah Baris Kode (`wc -l`)

| Berkas | Sebelum | Sesudah | Selisih |
|---|---:|---:|---:|
| [AdminOrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrdersV2View.vue) | 1.875 | 1.178 | **-697 (-37,2%)** |
| [AdminOrderDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue) | 1.742 | 1.207 | **-535 (-30,7%)** |
| **Subtotal 2 View Utama** | **3.617** | **2.385** | **-1.232 (-34,1%)** |
| 7 Komponen Baru (`components/v2/admin/orders/*.vue`) | 0 | 1.145 | +1.145 |
| **Total Keseluruhan** | **3.617** | **3.530** | **-87 (-2,4%)** |

### B. Duplikasi & Boilerplate `vaul-vue` Mentah

| Indikator | Sebelum | Sesudah |
|---|---:|---:|
| Import `vaul-vue` / `<DrawerRoot>` di `AdminOrdersV2View.vue` | 5 drawer mentah | **0** |
| Import `vaul-vue` / `<DrawerRoot>` di `AdminOrderDetailV2View.vue` | 6 drawer mentah | **0** |
| Duplikasi Lightbox + `handleProofKeydown` | 2 tempat | **1 komponen bersama** |
| Duplikasi handler cetak/unduh/email struk + `emailReceiptTimer` | 2 tempat | **1 komponen bersama** |

### C. Ukuran Chunk Vite (`npm run build`)

| Chunk Vite | Sebelum | Sesudah | Perubahan |
|---|---:|---:|---:|
| `AdminOrdersV2View-*.js` | 55.68 kB (gzip 12.76 kB) | **29.40 kB** (gzip 8.19 kB) | **-26.28 kB (-47,2%)** |
| `AdminOrderDetailV2View-*.js` | 56.26 kB (gzip 13.01 kB) | **36.27 kB** (gzip 10.09 kB) | **-19.99 kB (-35,5%)** |
| Shared chunk (`AdminPaymentProofLightbox...js`) | — | 31.37 kB (gzip 7.83 kB) | Shared & cached lintas rute |
| **Total 2 Rute + Shared Chunk** | **111.94 kB** | **97.04 kB** | **-14.90 kB (-13,3%)** |

---

## 3. Bukti Verifikasi

1. **Zero `vaul-vue` / `DrawerRoot` mentah di kedua view:**
   - Perintah: `grep -n "vaul-vue\|DrawerRoot" frontend/src/views/AdminOrdersV2View.vue frontend/src/views/AdminOrderDetailV2View.vue`
   - Hasil: **0 kecocokan** (`0 matches (CLEAN)`).
2. **Type-check & Production Build:**
   - Perintah: `cd frontend && npm run build` (`vue-tsc -b && vite build`)
   - Hasil: **Exit code 0** (`✓ 2380 modules transformed`, `✓ built in 14.15s`, tanpa error TypeScript maupun warning baru).
3. **Pelestarian Perilaku (*Behavior-Preserving Checklist*):**
   - Payload `gosendDriverNote` pada `AdminOrdersV2View` (mode demo) dan `AdminOrderDetailV2View` (mode demo & API `PATCH /admin/orders/:id/status`) tetap utuh.
   - Pemilihan `prepEstimateMinutes` (`10, 15, 20, 30` menit) dan `syncOrderPatchToCustomerStorage()` tetap dipanggil pada seluruh transisi status.
   - Transisi selesai Pickup & GoSend tetap menyetel `paymentStatus = 'paid'` dan mencatat `statusHistories`.
   - Cetak (`window.print()`), unduh struk `.txt`, pengiriman email simulasi + cleanup timer `onUnmounted`, alasan pembatalan, serta Lightbox + tombol `Escape` tetap identik.
4. **Disiplin CHANGELOG:**
   - [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) diperbarui pada bagian `[Unreleased]` (`Dihapus & Alasan` dan `Diubah`).
