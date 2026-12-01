# Laporan: role-frontend — Perombakan Beranda Admin Overview & Laporan (Fase 2 ADR-015)

- **Tanggal:** 2026-11-26   **Brief/handoff terkait:** [108-backend-to-frontend-adr015-admin-dashboard-ui.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/108-backend-to-frontend-adr015-admin-dashboard-ui.md)
- **Mode:** normal (*Phase-Gated 2A + 2B*)

## Ringkasan
Merombak Beranda Admin (`AdminView.vue`) menjadi **Dashboard Laporan & Overview Bisnis** sesuai **ADR-015**: 4 ikon menu ringkas di paling atas ala GoBiz/GrabMerchant, filter periode `Hari Ini / 7 Hari / 30 Hari`, kartu KPI + pertumbuhan %, grafik tren omzet interaktif SVG, 2 diagram donut SVG (Metode Bayar & Delivery/Pickup), serta tabel Menu Terlaris (Top 5) & Aktivitas Pesanan Terbaru.

## Yang dikerjakan & Bukti
- [analyticsApi.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/analyticsApi.ts): typed client `fetchAdminAnalyticsOverview(range)`.
- [DashboardTopMenuStrip.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/dashboard/DashboardTopMenuStrip.vue): 4 ikon sejajar (**Pesanan**, **Menu**, **Promo**, **Broadcast**).
- [DashboardRevenueChart.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/dashboard/DashboardRevenueChart.vue): grafik tren omzet interaktif (tap/klik untuk detail, empty state jujur).
- [DashboardCompositionDonuts.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/dashboard/DashboardCompositionDonuts.vue): 2 diagram donut SVG dengan legenda `tabular-nums`.
- [DashboardTablesSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/dashboard/DashboardTablesSection.vue): tabel Top 5 Menu Terlaris & Aktivitas Pesanan Terbaru.
- [AdminView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminView.vue): orchestrator ringkas (`276` baris, terhubung ke `AccountBroadcastNotificationsSheet`).
- **Verifikasi:** `npm run verify:fe` (`vue-tsc`, `vitest` 18/18, `vite build`).

## Handoff yang dibuat / ditutup
- Ditutup: [108-backend-to-frontend-adr015-admin-dashboard-ui.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/108-backend-to-frontend-adr015-admin-dashboard-ui.md) (`done`)
- Dibuat: [109-frontend-to-inspektur-adr015-dashboard-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/109-frontend-to-inspektur-adr015-dashboard-audit.md) (`open`)
