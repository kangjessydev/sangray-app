# Handoff 107: role-asisten → role-backend

- **Dari:** `role-asisten`   **Untuk:** `role-backend`
- **Tanggal:** 2026-11-26
- **Status:** `done`
- **Prioritas:** tinggi

## Masalah / kebutuhan
Sesuai **ADR-015** ([decisions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/decisions.md)), Beranda Admin (`AdminView.vue`) akan dirombak menjadi **Dashboard Laporan & Overview Bisnis**. Untuk menjaga akurasi moneter `BIGINT`, zona waktu `Asia/Jakarta` (WIB), dan performa skala produksi tanpa N+1, `role-backend` perlu membangun endpoint agregasi khusus **`GET /api/v1/admin/analytics/overview?range=today|7d|30d`**.

## Spesifikasi Endpoint & Respons (Kontrak Fase 1 ADR-015)
- **Route:** `GET /api/v1/admin/analytics/overview`
- **Auth & RBAC:** `AdminAuthGuard`, `RolesGuard` — `@Roles('owner', 'manager', 'staff')` (blokir `courier` → `403`, unauth → `401`).
- **Query Params (Zod `.strict()`):** `range`: `'today' | '7d' | '30d'` (default `'7d'`).
- **Struktur Response `200 OK` (semua uang string `BIGINT`):**
  ```json
  {
    "range": "7d",
    "periodStart": "2026-11-20T00:00:00+07:00",
    "periodEnd": "2026-11-26T23:59:59+07:00",
    "kpi": {
      "totalRevenue": "0",
      "previousRevenue": "0",
      "revenueGrowthPct": null,
      "totalOrders": 0,
      "completedOrders": 0,
      "activeOrders": 0,
      "cancelledOrders": 0,
      "averageOrderValue": "0",
      "availableMenuCount": 0,
      "activePromoCount": 0
    },
    "revenueSeries": [
      { "bucket": "2026-11-20", "label": "20 Nov", "revenue": "0", "orders": 0 }
    ],
    "paymentBreakdown": [
      { "code": "gopay_qris", "label": "QRIS", "orders": 0, "revenue": "0" }
    ],
    "fulfillmentBreakdown": [
      { "type": "delivery", "label": "Delivery", "orders": 0, "revenue": "0" },
      { "type": "pickup", "label": "Pickup", "orders": 0, "revenue": "0" }
    ],
    "topProducts": [
      { "productName": "...", "qtySold": 0, "revenue": "0" }
    ],
    "recentOrders": [
      { "id": "...", "orderNumber": "...", "customerName": "...", "orderType": "delivery", "status": "placed", "paymentMethodCode": "...", "totalAmount": "0", "createdAt": "..." }
    ]
  }
  ```
- **Aturan Penting:**
  - `revenue` & `averageOrderValue` dihitung dari pesanan berstatus `'completed'` (atau lunas `'paid'` non-cancelled — gunakan konsisten `'completed'` seperti metrik omzet sebelumnya agar tidak bias oleh order batal/belum bayar).
  - `revenueSeries` wajib selalu mengisi seluruh bucket tanggal/jam secara lengkap (termasuk nilai `"0"` pada hari/jam tanpa transaksi agar grafik tidak bolong).
  - Aman saat seluruh tabel kosong (`0` baris — tanpa `NaN`/`Division by Zero`).
  - Tidak ada query di dalam loop (anti-N+1).

## Di luar cakupan
- Tidak mengubah skema database (`0` migrasi baru — memanfaatkan tabel eksisting `orders`, `order_items`, `products`, `promotions`).
- Tidak mengubah UI frontend (dikerjakan `role-frontend` di Fase 2 ADR-015).

## Kriteria selesai
- Modul `src/modules/analytics/` terdaftar di `AppModule`.
- Unit & integration test (`analytics.spec.ts`) menguji empty DB (`0` rows), kalkulasi `today`/`7d`/`30d`, RBAC `401`/`403`, dan `npm run lint && npm test` lulus 100%.
- `docs/contract/api-specs.md`, `docs/project-map.md`, dan `CHANGELOG.md` diperbarui.
- Handoff diterbitkan ke `role-frontend` untuk Fase 2 ADR-015.

## Disetujui user
ya (keputusan ADR-015 disepakati user pada 2026-11-26)
