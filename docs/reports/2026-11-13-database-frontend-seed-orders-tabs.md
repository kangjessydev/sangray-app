# Laporan Pengerjaan: Pembersihan & Seeding Database Bersih serta Dwitampilan Papan Pesanan Admin FIFO

**Tanggal:** 2026-11-13  
**Peran:** `/role-database` & `/role-frontend`  
**Topik:** Pembersihan Total Data Dummy, Skrip Seeding Terstandar (`npm run db:seed`), dan Perombakan Dwitampilan Papan Pesanan Admin dengan Pengurutan Kronologis FIFO  
**Status:** Selesai & Terverifikasi  

---

## 1. Ringkasan Eksekutif

Sesi ini menyelesaikan dua sasaran utama sesuai persetujuan user:
1. **Pembersihan & Seeding Database (`/role-database`):**
   - Membersihkan 52+ kategori duplikat dan 210+ pesanan tes residu automated e2e testing tanpa menghapus akun login admin maupun data master pembayaran.
   - Menyediakan skrip seed terstandar di [src/database/seed.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/seed.ts) dan perintah `npm run db:seed` di [package.json](file:///home/kangjessy/Documents/projects/sangray-app/package.json).
   - Menanamkan 4 kategori resmi kafe Sangray (`Kopi Espresso & Signature`, `Non-Kopi & Teh Artisan`, `Makanan & Cemilan Kafe`, `Biji Kopi Sangray Roasted`), 16 variasi menu produk lengkap dengan skenario status ketersediaan (`isAvailable: true/false`), visibilitas publik (`isActive: true/false`), dan varian minuman.
   - Menyemai 6 pesanan kronologis berstatus nyata (`confirmed`, `preparing`, `ready`, `delivering`, `completed`) dengan selang waktu bertingkat.
2. **Perombakan Papan Pesanan Admin (`/role-frontend`):**
   - Menghadirkan navigasi dwitampilan status yang seragam dengan layar kurir kafe: Tab **Sedang Diproses** (menampung status `awaiting_payment`, `placed`, `confirmed`, `preparing`, `ready`, `delivering`) dan Tab **Riwayat Selesai** (menampung status `completed`, `cancelled`) lengkap dengan counter badge dinamis.
   - Mengimplementasikan pengurutan kronologis otomatis: pada tab aktif berlaku FIFO (*First In, First Out* — pesanan masuk duluan di posisi teratas) agar barista mendahulukan pesanan lama.
   - Menyematkan badge waktu tunggu relatif (*elapsed time badges*, e.g., "Baru saja", "8 mnt lalu", "25 mnt lalu") pada kartu pesanan Mode List maupun Mode Grid KDS.
   - Penyelarasan modal filter status dinamis sesuai tab aktif.

---

## 2. Rincian Perubahan Berkas

### A. Database & Backend
- **[src/database/seed.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/seed.ts):**
  - Pembersihan tabel relasional aman dengan `TRUNCATE ... CASCADE` (menjaga `admin_users`, `payment_methods`, `delivery_pricing_rules`).
  - Pembuatan 4 kategori resmi dan 16 item produk realistis.
  - Penambahan varian `Single / Double Shot` dan `Regular / Large`.
  - Pembuatan 6 pesanan bertahap dengan status, koordinat delivery, dan rincian item.
- **[package.json](file:///home/kangjessy/Documents/projects/sangray-app/package.json):**
  - Menambahkan script `"db:seed": "nest build && node dist/database/seed.js"`.

### B. Frontend (`AdminView.vue`)
- **[frontend/src/views/AdminView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminView.vue):**
  - Menambahkan state `orderTab = ref<'active' | 'completed'>('active')`.
  - Menghadirkan komponen Tab Switcher dwitampilan di atas Papan Pesanan.
  - Menghitung `activeOrdersCount` dan `completedOrdersCount`.
  - Menambahkan fungsi pembantu `formatElapsedTime` untuk menghitung durasi waktu tunggu relatif.
  - Memperbarui `filteredOrders` dengan pemisahan tab, pencarian, dan pengurutan kronologis FIFO (`createdAt` ASC untuk aktif, `completedAt/createdAt` DESC untuk riwayat selesai).
  - Menghadirkan badge waktu tunggu berikon `<Clock />` di header kartu Mode List dan Mode Grid.
  - Menyesuaikan `currentStatusOptions` pada Modal Filter Status agar kontekstual terhadap tab yang aktif.
  - Menambahkan ilustrasi empty state yang berbeda antara tab aktif ("Semua Pesanan Telah Diproses") dan tab riwayat ("Belum Ada Riwayat Selesai").

---

## 3. Bukti Verifikasi

1. **Verifikasi Seeding Database:**
   ```bash
   $ npm run db:seed
   🌱 Starting Sangray Database Clean Flush & Seeding...
   🧹 Cleaning old test orders, products, and categories...
   📁 Seeding categories...
   ☕ Seeding 16 realistic menu items...
   ✨ Adding variants...
   📦 Seeding realistic orders with chronological timestamps...
   ✅ Database clean flush & seeding successfully completed!
   📊 Summary:
      - 4 Categories seeded
      - 16 Realistic Products (13 Available, 3 Out-of-Stock, 14 Active, 2 Draft/Inactive)
      - 6 Chronological Orders (4 Active in different statuses, 2 Completed)
      - Couriers & Deliveries synchronized
   ```

2. **Verifikasi Isi Database PostgreSQL:**
   ```sql
   cafe_ordering=# SELECT c.name as category, count(p.id) as product_count FROM categories c LEFT JOIN products p ON p.category_id = c.id GROUP BY c.name, c.sort_order ORDER BY c.sort_order;
            category          | product_count 
   ---------------------------+---------------
    Kopi Espresso & Signature |             5
    Non-Kopi & Teh Artisan    |             4
    Makanan & Cemilan Kafe    |             4
    Biji Kopi Sangray Roasted |             3
   (4 rows)

   cafe_ordering=# SELECT order_number, customer_name, status, payment_status, total_amount, created_at FROM orders ORDER BY created_at ASC;
      order_number   | customer_name |   status   | payment_status | total_amount |         created_at         
   ------------------+---------------+------------+----------------+--------------+----------------------------
    SG-20261113-1006 | Budi Santoso  | completed  | paid           |        93000 | 2026-11-13 13:45:34.287+07
    SG-20261113-1005 | Maya Safitri  | completed  | paid           |        65000 | 2026-11-13 15:15:34.287+07
    SG-20261113-1001 | Rian Pratama  | confirmed  | unpaid         |        27000 | 2026-11-13 16:00:34.287+07
    SG-20261113-1002 | Siti Rahma    | preparing  | paid           |        61000 | 2026-11-13 16:20:34.287+07
    SG-20261113-1003 | Dimas Anggara | ready      | paid           |        25000 | 2026-11-13 16:30:34.287+07
    SG-20261113-1004 | Hendra Wijaya | delivering | unpaid         |        37000 | 2026-11-13 16:37:34.287+07
   (6 rows)
   ```

3. **Verifikasi Frontend Build:**
   ```bash
   $ cd frontend && npm run build
   ✓ 2252 modules transformed.
   dist/index.html                                 1.10 kB │ gzip:   0.60 kB
   dist/assets/index-B74hjVCD.css                 59.88 kB │ gzip:  13.94 kB
   dist/assets/AdminProductFormView-D_3BS3aP.js   17.85 kB │ gzip:   5.11 kB
   dist/assets/AdminOrderDetailView-CV-g1XQM.js   22.13 kB │ gzip:   6.31 kB
   dist/assets/index-CV6K8syk.js                 475.79 kB │ gzip: 142.96 kB
   ✓ built in 10.57s (0 errors)
   ```

4. **Verifikasi Backend Unit & End-to-End Tests:**
   ```bash
   $ npm test
   ℹ tests 30
   ℹ suites 13
   ℹ pass 30
   ℹ fail 0
   ℹ cancelled 0
   ℹ skipped 0
   ℹ duration_ms 5880.248666
   ```

---

## 4. Log Penyimpangan

*Tidak ada penyimpangan dari kesepakatan rencana.* Seluruh implementasi berjalan sesuai persetujuan user.
