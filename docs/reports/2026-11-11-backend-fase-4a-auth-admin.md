# Laporan: role-backend — Fase 4A: Modul Auth Admin & Guard

- **Tanggal:** 2026-11-11
- **Brief/handoff terkait:** `docs/handoff/007-inspektur-to-backend-auth-operations.md` (Fase 4A selesai, lanjut ke Fase 4B)
- **Mode:** normal

## Ringkasan
Fase 4A (Modul Auth Admin & Guard) telah berhasil diimplementasikan sesuai aturan Phase-Gating (3 berkas kode: `auth.dto.ts`, `auth.module.ts`, `app.module.ts`). Sistem menyediakan keamanan password berbasis `crypto.scrypt`, token Bearer ber-tanda tangan HMAC-SHA256, auto-seeding akun owner awal (`owner@sangray.id`), serta `AdminAuthGuard` yang siap melindungi seluruh endpoint administratif.

## Yang dikerjakan
1. **Pembuatan [`src/modules/auth/auth.dto.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.dto.ts):**
   - Skema validasi Zod untuk `loginSchema` (`email` lowercase & `password`) dan `createAdminSchema`.
2. **Pembuatan [`src/modules/auth/auth.module.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts):**
   - Kriptografi `scrypt` untuk *password hashing* & `timingSafeEqual` untuk mencegah *timing attacks*.
   - Pembuatan dan verifikasi token HMAC-SHA256 dengan masa kedaluwarsa 7 hari.
   - Lifecycle hook `onModuleInit()`: Otomatis mendeteksi jika tabel `admin_users` kosong dan membuat akun owner awal (`owner@sangray.id` / `AdminSangray2026!`).
   - `AdminAuthGuard`: Memvalidasi header `Authorization: Bearer <token>` dan memeriksa keaktifan akun admin di database.
   - `AdminAuthController`:
     - `POST /api/v1/admin/auth/login`
     - `GET /api/v1/admin/auth/me` (terproteksi `AdminAuthGuard`)
3. **Pendaftaran di [`src/app.module.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/app.module.ts):**
   - Mengimpor `AuthModule`.
4. **Verifikasi Runtime & HTTP:**
   - `npm run lint` ➔ exit code 0.
   - `npm run build` ➔ exit code 0.
   - `POST /api/v1/admin/auth/login` ➔ `HTTP/1.1 200 OK` (token Bearer dan profil owner berhasil diterbitkan).
   - `GET /api/v1/admin/auth/me` dengan Bearer token ➔ `HTTP/1.1 200 OK` (profil admin kembali).
   - `GET /api/v1/admin/auth/me` tanpa token ➔ `HTTP/1.1 401 Unauthorized` (`"message": "Token autentikasi Bearer wajib disertakan"`).
   - `npm test` ➔ 6/6 tests passing.

## Checklist SOP (peran penulis kode)
- [x] Phase-Gating dipatuhi: 3 berkas kode (`auth.dto.ts`, `auth.module.ts`, `app.module.ts`).
- [x] Standar Kriptografi: `scrypt` dengan salt acak 16-byte, token HMAC-SHA256 terproteksi timing attack.
- [x] Kontrak & Peta Proyek: `docs/contract/api-specs.md` dan `docs/project-map.md` diperbarui.

## Perubahan
- File kode baru/diubah:
  - `src/modules/auth/auth.dto.ts` (baru)
  - `src/modules/auth/auth.module.ts` (baru)
  - `src/app.module.ts` (+2 baris)
- File dokumen diubah:
  - `docs/contract/api-specs.md`
  - `docs/project-map.md`
  - `CHANGELOG.md`

## Belum terverifikasi
- Penerapan `@UseGuards(AdminAuthGuard)` pada `AdminCatalogController` dan penambahan test suite otomatis untuk auth (dijadwalkan di Fase 4B).

## Log Penyimpangan
| Langkah/pertanyaan tambahan | Alasan | Disetujui user? |
|---|---|---|
| Tidak ada penyimpangan | - | - |

## Handoff yang dibuat
- Melanjutkan tiket [007-inspektur-to-backend-auth-operations.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/007-inspektur-to-backend-auth-operations.md) ke **Fase 4B**.

## Rangkuman sesi
Fase 4A tuntas, terverifikasi HTTP, dan siap dilanjutkan ke Fase 4B.
