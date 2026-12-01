# Laporan Tahap P2 — Penyelarasan 3 Formulir BottomSheet Admin ke Gaya Kanonis Sangray

- **Peran:** `role-frontend`
- **Tanggal:** 2026-11-27
- **Referensi:** [111-asisten-to-team-checkout-empty-and-admin-forms-backlog.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/111-asisten-to-team-checkout-empty-and-admin-forms-backlog.md) & [2026-11-27-inspektur-admin-bottomsheet-forms-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-27-inspektur-admin-bottomsheet-forms-audit.md)

## Ringkasan Perubahan
1. **[ShippingMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/ShippingMethodFormSheet.vue):**
   - Menghapus input angka `Urutan Tampil` dan input manual `Kode Unik *` (kini otomatis dibuat dari *Nama Layanan*).
   - Mengganti `<select>` sempit *Jenis Pemenuhan* & *Mode Tarif* menjadi kartu pilihan (*radio/pill cards*).
   - Mengganti seluruh checkbox native menjadi switch pil Sangray (`role="switch"`).
   - Menyelaraskan semua input/textarea ke `rounded-2xl border-gray-200 bg-[#F7FAF8]`, mengaktifkan drag handle & header standar `BottomSheet`, memindahkan tombol aksi ke sticky `#footer` (`Batal` + `Simpan`/`Buat Layanan`), serta membersihkan jargon teknis (`deterministik`, `BIGINT`, `RBAC Kurir`).
2. **[PaymentMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/PaymentMethodFormSheet.vue):**
   - Menghapus `Urutan Tampil`, auto-generate kode dari *Nama Metode Pembayaran*, dan mengganti label *"Archetype"* menjadi *"Jenis Pembayaran"* berbasis 3 kartu pilihan.
   - Mengganti seluruh checkbox native menjadi tombol pil (*Pesan Antar* / *Ambil Sendiri*) & switch pil Sangray (`role="switch"`).
   - Menyelaraskan input/textarea ke `rounded-2xl bg-[#F7FAF8]`, drag handle + header standar, dan sticky `#footer`.
3. **[AccountBroadcastNotificationsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountBroadcastNotificationsSheet.vue):**
   - Mengganti `<select>` kategori menjadi 2 tombol pil (*Promo* | *Info*) dan seluruh checkbox native menjadi switch pil Sangray.
   - Menghapus jargon teknis (`firstSeenAt`, `Web Push PWA`), menyelaraskan input ke `rounded-2xl bg-[#F7FAF8]`, serta memindahkan tombol *Tutup* & *Kirim Broadcast* ke sticky `#footer`.

## Bukti Verifikasi
- `npm run verify:fe` (`vue-tsc --noEmit`, `vitest run` **18/18**, `vue-tsc -b && vite build`) → **PASS**.
- `CHANGELOG.md` diperbarui di bagian `[Unreleased]` → `Dihapus & Alasan`.
