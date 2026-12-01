# Laporan: role-backend — Trigger Transaksi Otomatis & Hybrid Broadcast Promo/Banner (Sub-Fase 2B-2 ADR-014)

- **Tanggal:** 2026-11-25   **Brief/handoff terkait:** [104-database-to-backend-adr014-notifications-push.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/104-database-to-backend-adr014-notifications-push.md)
- **Mode:** normal (*Phase-Gated Sub-Fase 2B-2*)

## Ringkasan
Menghubungkan `NotificationsService` ke seluruh alur transaksi (`OrdersRepository`) dan alur *Hybrid Broadcast* (`PromotionsService` & `BannersService`), melengkapi kontrak API (`api-specs.md`), peta proyek (`project-map.md`), dan `CHANGELOG.md`, serta memverifikasi seluruh 152 tes backend lulus 100%.

## Yang dikerjakan & Bukti
1. **Trigger Transaksi (`src/modules/orders/`):**
   - [orders.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.module.ts#L33): impor `NotificationsModule`.
   - [orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts):
     - `createGuestOrder` (`L1120-1127`): notifikasi `admin` (*Pesanan Baru #...*) + Web Push.
     - `updateOrderStatus` (`L1443-1486`): notifikasi `guest_order` (tab Info pelanggan) + notifikasi `courier` saat `status = 'ready'` pada `fulfillmentKind === 'internal_courier'`.
     - `submitPaymentProof` (`L1576-1589`): notifikasi `admin` (*Bukti Pembayaran Masuk #...*) + Web Push.
2. **Hybrid Broadcast Promo & Banner:**
   - [promotions.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.dto.ts#L85), [promotions.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.module.ts), [promotions.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.service.ts): field opsional `sendNotification?: boolean` pada create/update promo.
   - [banners.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.dto.ts), [banners.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.module.ts), [banners.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.service.ts): field opsional `sendNotification?: boolean` pada create/update banner.
3. **Bukti Verifikasi:** `npm run lint && npm test` → **152/152 pass, 0 fail** (`49` suites, `26.17s`, exit code `0`).
4. **Sinkronisasi Kontrak:** [api-specs.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/api-specs.md#L434-L453), [project-map.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/project-map.md#L25), & [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md#L341-L345).

## Handoff yang dibuat / ditutup
- Ditutup: [104-database-to-backend-adr014-notifications-push.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/104-database-to-backend-adr014-notifications-push.md) (`done`)
- Dibuat: [105-backend-to-frontend-adr014-notifications-ui-push.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/105-backend-to-frontend-adr014-notifications-ui-push.md) (`open`)

## Rangkuman sesi
Seluruh Fase 2B ADR-014 (`role-backend`) tuntas dan hijau (`152/152` pass). Siap dilanjutkan oleh `role-frontend` di Fase 2C.
