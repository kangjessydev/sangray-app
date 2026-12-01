# Brief: Penyederhanaan Kartu Orderan Bar/Kitchen, Badge Spesifik & Highlight Pesanan Baru

- **Untuk:** role-frontend   **Dari:** role-asisten   **Tanggal:** 2026-11-16
- **Disetujui user:** ya

## Tujuan
Menyederhanakan kartu list `/v2/admin/pesanan` agar tidak menyerupai kartu Kurir (seluruh aksi dipusatkan di Detail Order), memperjelas label layanan & jadwal (`Kurir Kafe` / `GoSend` / `Pickup`, `Instan` pengganti `ASAP`), melengkapi catatan per-item pada data dummy, serta menambahkan efek visual lembut pada pesanan baru (`placed`).

## Konteks
- Diskusi lanjutan `/role-asisten` dengan user pada sesi 2026-11-16 untuk mematangkan data, metadata, dan struktur kartu `/v2/admin/pesanan` sebelum nanti diserahkan ke Stitch.
- Tetap **Frontend-only + data dummy** (tidak mengubah backend `src/`).

## Yang diminta
1. **`frontend/src/utils/adminOrderHelpers.ts`:**
   - Tambahkan properti `note` (catatan per-item) pada beberapa item di `DEMO_ADMIN_ORDERS` (mis. `"Es dipisah"`, `"Panggang agak kering"`) dan tambahkan `deliveryType: 'cafe_courier'` / `'gosend_estimate'` pada order delivery dummy agar variasi badge terlihat.
   - Perbarui `getScheduleBadgeLabel(order)` agar mengembalikan **`Instan`** (menggantikan `'ASAP'`) untuk order non-terjadwal/non-PO.
   - Tambahkan helper `getServiceBadgeLabel(order)` yang mengembalikan **`Kurir Kafe`**, **`GoSend`**, atau **`Pickup`**.
2. **`frontend/src/views/AdminOrdersV2View.vue`:**
   - **Hapus baris tombol aksi bawah** (`[WA]`, `[Print]`, `[Terima / Racik / ...]`) dari kartu list — seluruh aksi tetap ada di `AdminOrderDetailV2View.vue`.
   - Pada baris pembayaran kartu list (1 baris strip), tampilkan status bayar + total di kiri dan indikator **`Detail` + panah `ChevronRight`** di kanan sebagai penanda bahwa kartu dapat diketuk ke `/v2/admin/orders/:id`.
   - Tampilkan catatan per-item (`item.note`) secara jelas di bawah subteks varian/addon pada daftar item (tetap bedakan dengan `Catatan:` transaksi di bawah garis pemisah).
   - Gunakan `getServiceBadgeLabel(order)` (`Kurir Kafe` / `GoSend` / `Pickup`) dan `Instan` (bukan `ASAP`).
   - Tambahkan **efek visual kreatif & halus untuk kartu berstatus `placed` (`Pesanan Baru`)** yang belum dibuka/diterima:
     - Shadow/ring hijau lembut bernapas (CSS keyframe pulse halus pada `box-shadow`) + titik indikator berdenyut (`animate-ping` dot) di badge `Pesanan Baru`.
     - Lacak order yang sudah diketuk (`openedOrderIds` di state/session) atau saat status berubah dari `placed` agar efek berhenti setelah dibuka.
3. **`frontend/src/views/AdminOrderDetailV2View.vue`:**
   - Gunakan `getServiceBadgeLabel(order)` dan `Instan` (pengganti `ASAP`) agar konsisten dengan halaman list, serta pastikan `item.note` ikut tampil rapi di Kitchen Checklist.

## Di luar cakupan
- Tidak mengubah backend (`src/`), database, maupun `CourierV2View.vue`.

## Kriteria selesai
1. Kartu `/v2/admin/pesanan` tidak lagi memiliki tombol `[WA] [Print] [Ubah Status]`, diganti indikator panah ke Detail, menampilkan `Kurir Kafe`/`GoSend`/`Pickup` + `Instan`, catatan per-item terlihat di data dummy, dan kartu `Pesanan Baru` memiliki animasi shadow/glow lembut + dot berdenyut.
2. `npm --prefix frontend run build` (`vue-tsc -b && vite build`) keluar dengan exit code `0`.

## Pertanyaan terbuka
- Tidak ada.
