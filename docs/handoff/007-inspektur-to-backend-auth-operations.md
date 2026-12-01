# Handoff 007: inspektur → backend (Fase 4: Modul Auth Admin & Operations)

- **Dari:** role-inspektur   **Untuk:** role-backend
- **Tanggal:** 2026-11-11
- **Status:** done
- **Prioritas:** tinggi

## Masalah / Kebutuhan
Berdasarkan audit `docs/reports/2026-11-11-inspektur-audit-catalog-dan-fondasi.md`, Fondasi Backend dan Modul Catalog telah lulus audit integrasi, namun `AdminCatalogController` (`src/modules/catalog/catalog.module.ts:237`) belum diproteksi dengan `AdminAuthGuard` karena modul `auth` belum dibangun. Selain itu, langkah fundamental berikutnya menurut `README.md` adalah modul `auth` dan `operations` (jam operasional kafe, hari libur, aturan slot pickup, dan status buka/tutup kafe).

## Bukti
- `src/modules/catalog/catalog.module.ts:237` (`@Controller('admin/catalog')`) belum memiliki `@UseGuards(...)`.
- Tabel `admin_users`, `business_hours`, `business_exceptions`, `pickup_slot_rules`, dan `app_settings` sudah aktif di PostgreSQL lokal namun belum memiliki modul backend.

## Tindakan yang Disarankan
1. **Fase 4A (Modul Auth Admin & Guard):**
   - Implementasi `POST /api/v1/admin/auth/login` dan `GET /api/v1/admin/auth/me` (menggunakan `crypto.scrypt` + HMAC/JWT token bawaan `node:crypto` atau paket terverifikasi) serta `AdminAuthGuard`.
   - Pasang `@UseGuards(AdminAuthGuard)` pada `AdminCatalogController`.
2. **Fase 4B (Modul Operations):**
   - Implementasi `GET /api/v1/operations/status` (publik: cek apakah kafe sedang buka berdasarkan `Asia/Jakarta`, `business_hours`, `business_exceptions`, dan `pickup_slot_rules`).
   - Implementasi `CRUD /api/v1/admin/operations/*` (admin, diproteksi `AdminAuthGuard`).

## Di luar cakupan
- Modul Pricing/Checkout (dijadwalkan setelah Operations siap).

## Kriteria Selesai
- Endpoint `/api/v1/admin/*` menolak akses tanpa token valid (`401 Unauthorized`).
- Pengujian otomatis (`npm test`) untuk Auth & Operations lulus 100%.

## Disetujui User
menunggu
