# Laporan Pengerjaan — Fix-9: Frontend Auth Store, API Client Timeout/401 & Login Flow

- **Tanggal:** 2026-11-24
- **Peran:** `role-frontend`
- **Fase Roadmap:** `Fix-9` (Gelombang 5 — P0, Wajib Rilis)
- **Temuan Ditutup:** `F-H05`, `F-H06` *(core)*, `F-H25` *(profil staf — Keputusan #2 Opsi A)*, `F-H26`, `F-M02`, `F-L02`
- **Status Build & Verifikasi:** **LULUS (`vue-tsc -b && vite build` exit 0)**

---

## 1. Ringkasan Perubahan (5 File Target)

1. **[client.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/api/client.ts)** (`+206/-24` baris):
   - **Parsing Respons Aman (`F-H26`):** `parseResponseBodySafely()` (`client.ts:59-89`) menangani `204`/`205 No Content`, body kosong, serta halaman error HTML/non-JSON dari reverse proxy tanpa melempar `SyntaxError`.
   - **Timeout & Abort Forwarding (`F-H26`):** `request()` (`client.ts:137-225`) menerapkan timeout default `15_000 ms` (`DEFAULT_REQUEST_TIMEOUT_MS`, dapat di-override lewat `options.timeoutMs`) menggunakan `AbortController`, meneruskan `options.signal` eksternal jika ada, serta membersihkan `clearTimeout` dan event listener `abort` di blok `finally`.
   - **Pemetaan Pesan Error Ramah Indonesia (`F-H26`):**
     - Timeout internal (`408`) ➔ `"Koneksi ke server habis waktu. Silakan coba lagi."`
     - Network/offline (`TypeError`) ➔ `"Tidak dapat terhubung ke server. Periksa koneksi internet Anda."`
     - HTTP `413` ➔ `"Ukuran file atau data terlalu besar. Kompres gambar atau kurangi ukuran unggahan."`
     - HTTP `429` ➔ `"Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi."`
     - HTTP `5xx` (tanpa pesan spesifik backend) ➔ `"Terjadi gangguan pada server. Silakan coba beberapa saat lagi."`
   - **Global `401` Handler (`F-H06`):** `registerUnauthorizedHandler()` (`client.ts:24-26`) dan `shouldTriggerUnauthorizedHandler()` (`client.ts:32-49`) memicu callback hanya pada endpoint `/admin/*` (mengecualikan `/admin/auth/login`, `/admin/auth/me`, `/admin/auth/logout`, serta mendukung `options.skipAuthRedirect`).

2. **[auth.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/auth.ts)** (`+30/-42` baris):
   - **Hapus Mock Sesi Tanpa Cookie (`F-H05`):** Menghapus total `loginDevDemo()` dan `isDevDemoSession`.
   - **Cleanup Profil Lokal Lintas-Akun (`F-H25`):** Menambahkan `'sangray_v2_staff_profile'` ke `LEGACY_STORAGE_KEYS` (`auth.ts:32-37`) agar dibersihkan saat inisialisasi store, `login()`, `clearSession()`, dan `logout()`.
   - **Reset Sesi & Error Status Akurat (`F-H06`):** Menambahkan `clearSession(markHydrated = true)` (`auth.ts:91-97`), alias `checkAuth: hydrateSession`, serta memperbarui `hydrateSession()` (`auth.ts:99-135`) agar memeriksa `err instanceof ApiError ? err.statusCode : 0` dan memastikan tidak ada state sesi stale yang tertinggal saat `401`/`403` maupun gangguan jaringan.

3. **[index.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/router/index.ts)** (`+91/-0` baris):
   - **Handler Global `401` (`F-H06`):** Mendaftarkan `registerUnauthorizedHandler` (`index.ts:247-271`) yang memanggil `authStore.clearSession(true)` dan mengarahkan ke `{ name: 'staff-login-v2', query: { redirect: currentFullPath } }` dengan guard `isRedirectingUnauthorized` & pengecekan rute aktif agar tidak terjadi redirect loop.
   - **Auto-Redirect Staf Terautentikasi di `/login` (`F-M02`):** `router.beforeEach` (`index.ts:273-289`) memanggil `authStore.hydrateSession()` (jika belum hydrated) saat membuka `staff-login-v2`, lalu otomatis mengarahkan ke rute internal aman melalui `resolveAuthenticatedStaffRedirect()` (`index.ts:14-54`) (`/kurir` untuk `COURIER`, `/admin` untuk role lain, atau target `redirect` valid sesuai peran).

4. **[StaffLoginV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/StaffLoginV2View.vue)** (`+23/-98` baris):
   - **Hapus `loginDevDemo` (`F-H05`):** Menghapus `loginDevDemoOnly`, `handleDemoAdmin`, `handleDemoCourier`, serta import ikon `Bike` yang tidak terpakai.
   - **Login Cepat Development Asli:** Mengganti blok `v-if="isDevMode"` menjadi `handleDevOwnerLogin()` (`StaffLoginV2View.vue:76-81`) yang mengisi kredensial bootstrap dev (`owner@sangray.id`) lalu mengeksekusi `handleSubmit()` (`POST /api/v1/admin/auth/login`) sehingga cookie sesi `HttpOnly` asli diterbitkan oleh backend.

5. **[AdminAccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountV2View.vue)** (`+58/-83` baris):
   - **Profil Staf Read-Only dari Server (`F-H25`, Keputusan #2 Opsi A):** Menghapus `STAFF_PROFILE_STORAGE_KEY`, `loadStaffLocalProfile`, `handleSaveProfile`, `isProfileSheetOpen`, tombol `Ubah`, dan `<AccountStaffProfileSheet />`. `staffProfile` kini berupa `computed` langsung dari `authStore.user` (`AdminAccountV2View.vue:77-85`) menampilkan nama lengkap, email, badge peran, badge status (`Aktif`/`Nonaktif`), serta catatan halus bahwa data dikelola oleh pemilik outlet melalui sistem (`AdminAccountV2View.vue:578-615`).
   - **Hentikan `403` Noise untuk Kurir (`F-L02`):** Menambahkan guard `if (loggedInRole.value === 'ADMIN')` sebelum memanggil `fetchAdminPromosFromApi()` di `onMounted()` (`AdminAccountV2View.vue:500-509`).

---

## 2. Bukti Verifikasi

| Pemeriksaan | Perintah | Hasil |
| :--- | :--- | :--- |
| Type-check & Build Produksi | `cd frontend && npm run build` (`vue-tsc -b && vite build`) | **PASS** (`exit 0`, `2405 modules transformed`, built in `15.48s`) |
| Nihil `loginDevDemo` | `grep -rn "loginDevDemo" frontend/src/` | **PASS** (`0 matches`) |
| Cleanup `sangray_v2_staff_profile` | `grep -rn "sangray_v2_staff_profile" frontend/src/` | **PASS** (1 baris hanya di `LEGACY_STORAGE_KEYS` `frontend/src/stores/auth.ts:36` untuk `localStorage.removeItem`) |
| Audit `.status` vs `.statusCode` | `grep -rn "err\?\.status\b\|\.status ===" frontend/src/stores/auth.ts frontend/src/api/client.ts` | **PASS** (0 di `auth.ts`; 2 baris di `client.ts:60,217` merujuk `Response.status` Fetch API yang valid) |

---

## 3. Catatan Handoff untuk `Fix-10`

- `client.ts` kini mengekspor `RequestOptions` (`timeoutMs`, `skipAuthRedirect`) dan `registerUnauthorizedHandler()`, serta meneruskan `AbortSignal` eksternal untuk dipakai oleh polling hygiene (`AdminOrdersV2View.vue`, `CourierV2View.vue`, `TrackingV2View.vue`, `OrdersV2View.vue`) di `Fix-10`.
- `authStore` kini mengekspor `clearSession()` dan tidak lagi memiliki `loginDevDemo`. `AdminOrderDetailV2View.vue` masih perlu dibersihkan dari pengecekan `!authStore.token` & `err?.status` sesuai ruang lingkup `Fix-10` (`F-C02`).
- Komponen `frontend/src/components/v2/admin/account/AccountStaffProfileSheet.vue` tidak lagi direferensikan oleh `AdminAccountV2View.vue` (dipertahankan sementara karena batasan strict 5 file di `Fix-9`; dapat dibersihkan pada tahap cleanup `Fix-16`).
