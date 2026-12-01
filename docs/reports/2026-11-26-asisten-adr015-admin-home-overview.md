# Laporan: role-asisten — Penguncian ADR-015 Perombakan Beranda Admin (Overview & Laporan)

- **Tanggal:** 2026-11-26   **Brief/handoff terkait:** [107-asisten-to-backend-adr015-admin-analytics-overview.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/107-asisten-to-backend-adr015-admin-analytics-overview.md)
- **Mode:** normal

## Ringkasan
Menggali kebutuhan user untuk merombak Beranda Admin (`AdminView.vue`) menjadi dashboard laporan & overview bisnis, mengunci keputusan arsitektur ke **ADR-015**, dan menerbitkan brief Fase 1 untuk `role-backend`.

## Keputusan Terkunci (ADR-015)
1. **Top App Icon Strip:** 4 ikon menu ringkas sejajar di paling atas ala GoBiz / GrabMerchant (**Pesanan**, **Menu**, **Promo**, **Broadcast**).
2. **Komponen Laporan Lengkap:** Filter `Hari Ini / 7 Hari / 30 Hari`, 4 KPI (Omzet, Total Pesanan, AOV, Rating), Grafik Tren Omzet, Diagram Donut (Metode Bayar & Delivery vs Pickup), Tabel Menu Terlaris (Top 5), & Tabel Aktivitas Pesanan Terbaru.
3. **Arsitektur Data:** Endpoint agregasi khusus `GET /api/v1/admin/analytics/overview?range=today|7d|30d` (`BIGINT` & WIB, anti-N+1, aman pada DB `0` baris).

## Rencana Fase (Phase-Gating)
- **Fase 1 (`/role-backend`):** Modul `AnalyticsModule` (`GET /api/v1/admin/analytics/overview`) + tes + kontrak `api-specs.md`.
- **Fase 2 (`/role-frontend`):** Perombakan `AdminView.vue` + komponen grafik/diagram/tabel modular di `frontend/src/components/admin/dashboard/`.
- **Fase 3 (`/role-inspektur`):** Audit E2E & Anti-AI Slop (*Audit-Only Mode*).

## Handoff yang dibuat
- [107-asisten-to-backend-adr015-admin-analytics-overview.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/107-asisten-to-backend-adr015-admin-analytics-overview.md) (`open`)
