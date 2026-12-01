# Laporan Audit & Perbaikan: Crash Render Virtual DOM & Skeleton Loading Abadi pada Admin View

**Tanggal:** 2026-11-13  
**Auditor:** `role-inspektur`  
**Pelaksana Perbaikan:** `role-backend` & `role-frontend`  
**Status:** Terpecahkan & Terverifikasi 100%

---

## 1. Temuan Audit (Root Cause Analysis oleh `role-inspektur`)
Saat mengaudit laporan user: *"tombol refresh tidak menampilkan lagi datanya. tombol grid list dan filter tidak bisa diklik. dan sekarang halaman ini loading terus"*:

1. **Akar Masalah Utama (Backend Missing Items Contract):**
   - File: `src/modules/orders/orders.module.ts:100-111`
   - Endpoint `GET /api/v1/admin/orders` hanya melakukan `select().from(orders)` tanpa men-join atau meng-enrich item menu (`orderItems`).
   - Setiap objek pesanan memiliki `order.items === undefined`.

2. **Trigger Crash Render Frontend (Virtual DOM Failure):**
   - File: `frontend/src/views/AdminView.vue:602`
   - Pada Mode Grid, terdapat kode template:
     `v-for="item in order.items.slice(0, 2)"` dan `v-if="order.items.length > 2"`.
   - Ketika pengguna mengklik toggle Grid (atau saat halaman dimuat ulang dan membaca `localStorage.getItem('sangray_admin_order_view_mode') === 'grid'`), Vue mencoba me-render kartu Mode Grid.
   - Karena `order.items` bernilai `undefined`, pemanggilan `.slice()` melempar eksepsi fatal:
     `Uncaught TypeError: Cannot read properties of undefined (reading 'slice')`.
   - **Efek Domino:**
     1. Virtual DOM Vue 3 berhenti me-render (crash pada siklus patch).
     2. Seluruh event listener tombol (`Refresh`, `Grid/List`, `Filter Status`) menjadi lumpuh/mati.
     3. State `loadingData` membeku pada tampilan skeleton abu-abu berkedip selamanya.

---

## 2. Tindakan Perbaikan Terpadu
1. **Backend (`src/modules/orders/orders.module.ts`):**
   - Menambahkan batch fetching `orderItems` dan `orderItemAddons` menggunakan klausa `inArray(orderItems.orderId, orderIds)`.
   - Menggabungkan items ke dalam setiap order response secara efisien tanpa masalah N+1 query.
   - Hasil curl terverifikasi: `GET /api/v1/admin/orders` kini mengembalikan daftar item menu nyata (`productNameSnapshot`, `quantity`, `subtotal`, `addons`).

2. **Frontend (`frontend/src/views/AdminView.vue`):**
   - Membentengi seluruh akses properti items:
     - `v-for="item in (order.items || [])"`
     - `(order.items || []).slice(0, 2)`
     - `(order.items || []).length > 2`
   - Memastikan `filteredOrders` selalu memeriksa eksistensi `ordersList.value` dan elemen order sebelum memfilter string.
   - Menambahkan fallback `ordersList.value = []` dan jaminan `loadingData.value = false` pada blok `finally` `fetchOrders()`.

---

## 3. Bukti Verifikasi
- **Verifikasi API Backend:**
  `curl -s http://localhost:3000/api/v1/admin/orders -H "Authorization: Bearer <token>" | jq '.[0].items'` -> sukses mengembalikan data array item lengkap.
- **Frontend Build (`npm run build`):**
  `vue-tsc -b && vite build` lulus dalam 11.31 detik dengan 0 error.
- **Backend Test Suite (`npm test`):**
  30/30 unit & e2e test suite lulus 100%.
