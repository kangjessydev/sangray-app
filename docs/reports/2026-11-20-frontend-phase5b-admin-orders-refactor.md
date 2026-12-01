# Laporan Pengerjaan `role-frontend` — Fase 5B: Refactor & Sinkronisasi Kontrak Admin Orders

- **Tanggal:** 2026-11-20
- **Peran:** `role-frontend`
- **Handoff Acuan:** [079b-asisten-to-frontend-phase5b-admin-orders-refactor.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/079b-asisten-to-frontend-phase5b-admin-orders-refactor.md)
- **Acuan Audit:** [2026-11-20-inspektur-phase2-adversarial-admin-contract.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-20-inspektur-phase2-adversarial-admin-contract.md)

---

## Ringkasan Perubahan

### 1. [AdminOrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrdersV2View.vue)
- **Hapus Duplikasi Helper:**
  - Menghapus implementasi lokal `formatCancellationReason`, `getCompletionNote`, dan `getOrderPaymentProofUrl`, serta menggantinya dengan impor bersama dari `@/utils/adminOrderHelpers` bersama `syncOrderPatchToCustomerStorage`.
- **Sinkronisasi State & Kontrak:**
  - Memanggil `syncOrderPatchToCustomerStorage(...)` pada seluruh aksi mutasi status/pembayaran/ETA (`confirmPaymentReceived`, `rejectPaymentOrder`, `confirmAcceptAndPrepare`, `rejectPlacedOrder`, `confirmPickupHandover`, `confirmGoSendAction`, dan `handlePrimaryOrderAction` untuk `confirmed -> preparing` dan `preparing -> ready`).
  - Menambahkan pencatatan `statusHistories` yang sebelumnya terlewat pada `confirmAcceptAndPrepare` dan `handlePrimaryOrderAction` (`confirmed -> preparing`, `preparing -> ready`).
  - Menyamakan aksi GoSend selesai (`confirmGoSendAction` mode `'complete'`) agar ikut menyetel `order.paymentStatus = 'paid'`.
  - Mengamankan kalkulasi omzet `summaryMetrics.completedRevenue` dan `formatCompactRupiah()` dengan `Number.isFinite(...)` agar aman dari `NaN`.
  - Membersihkan `emailReceiptTimer` di `onUnmounted`.
- **Seragamkan Istilah Food-Delivery:**
  - `Orderan` / `Tidak ada orderan` → `Pesanan` / `Tidak ada pesanan`.
  - `Diracik` / `Racik` / `Di Bar` / `Antrean bar sedang penuh` → `Disiapkan` / `Siapkan` / `Di Dapur` / `Antrean dapur sedang penuh`.
  - `Sedang Diantar Kurir` → `Sedang Diantar Kurir Kafe`.

### 2. [AdminOrderDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue)
- **Hapus Duplikasi Helper:**
  - Menghapus duplikasi lokal `completionNoteText` (diganti `computed(() => getCompletionNote(order.value))`), `formatCancellationReason`, dan `getOrderPaymentProofUrl`, lalu mengimpor dari `@/utils/adminOrderHelpers` bersama `syncOrderPatchToCustomerStorage`.
  - Mengimpor `safeFormatDateWib` dari `@/utils/v2OrderHelper` untuk `formatDate()` agar aman dari `"Invalid Date"`.
  - Membersihkan `emailReceiptTimer` di `onUnmounted`.
- **Sinkronisasi Kontrak & Fitur ETA (`prepEstimateMinutes`):**
  - Mengganti `order.value?.discountAmount` menjadi `order.value?.productDiscountTotal ?? order.value?.discountAmount ?? 0` pada `totalDiscount` dengan guard `Number.isFinite(...)`.
  - Menambahkan `DrawerRoot` BottomSheet pemilihan `prepEstimateMinutes` (`10, 15, 20, 30` menit) lewat `openPrepareSheet()` & `confirmStartPreparing()` saat admin memulai penyiapan pesanan (`placed` / `confirmed` → `preparing`).
  - Mengirimkan `gosendDriverNote` pada payload `updateStatus` saat serah terima GoSend (`ready` → `delivering`) dan memanggil `syncOrderPatchToCustomerStorage(...)` pada semua perubahan status/pembayaran (`updateStatus`, `handleConfirmCancel`, `confirmPayment`, `confirmPickupHandover`, `confirmGoSendAction`).
- **Seragamkan Istilah Food-Delivery:**
  - `Bar & Kitchen` → `Dapur`.
  - `Terima & Racik` / `Mulai Racik` / `diracik barista` / `Barista mulai meracik...` → `Terima & Siapkan` / `Mulai Siapkan` / `mulai disiapkan dapur` / `Dapur mulai menyiapkan pesanan`.
  - `Sedang Diantar Kurir` → `Sedang Diantar Kurir Kafe`.

### 3. [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md)
- Menambahkan entri **Fase 5B — Refactor & Sinkronisasi Kontrak Admin Orders (Handoff 079b)** pada bagian `[Unreleased] -> Diperbaiki`.

---

## Verifikasi

1. **Build Frontend (`cd frontend && npm run build`):**
   - `vue-tsc -b && vite build` selesai dengan **exit code `0`** (`✓ 2367 modules transformed.`, `✓ built in 17.69s`).
2. **Pengecekan Istilah Lama (`grep -inE "diracik|barista|bar & kitchen|orderan|di bar"`):**
   - Output: `CLEAN: No matches found` pada `AdminOrdersV2View.vue` dan `AdminOrderDetailV2View.vue`.
