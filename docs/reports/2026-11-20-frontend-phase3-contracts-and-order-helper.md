# Laporan: role-frontend — Fase 3 Standarisasi Glossary, Kontrak Order, Sanitasi `formatRupiah`, & Helper Tunggal (`v2OrderHelper.ts`)

- **Tanggal:** 2026-11-20
- **Brief/handoff terkait:** `docs/handoff/077-asisten-to-frontend-phase3-contracts-and-order-helper.md`
- **Mode:** normal

## Ringkasan
Fase 3 telah diselesaikan untuk membangun fondasi tunggal (*Single Source of Truth*) sebelum refaktor halaman Customer (Fase 4) dan Admin (Fase 5). Kamus istilah di `docs/glossary.md` dan kontrak order di `docs/contract/v2-order-syntax-contract.md` telah diselaraskan ke terminologi food-delivery seragam, fungsi `formatRupiah` di `frontend/src/api/client.ts` telah disanitasi agar aman terhadap desimal dan nilai non-numerik, modul `frontend/src/utils/v2OrderHelper.ts` telah dibuat sebagai sumber kebenaran tunggal untuk status/stepper/ETA/tanggal/addons/lookup lokal, serta `v2OrderReviewStorage.ts` dan `V2OrderReviewModal.vue` telah disinkronkan. Seluruh view (`OrdersV2View`, `TrackingV2View`, `InvoiceV2View`, `AdminOrdersV2View`, `AdminOrderDetailV2View`) tetap tidak diubah sesuai batasan fase.

## Yang dikerjakan
1. **Standarisasi `docs/glossary.md` & `docs/contract/v2-order-syntax-contract.md`:**
   - Menambahkan tabel *Kamus Istilah Kanonis Order & Food-Delivery V2* di [glossary.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/glossary.md#L17-L38) untuk `order`, `awaiting_payment` (2 fase), `placed`, `confirmed`, `preparing`, `ready`, `delivering`, `completed`, `cancelled`, `gosend_estimate`, `cafe_courier`, `pickup`, `kitchen`, dan `receipt`/`invoice`.
   - Mendaftarkan `prepEstimateMinutes?: number`, menegaskan `productDiscountTotal`, `cancellationReason`, dan `completionNotes`, serta mendokumentasikan aturan `awaiting_payment` dan validasi `sangray_v2_payment_proofs` (menolak `{}` kosong) di [v2-order-syntax-contract.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/v2-order-syntax-contract.md#L33-L86).
2. **Sanitasi `formatRupiah`:**
   - Memperbarui [client.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/api/client.ts#L44-L74) agar menerima `bigint | string | number | null | undefined`, menangani string integer besar via `BigInt`, mengurai string desimal (misal `"53000.00"`) dan angka float dengan `Math.round`, serta fallback aman ke `'Rp 0'` untuk `NaN`, `Infinity`, `null`, `undefined`, atau string non-numerik.
3. **Pembuatan `frontend/src/utils/v2OrderHelper.ts`:**
   - Mengimplementasikan [v2OrderHelper.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2OrderHelper.ts) berisi `getV2OrderStatusMeta`, `getV2OrderStepper` (progress bar clamped `0..100`), `getV2OrderEtaText` (memperbaiki bug `pickup` `asap` menjadi `'Estimasi siap 15-20 menit di outlet'`), `safeParseDate`, `safeFormatDateWib`, `safeFormatTimeWib`, `safeFormatElapsedTime`, `formatV2OrderAddons`, `isValidPaymentProofRecord`, `findPaymentProofForOrder`, `hasSubmittedPaymentProof`, `hydrateStoredV2Order`, `findStoredV2Order` (case-insensitive & trim `#`, tanpa data demo), dan `sortV2OrdersByNewest`.
4. **Sinkronisasi `v2OrderReviewStorage.ts` & `V2OrderReviewModal.vue`:**
   - Menghapus duplikasi pembacaan `sangray_v2_payment_proofs` di [v2OrderReviewStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2OrderReviewStorage.ts#L1-L161) dan menggantinya dengan import dari `v2OrderHelper.ts`, mengurutkan `getActivePaidOrders()` secara descending terbaru, dan mengubah tag `'Barista Ramah'` menjadi `'Pelayanan Ramah'`.
   - Mengubah placeholder `'rasa kopi'` menjadi `'rasa pesanan'` di [V2OrderReviewModal.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2OrderReviewModal.vue#L237).
5. **Verifikasi Build:**
   - Menjalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`): exit code `0`, `2367 modules transformed`, `built in 17.52s` tanpa error TypeScript maupun Vite.

## Checklist SOP (peran penulis kode)
- [x] Aturan 1 (Baca masukan dulu): patuh (`role-frontend/SKILL.md`, `docs/conventions.md`, `docs/glossary.md`, `docs/contract/v2-order-syntax-contract.md`, handoff `077`, serta seluruh file target dibaca sebelum edit).
- [x] Aturan 2 (Cari dulu, baru tulis): patuh (pencarian `grep` pemakaian `sangray_v2_*`, `prepEstimateMinutes`, `formatRupiah` dilakukan terlebih dahulu; `v2OrderHelper.ts` dibuat baru sesuai perintah eksplisit handoff `077` sebagai Single Source of Truth).
- [x] Aturan 3 (Batas wewenang & isolasi fase): patuh (tidak mengubah view Customer maupun Admin pada Fase 3).
- [x] Aturan 4 (Bukti build): patuh (`cd frontend && npm run build` lulus dengan exit code `0`).
- [x] Aturan 5 (CHANGELOG Discipline): patuh (`CHANGELOG.md` bagian `[Unreleased]` diperbarui).

## Perubahan (peran penulis kode)
- File diubah:
  - `docs/glossary.md` (+24/-0 baris)
  - `docs/contract/v2-order-syntax-contract.md` (+13/-6 baris)
  - `frontend/src/api/client.ts` (+32/-3 baris)
  - `frontend/src/utils/v2OrderReviewStorage.ts` (+22/-62 baris)
  - `frontend/src/components/v2/V2OrderReviewModal.vue` (+1/-1 baris)
  - `CHANGELOG.md` (+10/-0 baris)
- File baru:
  - `frontend/src/utils/v2OrderHelper.ts` (446 baris) — dibuat baru sesuai Handoff 077 sebagai Single Source of Truth status, stepper, ETA, tanggal aman, addons, dan lookup/hydration order lokal.
  - `docs/reports/2026-11-20-frontend-phase3-contracts-and-order-helper.md` (laporan ini).

## Belum terverifikasi
- Unit test runtime khusus fungsi `v2OrderHelper.ts` dan `formatRupiah` belum dijalankan (proyek frontend saat ini diverifikasi menggunakan `vue-tsc -b && vite build`). Integrasi ke view Customer & Admin akan dilakukan dan diverifikasi pada Fase 4 & Fase 5.

## Log Penyimpangan
| Langkah/pertanyaan tambahan | Alasan | Disetujui user? |
|---|---|---|
| - | Tidak ada penyimpangan | - |

## Handoff yang dibuat
- Tidak ada handoff baru dibuat; Fase 3 menyelesaikan ruang lingkup `077-asisten-to-frontend-phase3-contracts-and-order-helper.md` dan siap dilanjutkan ke Fase 4 & 5 oleh orkestrator/parent.

## Rangkuman sesi
Seluruh butir Fase 3 pada Handoff 077 telah diselesaikan, `npm run build` di `frontend/` lulus tanpa error (`vue-tsc -b && vite build`), `CHANGELOG.md` telah diperbarui, dan laporan disimpan di `docs/reports/2026-11-20-frontend-phase3-contracts-and-order-helper.md`.
