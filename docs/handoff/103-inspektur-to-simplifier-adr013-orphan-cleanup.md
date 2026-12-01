# Handoff 103: role-inspektur → role-simplifier

- **Dari:** `role-inspektur`   **Untuk:** `role-simplifier`
- **Tanggal:** 2026-11-25
- **Status:** `done`
- **Prioritas:** rendah *(opsional — tidak memblokir rilis ADR-013 maupun Wave 2 ADR-014)*

## Masalah / kebutuhan
Hasil audit Fase 1D ADR-013 ([2026-11-25-inspektur-adr013-e2e-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-inspektur-adr013-e2e-audit.md)) menemukan 2 komponen sheet lama di Admin Account yang kini berstatus *orphan files* (tidak lagi direferensikan di mana pun) serta penyempurnaan ringan A11y (`for`/`id` pada `<label>`) dan 1 redaksi pesan error lama.

## Bukti
1. Orphan files (`grep -rn "AccountDeliveryOperationsSheet\|AccountPaymentChannelsSheet" frontend/src/` → `NONE`):
   - `frontend/src/components/admin/account/AccountDeliveryOperationsSheet.vue` (`26.8 KB`)
   - `frontend/src/components/admin/account/AccountPaymentChannelsSheet.vue` (`10.3 KB`)
2. Label input tanpa `for`/`id`:
   - `frontend/src/components/admin/account/ShippingMethodFormSheet.vue:324-606`
   - `frontend/src/components/admin/account/PaymentMethodFormSheet.vue:278-480`
3. Redaksi error lama:
   - `src/modules/orders/orders.dto.ts:107` (`"Tipe pengantaran ('cafe_courier' atau 'gosend_estimate') wajib dipilih untuk delivery"`).

## Tindakan yang disarankan
1. Hapus `AccountDeliveryOperationsSheet.vue` dan `AccountPaymentChannelsSheet.vue` setelah persetujuan user, lalu catat di `CHANGELOG.md` sub-bagian `Dihapus & Alasan`.
2. (Opsional) Tambahkan `for`/`id` pada pasangan `<label>` & input di `ShippingMethodFormSheet.vue` & `PaymentMethodFormSheet.vue` serta perbarui redaksi pesan error di `src/modules/orders/orders.dto.ts:107`.

## Di luar cakupan
- Tidak mengubah perilaku fitur, skema DB, maupun endpoint `app_settings` legacy yang masih dipertahankan untuk kompatibilitas mundur.

## Kriteria selesai
- Kedua file yatim terhapus (tercatat di `CHANGELOG.md` & `docs/project-map.md`).
- `npm run verify:all` tetap hijau (`0` error).

## Disetujui user
menunggu
