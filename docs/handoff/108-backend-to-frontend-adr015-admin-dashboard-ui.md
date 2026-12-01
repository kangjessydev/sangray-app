# Handoff 108: role-backend → role-frontend

- **Dari:** `role-backend`   **Untuk:** `role-frontend`
- **Tanggal:** 2026-11-26
- **Status:** `done`
- **Prioritas:** tinggi

## Masalah / kebutuhan
Endpoint agregasi **`GET /api/v1/admin/analytics/overview?range=today|7d|30d`** (Fase 1 ADR-015) telah siap dan lulus tes. Selanjutnya `role-frontend` merombak **Beranda Admin** (`AdminView.vue`) menjadi **Dashboard Laporan & Overview Bisnis** sesuai **ADR-015** ([decisions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/decisions.md#L114-L128)).

## Kontrak Endpoint
- `GET /api/v1/admin/analytics/overview?range=today|7d|30d` (Cookie `HttpOnly`, `owner`/`manager`/`staff`)
- Response: `{ range, periodStart, periodEnd, kpi, revenueSeries, paymentBreakdown, fulfillmentBreakdown, topProducts, recentOrders }` (uang dalam string `BIGINT`).
- Rating tetap dapat diambil dari `GET /api/v1/orders/rating-summary` (`fetchAdminRatingSummaryFromApi()`).

## Tindakan yang disarankan (Phase-Gated — Anti God-View <= 600 baris)
1. **API Client:** `frontend/src/utils/analyticsApi.ts` (typed client `fetchAdminAnalyticsOverview(range)`).
2. **Sub-komponen modular di `frontend/src/components/admin/dashboard/`:**
   - `DashboardTopMenuStrip.vue`: 4 ikon menu ringkas sejajar di paling atas ala GoBiz / GrabMerchant (**Pesanan**, **Menu**, **Promo**, **Broadcast** — tombol Broadcast membuka `AccountBroadcastNotificationsSheet` langsung atau navigasi cepat).
   - `DashboardRevenueChart.vue`: Grafik Tren Omzet interaktif (SVG murni ringan tanpa bloat bundle, bar/area chart + tap/hover tooltip + `tabular-nums`, empty state jujur saat semua nilai `0`).
   - `DashboardCompositionDonuts.vue`: 2 Diagram Donut SVG (**Metode Pembayaran** & **Delivery vs Pickup**) dengan legenda persentase `tabular-nums`.
   - `DashboardTablesSection.vue`: **Tabel Menu Terlaris (Top 5)** & **Tabel Aktivitas Pesanan Terbaru** (clickable ke `/admin/orders/:id`, empty state jujur saat `0` baris).
3. **Orchestrator:** Rombak `frontend/src/views/AdminView.vue` menjadi orchestrator ringkas (Filter `Hari Ini / 7 Hari / 30 Hari`, 4 kartu KPI dengan badge pertumbuhan, lalu susun komponen di atas).

## Kriteria selesai
- `npm run verify:fe` lulus (`vue-tsc`, `vitest`, `vite build`), 0 `transition-all`, `tabular-nums`, `:focus-visible`, dan tampil rapi pada lebar mobile 360–430px baik saat DB kosong (`0` baris) maupun berisi data.

## Disetujui user
menunggu
