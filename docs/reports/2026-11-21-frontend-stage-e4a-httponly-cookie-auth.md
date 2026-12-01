# Laporan Pekerjaan — `role-frontend`: Tahap E4A (Migrasi Auth Frontend V2 ke `HttpOnly Cookie`)

- **Tanggal:** 2026-11-21
- **Peran:** `role-frontend`
- **Referensi Handoff:** [093a-asisten-to-frontend-stage-e4a-httponly-cookie-auth.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/093a-asisten-to-frontend-stage-e4a-httponly-cookie-auth.md)
- **Status:** Selesai & Terverifikasi (`vue-tsc -b && vite build` exit code 0)

---

## Ringkasan Perubahan

Tahap E4A memigrasikan seluruh mekanisme autentikasi staf Frontend V2 dari penyimpanan token lokal (`localStorage`) ke autentikasi **`HttpOnly; SameSite=Lax` Cookie** (`sangray_staff_session`) yang telah disiapkan backend pada Tahap E3A.

### Berkas yang Diubah / Ditambahkan
1. [auth.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/auth.ts)
   - Menghapus total penulisan token/profil ke `localStorage` (`0` panggilan `setItem`), serta membersihkan residu key lama (`sangray_admin_token`, `sangray_admin_profile`, `sangray_admin_user`) saat inisialisasi store dan logout.
   - Menambahkan state `adminUser`, `isHydrated`, `loading`, dan `isAuthenticated = computed(() => Boolean(adminUser.value))`, serta mempertahankan alias kompatibilitas `user` & `token` (kosong read-only) sementara hingga migrasi view order/kurir pada tahap berikutnya.
   - Menambahkan metode API nyata berbasis `request()` (`credentials: 'include'`):
     - `hydrateSession(force = false)` → `GET /admin/auth/me` (dengan caching `isHydrated` dan deduplikasi request paralel `inFlightHydration`).
     - `login(email, password)` → `POST /admin/auth/login` dan normalisasi `uiRole` (`'COURIER'` untuk `role === 'courier'`, selain itu `'ADMIN'`).
     - `logout()` → `POST /admin/auth/logout` dalam `try/finally`, membersihkan state Pinia dan residu `localStorage`.
   - Mengisolasi mode demo dev (`loginDevDemo`) di memori Pinia khusus saat `import.meta.env.DEV === true`.
2. [index.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/router/index.ts#L201-L234)
   - Mengubah `router.beforeEach` menjadi `async` dan memanggil `await authStore.hydrateSession()` pada rute `meta.requiresStaff` sehingga refresh browser di `/admin` atau `/kurir` tetap mempertahankan sesi cookie `HttpOnly`.
   - Mengevaluasi `allowedRoles` menggunakan `authStore.adminUser?.uiRole` (dengan fallback mapping `courier` → `COURIER`, selain itu `ADMIN`), serta mengalihkan `COURIER` yang mencoba membuka rute khusus `ADMIN` ke `/kurir`.
3. [StaffLoginV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/StaffLoginV2View.vue)
   - Mengganti login lokal dengan `await authStore.login(normalizedEmail, password.value)`.
   - Menampilkan pesan error spesifik untuk `401` (kredensial salah), `429` (rate limit), error API lainnya, dan error jaringan (server tidak terjangkau).
   - Menghapus total deteksi peran berbasis `email.includes('kurir')`; seluruh pengalihan pasca-login mengikuti `user.uiRole` dari server.
   - Membungkus blok "Akses Demo Cepat" dengan `v-if="isDevMode"` (`import.meta.env.DEV`) dan guard di handler sehingga tidak muncul maupun aktif di production build.
   - Menambahkan `resolveSafeRedirect(uiRole)` yang menolak URL eksternal / *open redirect* (`//...`, `/\...`, karakter kontrol/backslash, dan loop `/login`).
4. [AdminAccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountV2View.vue#L60-L66) & [AdminAccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountV2View.vue#L358-L370)
   - Memperbarui `handleLogout()` agar memanggil `await authStore.logout()` dengan proteksi double-submit `isLoggingOut` sebelum `await router.replace('/login')`.
   - Menyelaraskan `loggedInRole` agar membaca `authStore.adminUser?.uiRole === 'COURIER'` (serta fallback case-insensitive `role`).
5. [vite-env.d.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/vite-env.d.ts)
   - Menambahkan `/// <reference types="vite/client" />` agar properti `import.meta.env.DEV` dikenali oleh `vue-tsc -b`.
6. [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md)
   - Mencatat penghapusan penyimpanan token `localStorage` & login demo produksi di `### Dihapus & Alasan` serta pembaruan Tahap E4A di `### Diubah`.

---

## Bukti Verifikasi

1. **Build & Type-Check (`cd frontend && npm run build`):**
   - Perintah: `vue-tsc -b && vite build`
   - Hasil: **Exit code 0** (`✓ 2406 modules transformed`, `✓ built in 18.20s`, main chunk `index-ivD0yu9Z.js` = `234.26 kB` / gzip `81.48 kB`, `StaffLoginV2View-Cis9zB-_.js` = `7.25 kB` / gzip `2.85 kB`).
2. **Audit Residu Token `localStorage`:**
   - `grep -rn "sangray_admin_token" frontend/src/` → hanya muncul 1 kali pada [auth.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/auth.ts#L31) di dalam `LEGACY_STORAGE_KEYS` untuk pembersihan `localStorage.removeItem`.
   - `grep -rn "setItem" frontend/src/stores/auth.ts` → **0 hasil**.
3. **Audit Penghapusan `email.includes('kurir')` & Guard Production Demo:**
   - `grep -rn "email.includes('kurir')" frontend/src/` → **0 hasil**.
   - Inspeksi bundle produksi `dist/assets/StaffLoginV2View-Cis9zB-_.js` → blok demo terkompilasi dengan kondisi `o(!1)` (tidak pernah dirender di produksi) dan handler demo menjadi fungsi kosong (`function A(){}function E(){}`).

---

## Checklist SOP Proyek

- [x] Membaca `SKILL.md`, `docs/conventions.md`, dan handoff `093a` sebelum mengubah kode.
- [x] Bebas penyimpanan token di `localStorage` (0 `setItem`, key lama dibersihkan via `removeItem`).
- [x] Autentikasi nyata ke `/admin/auth/login`, `/admin/auth/me`, `/admin/auth/logout` dengan `credentials: 'include'`.
- [x] Validasi `redirect` anti open-redirect di `StaffLoginV2View.vue`.
- [x] Tombol demo terisolasi khusus `import.meta.env.DEV` dan sesi demo hanya di memori Pinia.
- [x] Aksesibilitas form login (`<label for>`, `role="alert"`, `:focus-visible`, `<button type="button">` untuk toggle password) tetap terjaga.
- [x] `npm run build` (`vue-tsc -b && vite build`) hijau tanpa error.
- [x] `CHANGELOG.md` diperbarui sesuai Disiplin Jejak Perubahan.

## Catatan untuk Tahap Berikutnya
- Pada Tahap E4B/E4C, view `AdminOrderDetailV2View.vue` dan `CourierV2View.vue` yang masih mengirim header `Authorization: Bearer ${authStore.token}` perlu dibersihkan agar murni mengandalkan cookie `HttpOnly` (`credentials: 'include'`), lalu alias `token` sementara di `stores/auth.ts` dapat dihapus total.
