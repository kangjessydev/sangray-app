# Brief: Perapian Badge Instan, Poin Addon Berlabel, Catatan Item Polos, & Hapus Tombol Maps di Order Admin V2

- **Untuk:** role-frontend   **Dari:** role-asisten   **Tanggal:** 2026-11-16
- **Disetujui user:** ya

## Tujuan
Menghapus badge `Instan` yang berlebihan, menampilkan varian & addon per poin ke bawah dengan keterangan label (mis. `Gula: Less Sugar`), menghilangkan kotak kuning mencolok pada catatan per-item, dan menghapus tombol `Maps` dari Detail Order Admin.

## Konteks
- Feedback langsung user atas screenshot `/v2/admin/pesanan` dan `/v2/admin/orders/:id` pada 2026-11-16.
- Tetap **Frontend-only + data dummy** (`DEMO_ADMIN_ORDERS` di `frontend/src/utils/adminOrderHelpers.ts`).

## Yang diminta
1. **`frontend/src/utils/adminOrderHelpers.ts`:**
   - Perbarui `getScheduleBadgeLabel(order)` agar mengembalikan `null` untuk pesanan instan biasa (hanya mengembalikan label jika `deliveryTimingType === 'scheduled'` atau `hasPreorder`).
   - Tambahkan helper `getItemOptionPoints(item): Array<{ label: string; value: string }>` yang memecah `variantNameSnapshot` dan `addons` menjadi daftar poin ke bawah dengan label (gunakan `groupNameSnapshot` jika ada, atau deteksi cerdas untuk data dummy/legacy seperti `Gula`, `Es`, `Susu`, `Topping`, atau fallback `Varian` / `Tambahan`). Perbarui `DEMO_ADMIN_ORDERS` agar mencontohkan `groupNameSnapshot` / nilai yang rapi (mis. `Suhu: Es`, `Gula: Normal`, `Susu: Oat Milk`).
2. **`frontend/src/views/AdminOrdersV2View.vue`:**
   - Jangan tampilkan badge `Instan` (tampilkan badge jadwal hanya jika `getScheduleBadgeLabel(order)` tidak `null`, misalnya `Terjadwal` / `PO`).
   - Render opsi/addon item **per poin ke bawah** menggunakan `getItemOptionPoints(item)` (`<ul class="mt-0.5 space-y-0.5">` dengan `Label: Value`).
   - Hilangkan pembungkus kuning mencolok (`bg-amber-50 border-amber-200`) pada `item.note`; tampilkan sebagai baris teks bersih lembut di bawah poin addon (mis. `Catatan: Es dipisah`).
3. **`frontend/src/views/AdminOrderDetailV2View.vue`:**
   - Render opsi/addon item per poin ke bawah menggunakan `getItemOptionPoints(item)` dan hilangkan pembungkus kuning mencolok pada `item.note` (samakan dengan list).
   - **Hapus tombol `Buka Maps`** dari blok alamat pengantaran (karena admin/barista bukan kurir; cukup tampilkan alamat dan `Patokan:`).

## Di luar cakupan
- Tidak mengubah backend (`src/`), database, maupun `CourierV2View.vue`.

## Kriteria selesai
1. Badge `Instan` tidak tampil di `/v2/admin/pesanan`; nama pelanggan tidak lagi terpotong oleh badge berlebih.
2. Addon/varian tampil per poin ke bawah berlabel (mis. `Gula: Less Sugar`), catatan per-item tampil polos tanpa kotak kuning, dan tombol `Maps` hilang dari `/v2/admin/orders/:id`.
3. `npm --prefix frontend run build` (`vue-tsc -b && vite build`) keluar dengan exit code `0`.

## Pertanyaan terbuka
- Tidak ada.
