# Laporan: `role-frontend` — Fase 5A: Helper Bersama Admin/Kurir & Sinkronisasi `CourierV2View.vue`

- **Tanggal:** 2026-11-20 | **Brief/handoff terkait:** [079a-asisten-to-frontend-phase5a-admin-helpers-and-courier.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/079a-asisten-to-frontend-phase5a-admin-helpers-and-courier.md)
- **Mode:** normal

## Ringkasan
Fase 5A telah diselesaikan pada 2 berkas target (`frontend/src/utils/adminOrderHelpers.ts` dan `frontend/src/views/CourierV2View.vue`) tanpa menyentuh `AdminOrdersV2View.vue` maupun `AdminOrderDetailV2View.vue` (disiapkan untuk Fase 5B). Helper tanggal kini terlindungi dari `Invalid Date` / `NaN`, helper bersama kanonis telah diekstrak ke `adminOrderHelpers.ts`, duplikasi helper lokal di `CourierV2View.vue` telah dihapus, sinkronisasi status kurir ke penyimpanan sisi Customer (`syncOrderPatchToCustomerStorage`) telah aktif, dan istilah food-delivery telah diseragamkan sesuai `docs/glossary.md`.

## Yang dikerjakan
1. **`frontend/src/utils/adminOrderHelpers.ts`:**
   - Mengganti parsing tanggal mentah dengan `safeFormatElapsedTime`, `safeFormatTimeWib`, dan `safeParseDate` dari `@/utils/v2OrderHelper` pada `formatElapsedTime` (L68-L70), `getElapsedTimeBadgeClass` (L72-L78), dan `formatDeliveryTiming` (L89-L103).
   - Mengamankan `parseOrderNoteAndCod` terhadap `totalAmount` non-numerik menggunakan `Number.isFinite` (L139-L141).
   - Menambahkan 4 helper kanonis bersama (L282-L416):
     - `formatCancellationReason(orderOrReason)` — memprioritaskan `cancellationReason` dengan fallback aman.
     - `getCompletionNote(order)` — memprioritaskan `completionNotes` sesuai kontrak, lalu `statusHistories`, lalu `completionNote`.
     - `getOrderPaymentProofUrl(order)` — membaca dari field order serta `findPaymentProofForOrder()` (`sangray_v2_payment_proofs`).
     - `syncOrderPatchToCustomerStorage(orderOrPatch)` — menyinkronkan `status`, `paymentStatus`, `prepEstimateMinutes`, dan `updatedAt` ke `sangray_v2_user_orders` dan `sangray_v2_pending_payment_*`, lalu memanggil `notifyV2OrdersUpdated()`.
   - Menyeragamkan istilah: `'Sedang Diracik'` -> `'Sedang Disiapkan'` (L22), `'Pickup Mandiri'`/`'Pickup'` -> `'Ambil Sendiri'` (L90, L236, L262), `'GoSend'` -> `'Estimasi GoSend'` (L238), `'No. Order'` -> `'No. Pesanan'` (L260).
2. **`frontend/src/views/CourierV2View.vue`:**
   - Menghapus helper lokal duplikat (`getItemCustomizationText`, `formatCancellationReason`, `getCompletionNote`, `getElapsedTimeClass`) dan mengimpor `formatCancellationReason`, `getCompletionNote`, `getElapsedTimeBadgeClass`, `getItemCustomizationText`, dan `syncOrderPatchToCustomerStorage` dari `@/utils/adminOrderHelpers` (L35-L48).
   - Menambahkan `toSafeNumber()` dan `formatDistanceKm()` serta memakai `safeParseDate()` pada `sortByOldest()` agar kalkulasi COD, `formatCompactRupiah()`, sorting tanggal, dan jarak (`km`) aman dari `NaN` (L419-L433, L457-L493, L900-L907, L1189-L1191).
   - Memanggil `syncOrderPatchToCustomerStorage(...)` di `updateDeliveryStatus()` saat kurir mengubah status ke `delivering` atau `completed` (L525-L534).
   - Menyeragamkan istilah food-delivery: `'Diracik Barista'` -> `'Sedang Disiapkan'` (L645), `'Di Bar'` -> `'Di Dapur'` (L759), `'Siap di Bar'` -> `'Siap di Dapur'` (L855), `'pesanan masih diracik barista'` -> `'pesanan sedang disiapkan dapur'` (L1157).
3. **Verifikasi Build & Istilah:**
   - `cd frontend && npm run build` (`vue-tsc -b && vite build`): exit code `0`, `2367 modules transformed`, built in `16.93s`.
   - `grep -inE "diracik|barista|bar & kitchen|orderan|di bar" frontend/src/utils/adminOrderHelpers.ts frontend/src/views/CourierV2View.vue`: 0 hasil.

## Checklist SOP (peran penulis kode)
- [x] **Baca masukan dulu**: Membaca `role-frontend/SKILL.md`, `docs/conventions.md`, `docs/glossary.md`, `079a`, `adminOrderHelpers.ts`, `v2OrderHelper.ts`, dan `CourierV2View.vue`.
- [x] **Cari dulu, baru tulis**: Menggunakan kembali `safeParseDate`, `safeFormatElapsedTime`, `safeFormatTimeWib`, `findPaymentProofForOrder`, `normalizeOrderLookupKey` dari `v2OrderHelper.ts` serta `notifyV2OrdersUpdated` dari `v2OrderReviewStorage.ts`.
- [x] **Batasan Fase 5A**: Hanya mengubah `adminOrderHelpers.ts` dan `CourierV2View.vue`; tidak mengubah `AdminOrdersV2View.vue` / `AdminOrderDetailV2View.vue`.
- [x] **Bukti build**: `npm run build` di `frontend/` sukses dengan exit code `0`.
- [x] **CHANGELOG Discipline**: Memperbarui `CHANGELOG.md` di bagian `[Unreleased] -> Diperbaiki`.

## Perubahan (peran penulis kode)
- File diubah:
  - [adminOrderHelpers.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/adminOrderHelpers.ts)
  - [CourierV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierV2View.vue)
  - [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md)
- File baru:
  - [2026-11-20-frontend-phase5a-admin-helpers-and-courier.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-20-frontend-phase5a-admin-helpers-and-courier.md)
- Dipakai ulang: `v2OrderHelper.ts` (`safeParseDate`, `safeFormatElapsedTime`, `safeFormatTimeWib`, `findPaymentProofForOrder`, `normalizeOrderLookupKey`), `v2OrderReviewStorage.ts` (`notifyV2OrdersUpdated`), `client.ts` (`formatRupiah`).

## Belum terverifikasi
- Pengujian runtime interaktif di browser (mengingat sesi ini fokus verifikasi statis `vue-tsc -b && vite build`).

## Log Penyimpangan
| Langkah/pertanyaan tambahan | Alasan | Disetujui user? |
|---|---|---|
| Tidak ada penyimpangan | Dikerjakan langsung sesuai instruksi Fase 5A (Handoff 079a) | - |

## Handoff yang dibuat
- Tidak ada handoff baru; Fase 5A siap dilanjutkan ke Fase 5B (`AdminOrdersV2View.vue` & `AdminOrderDetailV2View.vue`) oleh orkestrator/user.

## Rangkuman sesi
Fase 5A selesai dengan `npm run build` hijau (exit code `0`). Helper bersama di `adminOrderHelpers.ts` kini siap dipakai oleh `AdminOrdersV2View.vue` dan `AdminOrderDetailV2View.vue` pada Fase 5B.
