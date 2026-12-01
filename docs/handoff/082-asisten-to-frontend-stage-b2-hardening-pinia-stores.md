---
id: 082-asisten-to-frontend-stage-b2-hardening-pinia-stores
from: role-asisten
to: role-frontend
status: open
date: 2026-11-21
---

# Handoff 082: Tahap B2 — Hardening Pinia Stores & Persiapan `credentials: 'include'` di `api/client.ts`

## Konteks
Berdasarkan Audit Tahap A4 (`docs/reports/2026-11-21-inspektur-stage-a4-infra-v1-bundle.md`), ditemukan beberapa celah crash & data mock pada layer Pinia Stores (`frontend/src/stores/`) dan `api/client.ts`. Pada Tahap B2 ini, kita amankan seluruh store agar tahan terhadap `localStorage` korup / `QuotaExceededError` / `NaN` / `BigInt` crash, hilangkan notifikasi mock palsu, serta siapkan `credentials: 'include'` untuk transisi `HttpOnly Cookie` di tahap Backend nanti.

## Ruang Lingkup Tahap B2

### 1. `frontend/src/stores/location.ts`
- Bungkus seluruh `localStorage.getItem` / `setItem` / `removeItem` dalam `try/catch` aman.
- Validasi `Number.isFinite(lat) && Number.isFinite(lng)` saat memuat koordinat dari `localStorage` sehingga data korup tidak membuat `hasLocation = true` dengan jarak `"NaN"` dan `isInCourierRange = false`.

### 2. `frontend/src/stores/cart.ts`
- Sanitasi `quantity` menjadi integer valid (`Math.max(1, Math.floor(Number(qty) || 1))`) dan gunakan helper angka aman sebelum operasi `BigInt(...)` agar tidak pernah melempar `RangeError`/`SyntaxError`.
- Saat mencocokkan item identik di keranjang (`selectedAddons`), urutkan ID addon secara konsisten (sort salinan array) agar pilihan addon yang sama dalam urutan berbeda tetap tergabung sebagai 1 baris item.
- Bungkus akses `localStorage` dalam `try/catch` aman.

### 3. `frontend/src/stores/notifications.ts`
- Hapus `DEFAULT_NOTIFICATIONS` mock palsu (`#SNG-88219`, `#SNG-88142`, teks `sedang diseduh` / `Barista sedang menyiapkan`) yang sebelumnya memunculkan badge unread `2` ke semua user baru dan mengarah ke order fiktif!
- Ganti default awal menjadi `[]` (kosong, siap diisi event nyata dari transaksi/pesanan lokal atau backend), dan perbaiki guard parsing JSON (`Array.isArray(parsed)`) agar `localStorage` berisi `"null"` atau data korup tidak melempar `TypeError`.

### 4. `frontend/src/stores/guestProfile.ts`
- Pastikan setiap field string divalidasi `typeof val === 'string'` sebelum `.trim()` agar JSON korup di `localStorage` tidak menyebabkan runtime crash.

### 5. `frontend/src/stores/auth.ts` & `frontend/src/api/client.ts`
- Di `auth.ts`: bungkus seluruh akses `localStorage` dalam `try/catch` aman, dan pastikan perilaku login/logout mode frontend-only tetap berjalan mulus sambil siap bermigrasi ke `GET /auth/me` (`HttpOnly Cookie`) di Tahap E.
- Di `api/client.ts`: tambahkan `credentials: 'include'` pada konfigurasi default `fetch(...)` di `request()` (dengan tetap bisa di-override via `options`) agar siap untuk `HttpOnly Cookie` saat Backend aktif.

## Verifikasi Tahap B2
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-frontend-stage-b2-hardening-stores.md`.
