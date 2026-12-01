# Laporan Audit Khusus UI/UX: Seluruh Formulir di Dalam BottomSheet Admin (21 Sheet)

- **Tanggal:** 2026-11-27   **Cakupan:** 21 berkas `*Sheet.vue` di `frontend/src/components/admin/` + 2 sheet inline di `AdminMenuView.vue`
- **Mode:** Audit-Only (0 baris kode diubah)

---

## 1. Standar Gaya Kanonis Formulir Sangray (Acuan Asli Proyek)
Merujuk pada `AccountBusinessProfileSheet.vue`, `AccountWeeklyScheduleSheet.vue`, `ProductVariantEditorSheet.vue`, `AdminPromoFormSheet.vue`, & `AdminOrder*Sheet.vue`:
1. **Input Field:** `rounded-2xl border border-gray-200 bg-[#F7FAF8] focus:bg-white` (bukan `rounded-xl bg-white`).
2. **Toggle Boolean:** Switch pil (`role="switch"`, `w-11 h-6 rounded-full bg-[#0F3822]`), **bukan** `<input type="checkbox">` kotak native browser.
3. **Pilihan 2–4 Opsi:** Pill / Radio Card bergaya Sangray (bukan `<select>` native sempit 2 kolom yang terpotong di layar 360px).
4. **Aksi Simpan:** Slot `#footer` sticky di bawah sheet (`Batal` + `Simpan ...`), bukan tombol submit ikut tergulung di akhir form.
5. **Copywriting Manusiawi:** Bebas jargon developer (`BIGINT`, `deterministik`, `Archetype`, `firstSeenAt`).

---

## 2. Matriks Audit 21 Admin BottomSheet

| Sheet | `Urutan Tampil` | Checkbox Native | `<select>` Native | `rounded-xl` (Drift) | Slot `#footer` | Jargon Teknis | Status Keselarasan |
|---|---:|---:|---:|---:|---:|---:|---|
| `ShippingMethodFormSheet.vue` | **Ada** | **2** | **2** (terpotong) | **22** | Tidak | **1** (`BIGINT`, `deterministik`) | **Perlu Rombak Total** |
| `PaymentMethodFormSheet.vue` | **Ada** | **6** | **1** | **15** | Tidak | **17** (`Archetype`) | **Perlu Rombak Total** |
| `AccountBroadcastNotificationsSheet.vue` | Tidak | **2** | **1** | **7** | Tidak | **1** (`firstSeenAt`) | **Perlu Rombak Total** |
| `AccountPaymentMethodsSheet.vue` | Tidak | 0 | 0 | 3 | — (list) | **7** (`Archetype`) | **Perlu Rapikan Copy & Radius** |
| `AccountShippingMethodsSheet.vue` | Tidak | 0 | 0 | 3 | — (list) | 0 | **Perlu Rapikan Radius** |
| `AdminBannerFormSheet.vue` | **Ada** | **1** (notif baru) | **1** | 3 | Ya | 0 | **Perlu Rapikan Minor** |
| `AdminPromoFormSheet.vue` | Tidak | **1** (notif baru) | 0 | 7 | Ya | 0 | **Perlu Rapikan Minor** |
| `ProductAddonGroupSheet.vue` | **Ada** | 0 | 0 | 0 | Ya | 0 | **Hapus input `Urutan` bila disetujui** |
| `AdminMenuView.vue` (Form Kategori) | **Ada** | 0 | 0 | — | — | 0 | **Hapus input `Urutan` bila disetujui** |
| 12 Sheet lainnya (`AccountBusinessProfile`, `AccountWeeklySchedule`, `AdminOrder*`, `ProductVariantEditor`, `Delete*`) | Tidak | 0 | 0 | 0–3 | Ya / Confirm | 0 | **Sudah Selaras** |

---

## 3. Jawaban & Rekomendasi Terkait Field "Urutan Tampil" (`sortOrder`)
- **Kenapa sebelumnya ada:** Karena penerapan *Schema Mirroring* kaku terhadap kolom teknis `sort_order` di database.
- **Dampak UX:** Pemilik kafe di HP tidak perlu menebak angka `10 / 20 / 40`; selain memakan ruang form, tampilannya terasa teknis dan tidak rapi.
- **Rekomendasi:**
  - **Sembunyikan input `Urutan Tampil` dari semua form** (kolom `sort_order` di DB tetap aman dengan default `0`, otomatis terurut sesuai waktu dibuat `created_at`).
  - Jika nanti suatu saat butuh mengubah urutan (misal urutan banner atau metode bayar), gunakan gestur drag / tombol `▲▼` di halaman daftar — bukan input angka di form.
  - Sekalian pertimbangkan **auto-generate `Kode Unik`** secara otomatis di belakang layar dari *Nama Tampilan* pada Form Metode Pengiriman & Pembayaran (mirip auto-slug) agar admin cukup mengetik nama saja.
