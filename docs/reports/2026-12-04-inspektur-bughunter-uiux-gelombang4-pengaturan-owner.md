# Laporan Audit Gelombang 4 — Pengaturan, Promo & Broadcast Owner

- **Tanggal:** 2026-12-04
- **Peran:** `role-inspektur` + `role-bug-hunter` + `role-uiux`
- **Mode:** Audit-Only (Read-Only, tanpa perubahan kode)
- **Acuan Bisnis & Desain:** Tanpa Pre-Order, Tanpa Pengiriman Terjadwal, Full Cashless (QRIS & Transfer, ADR-017); layout lega & kontekstual mengacu pada [2026-12-04-uiux-referensi-layout-gobiz-admin.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-12-04-uiux-referensi-layout-gobiz-admin.md)
- **Cakupan (7 halaman):** `/admin/promos`, `/admin/broadcasts`, `/admin/broadcasts/new`, `/admin/account`, `/admin/settings/schedule`, `/admin/settings/shipping`, `/admin/settings/payments`
- **Ringkasan Temuan:** **1 P0 (Kritis)**, **11 P1 (Tinggi)**, **8 P2 (Sedang)**, **1 P3 (Minor)** — Total **21 temuan terverifikasi**.

---

## Investigasi Root Cause: Mengapa Jadwal Jumat `08:00` Tertimpa Kembali Jadi `09:00–22:00`

Jalur simpan utama `AdminScheduleSettingsView.vue:182-233` → `PUT /admin/operations/settings` → `operations.module.ts:1015-1103` (termasuk mapping hari Jumat `5 -> 5`) secara struktur valid. Namun `role-bug-hunter` menemukan **1 bug kritis (`P0`) dan 3 celah pendukung (`P1`)** yang menyebabkan jadwal Jumat `08:00` gagal tersimpan atau diam-diam tertimpa kembali:

1. **`[P0]` Lost Update / Stale Overwrite di `/admin/account`:** Toggle **Status Toko** (`toggleStoreOpen()` & `submitClosedNote()` di `AdminAccountView.vue:180-246`) memanggil `PUT /admin/operations/settings` dengan mengirim **seluruh `storeOps.value` termasuk `weeklySchedule` dari cache klien**, alih-alih endpoint aman `POST /admin/operations/toggle-emergency`. Akibatnya, menutup/membuka toko dari tab/perangkat lain (atau sebelum fetch awal selesai) menimpa ulang `app_settings` dan `business_hours` di DB menjadi `09:00–22:00`.
2. **Jebakan 2-tahap `TimePickerField.vue` (`80-99`) + Tanpa Unsaved Guard (`AdminScheduleSettingsView.vue:243`):** Memilih chip cepat `08:00` belum meng-emit nilai sebelum menekan `Pilih 08:00`, dan menekan Back sebelum tombol `Simpan` membuang editan tanpa peringatan.
3. **`Samakan Jam` (`equalizeOpenDaysSchedule`, `:154-180`) menimpa dari Senin:** Menyalin jadwal hari buka pertama (Senin `09:00–22:00`) ke semua hari lain.
4. **Silent Auth Fallback (`operationalStorage.ts:1122-1133`):** Saat `GET /admin/operations/settings` gagal `401/403`, fungsi diam-diam fallback ke endpoint publik sehingga error sesi tidak terlihat sampai admin menekan Simpan.

---

## Ringkasan Status per Halaman

| No | Halaman | File Utama | Status | Ringkasan Utama |
|---|---|---|---|---|
| 1 | `/admin/promos` (Promo & Banner) | `AdminPromosView.vue` + `AdminPromoFormSheet.vue` + `AdminBannerFormSheet.vue` | **Perlu Perbaikan (P1/P2)** | Preset `/preorder` masih ada (`P1`), opsi `COD` & metode nonaktif muncul (`P1`), celah `validUntil` masa lalu + broadcast `expiresAt: null` (`P1`), drift `endsAt === startsAt` (`P1`), missing `sortOrder`/`usageLimit`/`maxlength` & lock toggle (`P2`). |
| 2 | `/admin/broadcasts` | `AdminBroadcastsView.vue` | **Perlu Perbaikan (P1/P2)** | `window.focus` refresh error menghapus daftar yang sudah tampil (`P1`); `<main>` tanpa `max-w-md mx-auto` & `aria-label` generik (`P2`). |
| 3 | `/admin/broadcasts/new` | `AdminBroadcastFormView.vue` | **Perlu Perbaikan (P1/P2)** | Preset `Pre-Order` masih ada (`P1`), kirim broadcast massal tanpa konfirmasi & tanpa idempotency + `imageUrl` manual tidak divalidasi FE (`P1`), `<main>` tanpa `max-w-md mx-auto` (`P2`). |
| 4 | `/admin/account` | `AdminAccountView.vue` + sheets | **Perlu Perbaikan (P0)** | `P0` Lost update `weeklySchedule` saat toggle Status Toko; `P1` label "Pesanan Terjadwal"; `P2` double localStorage write, validasi Maps URL, footer 1 tombol & tab pratinjau peran permanen. |
| 5 | `/admin/settings/schedule` | `AdminScheduleSettingsView.vue` + `TimePickerField.vue` | **Perlu Perbaikan (P1)** | `P1` Blok Pesanan Terjadwal mendominasi atas & default `true`, silent auth fallback, 2-step `TimePickerField` tanpa unsaved guard, `Samakan Jam` menimpa dari Senin. |
| 6 | `/admin/settings/shipping` | `AdminShippingSettingsView.vue` + `ShippingMethodFormSheet.vue` | **Perlu Perbaikan (P1/P2)** | `P1` Validasi `peakHour` saat nonaktif, jarak `<= 0` jadi unlimited, jam operasional tidak cek `startTime < endTime`; `P2` empty state menyesatkan saat error & form padat. |
| 7 | `/admin/settings/payments` | `AdminPaymentSettingsView.vue` + `PaymentMethodFormSheet.vue` | **Perlu Perbaikan (P1/P2)** | `P1` Opsi & copy COD/Tunai (`pay_on_fulfillment`, `codEnabled: true`) melanggar ADR-017; `P2` QRIS aktif lolos tanpa `qrImageUrl`, gap validasi rekening, empty state tanpa retry, & form padat. |

---

## Daftar Temuan Terverifikasi

### [P0 — Kritis]

#### 1. `/admin/account` — Lost Update / Stale Overwrite `weeklySchedule` & `business_hours` saat Toggle Status Toko
- **Lokasi:** `frontend/src/views/AdminAccountView.vue:93, 115-128, 180-246, 454-468` vs `src/modules/operations/operations.module.ts:470-561`
- **Bukti:** `toggleStoreOpen()` dan `submitClosedNote()` mengirim `PUT /admin/operations/settings` dengan seluruh objek `storeOps.value` (termasuk `weeklySchedule` dari cache) alih-alih `POST /admin/operations/toggle-emergency`, dan switch tidak dikunci selama initial fetch.
- **Rekomendasi:** Arahkan `toggleStoreOpen()` & `submitClosedNote()` ke `POST /admin/operations/toggle-emergency`, dan kunci switch saat initial load.

---

### [P1 — Tinggi]

#### 2. `/admin/settings/schedule` — Silent Fallback Auth ke Endpoint Publik
- **Lokasi:** `frontend/src/utils/operationalStorage.ts:1122-1133` & `frontend/src/views/AdminScheduleSettingsView.vue:138-143`
- **Bukti:** Saat `GET /admin/operations/settings` gagal `401/403`, fungsi fallback diam-diam ke `GET /operations/settings` sehingga error autentikasi tertutupi hingga user klik Simpan.
- **Rekomendasi:** Hilangkan fallback ke endpoint publik pada `fetchAdminOperationalSettingsFromApi()`.

#### 3. `/admin/settings/schedule` — Jebakan 2-Tahap `TimePickerField`, Tanpa Unsaved Guard, & `Samakan Jam` Menimpa dari Senin
- **Lokasi:** `frontend/src/components/TimePickerField.vue:80-99, 146-162` & `frontend/src/views/AdminScheduleSettingsView.vue:154-180, 243, 558-568`
- **Bukti:** Chip cepat `08:00` belum ter-commit tanpa menekan `Pilih 08:00`; Back membuang editan tanpa konfirmasi; `Samakan Jam` menimpa seluruh hari dari Senin.
- **Rekomendasi:** Tambah guard `isDirty` / `onBeforeRouteLeave`, perjelas label `Samakan Jam`, dan buat pilihan chip di `TimePickerField` lebih tegas/langsung.

#### 4. `/admin/settings/schedule` & `/admin/account` — Pengaturan Pesanan Terjadwal Masih Mendominasi & Default `true`
- **Lokasi:** `AdminScheduleSettingsView.vue:25, 239-240, 270-466`, `AdminAccountView.vue:140-154, 594-595`, `operationalStorage.ts:622`, `operations.dto.ts:338, 515`
- **Bukti:** Blok `Izinkan Pesanan Terjadwal` (default `true`) menempati bagian teratas halaman jadwal dan mendominasi judul menu di `/admin/account`.
- **Rekomendasi:** Ubah default `allowScheduledOrders` ke `false`, jadikan `Jam Buka Mingguan` fokus utama, dan lipat opsi terjadwal.

#### 5. `/admin/settings/payments` — Opsi & Copy COD/Tunai Masih Terpajang (ADR-017)
- **Lokasi:** `AdminPaymentSettingsView.vue:242, 278`, `PaymentMethodFormSheet.vue:42, 365, 413, 609-631`, `operationalStorage.ts:198`, `operations.dto.ts:461, 568`
- **Bukti:** Subtitle, empty state, radio `pay_on_fulfillment` (*"Bayar di Tempat / Kasir — Tunai langsung"*), dan default `codEnabled: true` masih aktif.
- **Rekomendasi:** Sembunyikan pembuatan metode tunai baru, bersihkan teks *"bayar tunai"*, dan ubah default legacy `codEnabled` menjadi `false` (pertahankan data historis DB).

#### 6. `/admin/settings/shipping` — Bug Validasi `peakHour` Nonaktif, Jarak `<= 0` Jadi Unlimited, & Urutan Jam Kurir
- **Lokasi:** `ShippingMethodFormSheet.vue:213-218, 245-250` & `src/modules/pricing/shipping-methods.dto.ts:38-46, 79-85`
- **Bukti:** `peakHour` tetap dikirim/divalidasi saat `peakEnabled === false`; input jarak `0`/negatif berubah jadi `null` (tanpa batas); `operatingHoursSchema` tidak menolak `startTime > endTime`.
- **Rekomendasi:** Kirim/validasi `peakHour` hanya saat `enabled === true`, tolak jarak `<= 0`, dan validasi `startTime < endTime`.

#### 7. `/admin/promos` & `/admin/broadcasts/new` — Preset `/preorder` Masih Tampil Aktif
- **Lokasi:** `useAdminBanners.ts:46`, `AdminBannerFormSheet.vue:375-386`, `AdminBroadcastFormView.vue:17-22`
- **Rekomendasi:** Hapus preset `/preorder` dari kedua form.

#### 8. `/admin/promos` — Opsi `COD` (`cash`) & Metode Bayar Nonaktif/Tunai Masih Muncul di Promo Metode Bayar
- **Lokasi:** `AdminPromoFormSheet.vue:38-42, 92-97` & `useAdminPromos.ts:89-90`
- **Rekomendasi:** Hapus fallback `COD` dan filter `dynamicPaymentMethods` hanya yang `isActive` dan non-tunai.

#### 9. `/admin/promos` — Celah `validUntil` Masa Lalu + `maybeBroadcastPromo` Kirim Push Promo Kedaluwarsa & `expiresAt: null`
- **Lokasi:** `AdminPromoFormSheet.vue:698-703, 342-403`, `src/modules/promotions/promotions.service.ts:69-76`, `promoStorage.ts:1258-1277`
- **Bukti:** Form menerima tanggal kedaluwarsa masa lalu, dan `maybeBroadcastPromo` tidak memeriksa `isPromoExpiredByDate(promo.validUntil)` serta mengabaikan `validUntil` sehingga broadcast mendapat `expiresAt: null`.
- **Rekomendasi:** Tambah `:min-value` hari ini (WIB) di form, blokir broadcast untuk promo kedaluwarsa, dan turunkan `expiresAt` dari `validUntil` bila `endsAt` kosong.

#### 10. `/admin/promos` (Banner) — DTO Drift `endsAt === startsAt` (`<` di FE vs `<=` di BE)
- **Lokasi:** `frontend/src/composables/useAdminBanners.ts:415` vs `src/modules/banners/banners.dto.ts:96, 152`
- **Rekomendasi:** Ubah `<` menjadi `<=` di `useAdminBanners.ts:415`.

#### 11. `/admin/broadcasts` — `window.focus` Refresh Error Menghapus Daftar Broadcast yang Sudah Tampil
- **Lokasi:** `frontend/src/views/AdminBroadcastsView.vue:101-103, 224-237`
- **Rekomendasi:** Ubah kondisi blok error penuh menjadi `v-if="loadError && broadcasts.length === 0"`.

#### 12. `/admin/broadcasts/new` — Kirim Broadcast Massal Tanpa Konfirmasi & Tanpa Idempotency + `imageUrl` Tidak Divalidasi FE
- **Lokasi:** `frontend/src/views/AdminBroadcastFormView.vue:133-190, 444-453, 513-523` & `src/modules/notifications/notifications.service.ts:394-452`
- **Rekomendasi:** Tambah BottomSheet konfirmasi sebelum kirim massal, validasi `imageUrl` di FE, dan tambahkan proteksi idempotency/dedup singkat di backend.

---

### [P2 — Sedang]

13. **Empty State Menyesatkan saat API Gagal** di `/admin/settings/shipping` (`AdminShippingSettingsView.vue:142-151, 275-296`) & `/admin/settings/payments` (`AdminPaymentSettingsView.vue:146-160, 268-289`).
14. **Celah Validasi QRIS Kosong, Rekening Transfer, Maps URL, & Double `localStorage` Write** (`PaymentMethodFormSheet.vue:252-295`, `payment-methods.dto.ts:31-38`, `AccountBusinessProfileSheet.vue:41-45`, `AdminAccountView.vue:199-328`).
15. **Inkonsistensi Footer 1 Tombol `AccountBusinessProfileSheet` (`:176-189`), Tab Pratinjau Peran Permanen (`AdminAccountView.vue:373-407`), & Kepadatan Form Sheet 800+ Baris** (`ShippingMethodFormSheet.vue`, `PaymentMethodFormSheet.vue`).
16. **Schema Mirroring & DTO Drift di Promo/Banner:** Belum ada input `sortOrder` di `AdminBannerFormSheet.vue`, input kuota (`usageLimit`), dan `maxlength` input (`AdminPromoFormSheet.vue`, `AdminBannerFormSheet.vue`).
17. **Lock Aksi `toggle`, `edit`, dan `delete` di `/admin/promos` Tidak Saling Mengunci** (`useAdminPromos.ts:204-267`, `AdminPromoCard.vue:153-169`, `AdminBannerCard.vue:144-160`).
18. **Copy Internal `"daftar promo V2"` & Pesan Hapus Tidak Akurat** di `AdminPromoDeleteSheet.vue:23, 32`.
19. **Ketidakselarasan Lebar `<main>` Tanpa `max-w-md mx-auto` di `/admin/broadcasts*`** (`AdminBroadcastsView.vue:167`, `AdminBroadcastFormView.vue:203`) & duplikat `targetPath` di `AdminBannerCard.vue:69-81`.
20. **Aksesibilitas Chip (`aria-pressed`, `focus-visible`) & `aria-label` Tombol Kartu Generik** di `AdminPromoFormSheet.vue`, `AdminBannerFormSheet.vue`, `AdminPromoCard.vue:164`, dan `AdminBroadcastsView.vue:327-346`.

---

### [P3 — Minor]

21. **Drift Panjang `body` Broadcast (1000 vs 2000), `updatedAt` Tidak Diperbarui saat `PATCH` Broadcast (`notifications.service.ts:454-475`), & Batas 50 Item Tanpa Pagination (`AdminBroadcastsView.vue:87`).**
