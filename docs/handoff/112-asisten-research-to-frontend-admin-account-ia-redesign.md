# Handoff 112: Penyederhanaan Arsitektur Informasi (IA) Halaman Profil & Pengaturan Admin

- **Dari:** `role-asisten` & `role-research`   **Untuk:** `role-frontend` & `role-simplifier`
- **Tanggal:** 2026-11-27
- **Status:** `done` *(Tahap T1 & T2 selesai dan terverifikasi pada 2026-11-27)*
- **Sumber Referensi UX (Open Attribution):**
  - Google Material Design 3 — *Modal Bottom Sheets vs Full-Screen Dialogs* (diakses 2026-11-27)
  - Apple Human Interface Guidelines — *Sheets & NavigationStack* (diakses 2026-11-27)
  - Nielsen Norman Group (NN/g) — *Mobile Bottom Sheets & Anti-Pattern Nested Overlays* (diakses 2026-11-27)
  - Benchmark Merchant POS: GoBiz, GrabMerchant, Square POS (diakses 2026-11-27)

## Prinsip Keputusan (Anti Nested BottomSheet)
1. **Inline di Halaman Parent (`/admin/account`):** Hanya untuk aksi 1-tap harian (*Status Toko Buka/Tutup*; atau *Status Siap Antar* pada mode Kurir).
2. **Sub-Halaman Penuh (Push Navigation dengan `StaffPageHeader` + tombol Kembali):** Wajib dipakai untuk menu yang punya **daftar CRUD bercabang (List → Tambah/Edit)** atau **berisi sub-picker** (`TimePickerField`), sehingga saat membuka form/picker hanya ada **maksimal 1 lapis BottomSheet** (menghapus anti-pattern 2–3 BottomSheet bertumpuk!).
   - `/admin/settings/schedule` — **Jam Buka & Pesanan Terjadwal**
   - `/admin/settings/shipping` — **Layanan Pengiriman**
   - `/admin/settings/payments` — **Metode Pembayaran**
3. **BottomSheet (1 Lapis, Selesai Langsung Tutup):** Hanya untuk pengaturan tunggal ringkas tanpa cabang:
   - **Profil & Lokasi Outlet** (`AccountBusinessProfileSheet`)
   - **Notifikasi & Suara Perangkat** (`AccountNotificationSettingsSheet` — menggabungkan Push, Suara Dering, & Tes Bunyi, menghapus jargon `"VAPID Terhubung"`)
   - **Alasan Tutup Toko** & **Konfirmasi Keluar**
4. **Dihapus dari Profil (`role-simplifier`):**
   - `AccountDeliveryCoverageSheet` (*Batas Jarak & Slot Antar Kurir* — usang sejak ADR-013 & Tahap S2).
   - Baris duplikat *Promo & Diskon* & *Broadcast* (sudah ada di Beranda Admin `DashboardTopMenuStrip`).

## Pembagian Fase Eksekusi (Phase-Gating)
- **Tahap T1 (Sub-Halaman Penuh Pengaturan — 3 Route):** Buat 3 sub-halaman penuh (`/admin/settings/schedule`, `/admin/settings/shipping`, `/admin/settings/payments`) dengan `StaffPageHeader` + tombol Kembali ke `/admin/account`, memindahkan konten `AccountWeeklyScheduleSheet`, `AccountShippingMethodsSheet`, & `AccountPaymentMethodsSheet` tanpa mengubah logika bisnis.
- **Tahap T2 (Perampingan `AdminAccountView` + BottomSheet Notifikasi + Pembersihan File Usang):** Rampingkan `AdminAccountView.vue` jadi 1 kartu atas + 5 baris menu dalam 3 grup, buat `AccountNotificationSettingsSheet.vue`, hapus `AccountDeliveryCoverageSheet.vue` & 3 wrapper sheet lama yang tidak terpakai, lalu `npm run verify:fe` & update `CHANGELOG.md` + `project-map.md`.
