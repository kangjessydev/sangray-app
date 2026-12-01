# Laporan `role-simplifier` — Fix-16B Batch 2 (God-View Decomposition: `F-M28`)

- **Tanggal:** 2026-11-25
- **Peran:** `role-simplifier`
- **Cakupan:** Dekomposisi 3 *God-Views* berikutnya (`TrackingV2View.vue`, `CourierV2View.vue`, `AdminOrderDetailV2View.vue`) agar masing-masing parent view jauh di bawah 800 baris (target ideal `< 450–550` baris) dengan prinsip **Zero Behavior Change**.

---

## 1. Perbandingan Baris Parent View (SEBELUM vs SESUDAH)

| Parent View | Sebelum (`wc -l`) | Sesudah (`wc -l`) | Perubahan | Status Target (`< 450–550`) |
|---|---:|---:|---:|---|
| [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue) | 1.375 | **222** | -1.153 (-83,9%) | Lulus |
| [CourierV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierV2View.vue) | 1.296 | **305** | -991 (-76,5%) | Lulus |
| [AdminOrderDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue) | 1.245 | **350** | -895 (-71,9%) | Lulus |
| **Total 3 Parent Views** | **3.916** | **877** | **-3.039 (-77,6%)** | **Lulus** |

---

## 2. Daftar File Baru (Composables & Sub-Komponen)

### A. Composables (`frontend/src/composables/`)
| File | Baris | Tanggung Jawab |
|---|---:|---|
| [useTrackingOrder.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useTrackingOrder.ts) | 689 | Route param sync, polling 15 detik (`AbortController`, pause saat tab tersembunyi, stop pada error 401/404 atau status terminal), guest order index sync, reorder dari katalog publik, review sync, & WhatsApp/invoice helpers. |
| [useCourierDashboard.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCourierDashboard.ts) | 540 | Fetch & polling 30 detik (`AbortController`, stop pada 401), sinkronisasi operasional/slot/radius/suara, deteksi & notifikasi chime pesanan `ready`, pengurutan/metrik COD, mutasi status kurir, & kontrol sheet WA/selesai. |
| [useAdminOrderDetail.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useAdminOrderDetail.ts) | 561 | Fetch detail pesanan (`AbortController` + 401 session clear), kitchen checklist per item, mutasi status/pembayaran/pembatalan/pickup/GoSend, & kontrol seluruh 7 sheet/lightbox. |

### B. Sub-Komponen Domain (`frontend/src/components/v2/`)
| File | Baris | Domain |
|---|---:|---|
| [TrackingSearchForm.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/tracking/TrackingSearchForm.vue) | 117 | Tracking — Mode pencarian nomor pesanan & token akses |
| [TrackingStatusCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/tracking/TrackingStatusCard.vue) | 288 | Tracking — Kartu status, ETA, banner pembayaran/batal, stepper 4-langkah, pembaruan terakhir |
| [TrackingReviewCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/tracking/TrackingReviewCard.vue) | 83 | Tracking — Kartu rating & ulasan pesanan selesai |
| [TrackingOrderSummaryCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/tracking/TrackingOrderSummaryCard.vue) | 189 | Tracking — Kartu info pengantaran/pickup, kontak dapur, item, & rincian biaya |
| [CourierActiveOrderCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/courier/CourierActiveOrderCard.vue) | 367 | Courier — Kartu pesanan aktif (`ready`/`delivering`), alamat/Maps, item accordion, COD/Lunas, & aksi |
| [CourierHistorySection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/courier/CourierHistorySection.vue) | 102 | Courier — Tab riwayat pengantaran & rekap setoran COD terkumpul |
| [CourierWhatsAppSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/courier/CourierWhatsAppSheet.vue) | 85 | Courier — BottomSheet template cepat WhatsApp pelanggan |
| [CourierCompleteSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/courier/CourierCompleteSheet.vue) | 111 | Courier — BottomSheet konfirmasi selesai diantar + verifikasi tunai COD |
| [AdminOrderDetailItemsCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderDetailItemsCard.vue) | 136 | Admin Order Detail — Kartu daftar pesanan & checklist dapur |
| [AdminOrderDetailCustomerCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderDetailCustomerCard.vue) | 148 | Admin Order Detail — Kartu pelanggan, kontak WA/telepon, layanan, & alamat/Maps |
| [AdminOrderDetailBillingCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderDetailBillingCard.vue) | 134 | Admin Order Detail — Kartu rincian tagihan, COD, & preview bukti transfer |
| [AdminOrderDetailActionBar.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderDetailActionBar.vue) | 123 | Admin Order Detail — Sticky bottom action bar sesuai status & tipe pengiriman |

---

## 3. Bukti Verifikasi Build & Regresi

### A. Build Produksi (`vue-tsc -b && vite build`)
- Perintah: `cd /home/kangjessy/Documents/projects/sangray-app/frontend && npm run build`
- Status: **Exit code `0`** (`✓ built in 16.05s`, 0 error TypeScript).
- Perbandingan ukuran chunk terkait (Vite production bundle):
  - `TrackingV2View`: `35.57 kB` (gzip `10.48 kB`) → `39.83 kB` (gzip `11.77 kB`)
  - `CourierV2View`: `37.88 kB` (gzip `10.97 kB`) → `41.78 kB` (gzip `12.17 kB`)
  - `AdminOrderDetailV2View`: `36.94 kB` (gzip `10.23 kB`) → `41.32 kB` (gzip `11.51 kB`)
  - `index` (main entry): `240.53 kB` (gzip `83.48 kB`) → `240.53 kB` (gzip `83.48 kB`) — tidak bertambah.

### B. Audit Regresi Hardening (`Fix-9`..`Fix-16A`)
- `grep -rn "transition-all" frontend/src/ | wc -l` → **`0`**
- `grep -rn "6281234567890" frontend/src/ | wc -l` → **`0`**
- Seluruh `window.open(...)` di file yang disentuh (`useCourierDashboard.ts:392`, `:399`, `:437`, `useAdminOrderDetail.ts:486`) tetap menyertakan `'noopener,noreferrer'`.
- Tidak ada prefix rute `/v2/` yang dimasukkan kembali.
- Seluruh atribut A11y (`aria-label`, `aria-pressed`, `role="alert"`, `focus-visible:ring-2`, `focus-visible:outline-2`) dipertahankan 100%.

---

## 4. Checklist SOP
- [x] Membaca `role-simplifier/SKILL.md`, `docs/conventions.md`, & menyelaraskan pola folder/penamaan dengan Batch 1.
- [x] Mengukur baseline `wc -l` dan `npm run build` sebelum refactor.
- [x] Memecah 3 God-Views ke composables kohesif & sub-komponen domain tanpa mengubah perilaku fitur.
- [x] Memverifikasi `npm run build` exit 0 dan audit regresi `transition-all` / `6281234567890` = 0.
- [x] Memperbarui `CHANGELOG.md` di bagian `[Unreleased]`.
- [x] Menyimpan laporan metrik ke `docs/reports/2026-11-25-simplifier-fix-16b-batch2.md`.
