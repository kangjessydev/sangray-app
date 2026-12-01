# Brief Handoff: Tampilkan Opsi/Addon Dinamis per Item & Rapikan Dummy Logis di Detail Order

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-17
- **Status:** `open`
- **Prioritas:** Tinggi (perbaikan logika tampilan opsi makanan vs minuman)

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/AdminOrderDetailV2View.vue`
- **Opsi Dinamis Mengikuti Data Item (`getKitchenOptionRows`):**
  - Jangan lagi memanggil `getProductDetailOptionRows(item)` yang memaksakan 5 slot tetap minuman (`Suhu`, `Takaran Gula`, `Tingkat Es`, `Pilihan Susu`, `Topping`) ke semua produk termasuk makanan.
  - Bangun `getKitchenOptionRows(item)` secara dinamis hanya dari opsi yang benar-benar ada pada item tersebut:
    - Jika `item.variantNameSnapshot` ada: tambahkan `{ label: 'Varian' (atau 'Suhu' jika bernilai Es/Dingin/Panas/Hot/Iced), value: item.variantNameSnapshot }`.
    - Untuk setiap entri di `item.addons`: tambahkan `{ label: addon.groupNameSnapshot || 'Opsi', value: addon.optionNameSnapshot }`.
  - **Sembunyikan Kotak Opsi Bila Kosong:** apabila `getKitchenOptionRows(item).length === 0`, jangan merender kotak `#F7FAF8` sama sekali (mis. produk makanan yang hanya punya catatan langsung menampilkan kotak `Catatan:` saja).
- **Rapikan Header `KITCHEN CHECKLIST`:**
  - Ubah judul menjadi `KITCHEN CHECKLIST ({{ totalChecklistItems }})` dengan `whitespace-nowrap` agar tidak patah 2 baris di samping pill `Bar & Kitchen`.

### 2. `frontend/src/utils/adminOrderHelpers.ts` (`DEMO_ADMIN_ORDERS`)
- Periksa seluruh item dummy di `DEMO_ADMIN_ORDERS` agar varian, addon, dan catatannya 100% logis untuk masing-masing jenis produk:
  - Produk **minuman** (*Cold Brew*, *Matcha Latte*, *Kopi Susu Aren*, *Caffe Latte*): gunakan varian suhu & addon minuman yang masuk akal.
  - Produk **makanan** (*Roti Bakar Srikaya Pasundan*, *Butter Croissant Hangat*): pastikan tidak punya addon minuman dan tampil logis (hanya catatan atau addon makanan yang relevan).

## Batasan
- Hanya ubah `frontend/src/views/AdminOrderDetailV2View.vue` dan `frontend/src/utils/adminOrderHelpers.ts`.
- Jangan sentuh `src/` (backend) maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
