# Project Map

_Terakhir diverifikasi: 2026-11-25 (Pembersihan Penamaan `V2` Batch 1 & Batch 2 — Codebase Tunggal tanpa Prefix/Suffix `V2`; V1 telah dihapus permanen)_

## Struktur folder
| Path | Fungsi |
|---|---|
| `src/main.ts` | Titik masuk bootstrap NestJS (`/api/v1`) |
| `src/app.module.ts` | Root module NestJS |
| `src/common/http.common.ts` | `ZodValidationPipe`, `BigIntSerializerInterceptor`, `GlobalExceptionFilter` |
| `src/database/database.module.ts` | Global `DatabaseModule` (`pg.Pool` + Drizzle ORM) & `validateEnv` (Zod) |
| `src/database/schema.ts` | Definisi tabel Drizzle ORM (`pg-core`), constraint kuota/role/expiry, composite PK banner, & index FK/filter panas |
| `src/database/migrations/0000_initial.sql` | Migrasi SQL awal (termasuk `EXCLUDE USING gist`) |
| `src/database/migrations/0008_audit_hardening.sql` | Migrasi maju idempoten (*zero data loss*) hasil Audit Hardening `Fix-1` |
| `src/database/migrations/0010_adr013_shipping_payment_methods.sql` | Migrasi maju idempoten (*zero data loss*) ADR-013: tabel `shipping_methods`, perluasan `payment_methods` berbasis *archetype*, snapshot & FK pengiriman |
| `src/database/migrations/0011_adr014_notifications_push.sql` | Migrasi maju idempoten (*zero data loss*) ADR-014: tabel `notifications` (2-tab Promo/Info + transaksi Admin/Kurir) & `push_subscriptions` (Web Push VAPID mandiri) |
| `src/database/migrations/0012_drop_legacy_check_constraints.sql` | Migrasi maju idempoten (*zero data loss*) penghapusan *legacy unnamed CHECK constraints* (`deliveries_delivery_type_check` & `orders_check`) agar kurir dinamis ADR-013 & delivery terjadwal lolos validasi DB |
| `src/database/migrations/meta/` | Metadata & `_journal.json` Drizzle Kit (terverifikasi `0000`–`0012`) |
| `src/database/seed.ts` | Seeder pengembangan lokal (dilindungi guard keras menolak `NODE_ENV=production`) |
| `src/modules/auth/` | Modul Autentikasi Admin (`auth.dto.ts`, `auth.module.ts`: `AdminAuthGuard`, scrypt hashing, HMAC token) |
| `src/modules/catalog/` | Modul Katalog (`catalog.dto.ts`, `catalog.repository.ts`, `catalog.module.ts`, `catalog.spec.ts`) |
| `src/modules/operations/` | Modul Operasional Kafe (`operations.dto.ts`, `operations.module.ts`: jam buka Asia/Jakarta, libur, slot pickup) |
| `src/modules/pricing/` | Modul Pricing, Structured Pricing Engine & Shipping Methods CRUD (`pricing.dto.ts`, `structured-pricing.helper.ts`, `shipping-methods.dto.ts`, `shipping-methods.service.ts`, `pricing.service.ts`, `pricing.module.ts`, `*.spec.ts`) |
| `src/modules/orders/` | Modul Checkout & Orders Engine (`orders.dto.ts`, `orders.repository.ts`, `orders.module.ts`, `orders.spec.ts`) |
| `src/modules/payments/` | Modul Payments & Dynamic Payment Methods CRUD (`payments.dto.ts`, `payment-methods.dto.ts`, `payment-methods.service.ts`, `payments.module.ts`, `payments.spec.ts`) |
| `src/modules/promotions/` | Modul Promosi & Voucher (`promotions.dto.ts`, `promotions.service.ts`, `promotions.controller.ts`, `promotions.module.ts`, `promotions.spec.ts`) |
| `src/modules/notifications/` | Modul Notifikasi In-App (2-tab Promo/Info + transaksi Admin/Kurir) & Web Push VAPID Mandiri (`notifications.dto.ts`, `notifications.service.ts`, `notifications.module.ts`, `notifications.spec.ts`) |
| `src/modules/analytics/` | Modul Analitik & Laporan Overview Admin (`analytics.dto.ts`, `analytics.service.ts`, `analytics.module.ts`, `analytics.spec.ts` — `GET /api/v1/admin/analytics/overview`) |
| `frontend/` | Aplikasi Web PWA Mobile-First (Vue 3, Vite, Tailwind CSS, Pinia, Vue Router) — codebase tunggal pasca penghapusan permanen V1 & pembersihan penamaan `V2` |
| `frontend/src/views/` | Halaman rute pelanggan, admin, & kurir (`HomeView`, `MenuView`, `ProductDetailView`, `CheckoutView`, `PaymentView`, `OrdersView`, `TrackingView`, `InvoiceView`, `PromoView`, `PromoDetailView`, `PreorderView`, `AccountView`, `NotificationsView`, `StaffLoginView`, `AdminView`, `AdminOrdersView`, `AdminOrderDetailView`, `AdminMenuView`, `AdminProductFormView`, `AdminPromosView`, `AdminAccountView`, `CourierView`) |
| `frontend/src/composables/` | Composables domain (`useCheckoutDeliveryAndSlots`, `useCheckoutPromosAndExitIntent`, `useCheckoutSubmit`, `useAdminOrders`, `useAdminPromos`, `useAdminBanners`, `useTrackingOrder`, `useCourierDashboard`, `useAdminOrderDetail`, `useOrdersHistory`, `useProductDetail`, `useMenuCatalog`, `useCartUndo`) |
| `frontend/src/utils/` | Utilitas klien, API katalog, API pengiriman/pembayaran dinamis, API notifikasi & Web Push VAPID, API analitik overview, & penyimpanan operasional (`catalogApi.ts`, `catalogStorage.ts`, `shippingPaymentApi.ts`, `notificationsApi.ts`, `webPush.ts`, `analyticsApi.ts`, `operationalStorage.ts`, `orderHelper.ts`, `orderReviewStorage.ts`, `promoStorage.ts`, `adminOrderHelpers.ts`, `imageWebp.ts`) |
| `frontend/src/styles/` | Preset transisi global (`transitions.css` — GPU-composited `transform`/`opacity` & `prefers-reduced-motion`) |
| `frontend/src/components/` | Komponen UI bersama (`AppHeader`, `StaffPageHeader`, `DatePickerField`, `TimePickerField`, `NumericField`, `BottomNav`, `StaffBottomNav`, `BottomSheet`, `AddressMapSheet`, `FloatingCartBar`, `FloatingOrderBar`, `FulfillmentSwitcher`, `HomeBannerCarousel`, `MenuFilterDrawer`, `OrderReviewModal`, `OutletDrawer`, `ProfileQuickDrawer`, `QuickCartDrawer`, `ShareMenuDrawer`, `ToastContainer`, `VoucherDetailSheet`) |
| `frontend/src/components/checkout/` | Sub-komponen domain Checkout (section pemenuhan/upsell/pembayaran & 5 bottom-sheet `<BottomSheet>`) |
| `frontend/src/components/tracking/` | Sub-komponen domain Tracking (`TrackingSearchForm`, `TrackingStatusCard`, `TrackingReviewCard`, `TrackingOrderSummaryCard`) |
| `frontend/src/components/courier/` | Sub-komponen domain Kurir (`CourierActiveOrderCard`, `CourierHistorySection`, `CourierWhatsAppSheet`, `CourierCompleteSheet`) |
| `frontend/src/components/orders/` | Sub-komponen domain Pesanan Pelanggan (`OrderOngoingCard`, `OrderHistoryCard`) |
| `frontend/src/components/product/` | Sub-komponen domain Detail Produk (`ProductHeroInfoSection`, `ProductCustomizationSection`) |
| `frontend/src/components/menu/` | Sub-komponen domain Katalog Menu (`MenuFilterBar`, `MenuProductSection`) |
| `frontend/src/components/payment/` | Sub-komponen domain Pembayaran (`PaymentBankTransferCard`, `PaymentQrisCard`, `PaymentExpiredCard`) |
| `frontend/src/components/admin/orders/` | Sub-komponen domain Admin Orders & Detail (kartu aktif/riwayat, 4 kartu detail, action bar, & 7 sheet/lightbox) |
| `frontend/src/components/admin/promos/` | Sub-komponen domain Admin Promo & Banner (`AdminPromoCard`, `AdminPromoFormSheet`, `AdminPromoDeleteSheet`, `AdminBannerManagerSection`, `AdminBannerCard`, `AdminBannerFormSheet`, `AdminBannerDeleteSheet`) |
| `frontend/src/components/admin/account/` | Sub-komponen BottomSheet 1-lapis Pengaturan Admin (`AccountBusinessProfileSheet`, `AccountNotificationSettingsSheet`, `AccountBroadcastNotificationsSheet`, `ShippingMethodFormSheet`, `PaymentMethodFormSheet`) — daftar penuh Pengiriman, Pembayaran, & Jadwal kini di sub-halaman `/admin/settings/*` |
| `frontend/src/components/admin/dashboard/` | Sub-komponen domain Beranda Admin Overview & Laporan (`DashboardTopMenuStrip`, `DashboardRevenueChart`, `DashboardCompositionDonuts`, `DashboardTablesSection`) |
| `frontend/src/components/admin/product-form/` | Sub-komponen domain Form Produk Admin (`ProductPresetPickerSheet`, dll.) |
| `docs/contract/database-schema.md` | Kontrak resmi skema PostgreSQL |
| `docs/contract/api-specs.md` | Kontrak resmi endpoint REST API `/api/v1` |

## Titik masuk & alur utama
- Entry point backend: `src/main.ts` → `src/app.module.ts`
- Entry point frontend: `frontend/index.html` → `frontend/src/main.ts` → `frontend/src/App.vue`
- Konfigurasi Drizzle CLI: `drizzle.config.ts` → `src/database/schema.ts`

## Peta fitur
| Fitur | UI (file) | API (endpoint, file) | DB (tabel) | Status |
|---|---|---|---|---|
| Health Check | - | `GET /api/v1/health` (`src/app.module.ts`) | `SELECT 1` | Nyata (Terverifikasi) |
| Auth & Admin | `frontend/src/views/AdminView.vue` | `POST /api/v1/admin/auth/login`, `GET /api/v1/admin/auth/me` (`src/modules/auth/auth.module.ts`) | `admin_users` | UI, API & DB Terhubung (Live Board & Login) |
| Catalog & PO | `frontend/src/views/HomeView.vue`, `AdminView.vue`, `AdminProductFormView.vue` | `/api/v1/catalog/*` & `/api/v1/admin/catalog/*` (`src/modules/catalog/catalog.module.ts`) | `categories`, `products`, `product_variants`, `product_addon_groups`, `product_addon_options` | UI, API & DB Terhubung (Pre-Order H-X, Harga Coret, Gojek Cards & Stock) |
| Operations & Scheduled Delivery | `frontend/src/views/HomeView.vue`, `CheckoutView.vue` | `GET /api/v1/operations/status`, `GET /api/v1/operations/delivery-slots` (`src/modules/operations/operations.module.ts`) | `business_hours`, `business_exceptions`, `pickup_slot_rules` | UI, API & DB Terhubung (Slot Waktu 1 Jam Model Alfagift & Tutup Darurat) |
| Pricing & Delivery | `frontend/src/views/CheckoutView.vue` (3 Opsi Pemenuhan: Pickup, Kurir Kafe, GoSend) | `/api/v1/pricing/*` & `/api/v1/admin/pricing/*` (`src/modules/pricing/pricing.module.ts`) | `shipping_methods`, `delivery_zones`, `delivery_pricing_rules`, `couriers`, `deliveries` | UI, API & DB Terhubung (Skema ADR-013 Siap untuk Fase 1B) |
| Courier Logistics | `frontend/src/views/CourierView.vue` | `GET /api/v1/admin/orders`, `PATCH /api/v1/admin/orders/:id/status` (`src/modules/orders/orders.module.ts`) | `deliveries`, `delivery_status_histories`, `orders` | UI, API & DB Terhubung (WA One-Click, Badge PO & Jam Antar) |
| Orders & Checkout | `frontend/src/views/CheckoutView.vue`, `TrackView.vue`, `AdminView.vue` | `POST /api/v1/checkout`, `GET /api/v1/orders/:orderNumber`, `/api/v1/admin/orders/*` (`src/modules/orders/orders.module.ts`) | `orders`, `order_items`, `order_item_addons`, `order_status_histories`, `idempotency_keys` | UI Checkout, Tracking & Barista Board Terhubung (PO Guard, Idempotency) |
| Payments | `frontend/src/views/CheckoutView.vue` (COD Limit 50k), `AdminView.vue` (Manual Confirm) | `GET /api/v1/payments/instructions/*`, `/api/v1/admin/payments/*` (`src/modules/payments/payments.module.ts`) | `payment_methods`, `payments`, `app_settings` | UI, API & DB Terhubung (Konfirmasi Manual Admin & Rekening BCA/QRIS) |
| Promotions & Vouchers | `frontend/src/views/HomeView.vue`, `CheckoutView.vue`, `AdminPromotionsModal.vue` | `GET /api/v1/promotions/active`, `POST /api/v1/promotions/validate`, `/api/v1/admin/promotions/*` (`src/modules/promotions/promotions.module.ts`) | `promotions` | UI, API & DB Terhubung (Diskon Menu, Bebas Ongkir, Voucher Drawer & Harga Coret) |

## Reserved Schema (Tahap Integrasi Berikutnya — ADR-012)
- `payment_webhook_events`: Disiapkan untuk idempotensi webhook integrasi payment gateway otomatis (Midtrans/Xendit) tahap berikutnya.
- `couriers`: Disiapkan untuk ekspansi manajemen multi-kurir internal (`deliveries.courier_id` FK `ON DELETE SET NULL`).

## Konvensi
Lihat detail lengkap di [conventions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/conventions.md).
