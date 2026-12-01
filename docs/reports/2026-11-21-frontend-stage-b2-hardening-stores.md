# Laporan Pengerjaan — Tahap B2: Hardening Pinia Stores & Persiapan `credentials: 'include'`

- **Peran:** `role-frontend`
- **Tanggal:** 2026-11-21
- **Referensi Handoff:** [082-asisten-to-frontend-stage-b2-hardening-pinia-stores.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/082-asisten-to-frontend-stage-b2-hardening-pinia-stores.md)
- **Status:** Selesai & Terverifikasi (`vue-tsc -b && vite build` exit code 0)

---

## 1. Ringkasan Perubahan per Berkas

| Berkas | Perubahan Baris | Ringkasan Hardening |
|---|---:|---|
| [location.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/location.ts) | `+76 / -21` | Membungkus seluruh akses `localStorage` dengan `safeStorageGet`/`safeStorageSet`/`safeStorageRemove` (`try/catch` + `typeof window !== 'undefined'`). Menambahkan `parseFiniteCoord()` dengan validasi `Number.isFinite` serta rentang `[-90, 90]` & `[-180, 180]`, memastikan kedua koordinat valid sebelum `hasLocation = true`, dan menambahkan guard finite di `setLocation()` serta `detectCurrentLocation()`. |
| [cart.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/cart.ts) | `+98 / -26` | Menambahkan `sanitizeQuantity()`, `toNonNegativeInt()`, `toSafeBigInt()`, dan `sanitizeCartItem()` agar operasi `BigInt(...)` pada `subtotal` tidak pernah melempar `RangeError`/`SyntaxError`. Menambahkan `getSortedAddonIds()` (menyalin & mengurutkan `optionId` tanpa mutasi) agar item identik dengan urutan pilihan addon berbeda tetap tergabung sebagai 1 baris item di `addItem()`. *Catatan:* `cart.ts` murni in-memory Pinia state (tidak mengakses `localStorage`), sehingga tidak ada celah `localStorage` pada store ini. |
| [notifications.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/notifications.ts) | `+53 / -61` | Menghapus seluruh array mock palsu `DEFAULT_NOTIFICATIONS` (`#SNG-88219`, `#SNG-88142`, `NGOPIHEMAT`, teks `"sedang diseduh"` / `"Barista sedang menyiapkan"`). Mengubah state awal menjadi `[]` yang dimuat via `loadStoredNotifications()` dengan guard `Array.isArray(parsed)` + `isValidNotificationItem()`, serta menyediakan `addNotification()` dan `clearNotifications()` siap pakai untuk event nyata. |
| [guestProfile.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/guestProfile.ts) | `+47 / -12` | Menambahkan `sanitizeProfile()`, `toSafeString()`, dan `toSafeNullableCoord()` untuk memastikan setiap field string (`name`, `phone`, `email`, `address`, `addressNote`) divalidasi `typeof val === 'string'` sebelum `.trim()`, koordinat finite/null valid, serta whitelist nilai `defaultSugarLevel` dan `defaultIceLevel`. |
| [auth.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/auth.ts) | `+55 / -13` | Membungkus seluruh `localStorage.getItem`/`setItem`/`removeItem` dalam `try/catch` aman (`safeStorageGet`/`Set`/`Remove`), menambahkan `parseStoredAdminUser()` dengan validasi struktur objek (`id` & `role` bertipe `string`), serta menjaga kompatibilitas login/logout mode frontend-only sambil siap bermigrasi ke sesi `HttpOnly Cookie` (`GET /auth/me`) di Tahap E. |
| [client.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/api/client.ts) | `+1 / -0` | Menambahkan `credentials: 'include'` sebagai default pada `fetch(url, { credentials: 'include', ...options, headers })` di `request()` agar cookie autentikasi otomatis dikirim saat Backend aktif namun tetap dapat di-override via `options`. |

---

## 2. Bukti Verifikasi

1. **Verifikasi Build & TypeScript (`cd frontend && npm run build`):**
   - Perintah: `vue-tsc -b && vite build`
   - Hasil: **exit code 0** (`✓ 2336 modules transformed.`, `✓ built in 19.54s`).
   - Output chunk relevan:
     - `dist/assets/client-CMTrnJDU.js` (`1.48 kB | gzip: 0.77 kB`)
     - `dist/assets/notifications-DC0vrcDs.js` (`1.52 kB | gzip: 0.68 kB`)
     - `dist/assets/guestProfile-DnUUjjl-.js` (`2.20 kB | gzip: 0.95 kB`)
     - `dist/assets/index-BeKjltN1.js` (`227.18 kB | gzip: 79.12 kB`)
2. **Verifikasi Penghapusan Mock Notifikasi:**
   - Perintah: `grep -rn "DEFAULT_NOTIFICATIONS\|SNG-88219\|SNG-88142\|sedang diseduh" frontend/src/stores/`
   - Hasil: `CLEAN` (0 kecocokan).
3. **Disiplin Jejak Perubahan (`CHANGELOG.md`):**
   - Diperbarui di bagian `[Unreleased]` pada sub-bagian `### Dihapus & Alasan` (alasan penghapusan `DEFAULT_NOTIFICATIONS`), `### Diubah` (`credentials: 'include'`), dan `### Diperbaiki` (hardening 5 Pinia stores).

---

## 3. Catatan & Langkah Berikutnya
- Seluruh 5 store inti dan `api/client.ts` telah aman terhadap data `localStorage` korup, `QuotaExceededError`, `NaN`, dan `BigInt` crash tanpa mengubah kontrak publik consumer yang sudah ada.
- `notifications.ts` kini mulai dari state kosong (`[]`) untuk pengguna baru (`unreadCount === 0`) dan siap dihubungkan ke event transaksi lokal/backend melalui `addNotification()`.
