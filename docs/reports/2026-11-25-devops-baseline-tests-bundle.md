# Laporan `role-devops` — Baseline Build/Test, Optimasi Bundle Vite & Frontend Characterization Tests

- **Tanggal:** 2026-11-25
- **Peran:** `role-devops`
- **Batas Wewenang Dipatuhi:** **0 file diubah di `src/` maupun `frontend/src/`** (hanya config, skrip `package.json`, dan `frontend/tests/`).

---

## 1. Pengukuran Baseline (Sebelum Perubahan)

| Pemeriksaan | Perintah | Status | Detail |
|---|---|---|---|
| Backend Lint | `npm run lint` (`tsc --noEmit`) | **PASS (`exit 0`)** | 0 error TypeScript |
| Backend Tests | `npm test` (`nest build && node --test`) | **PARTIAL (`exit 1`)** | **128 / 136 PASS**, **8 FAIL** (spec integrasi lama di `orders.spec.ts`, `preorder.spec.ts`, `pricing.spec.ts`) |
| Frontend Build | `cd frontend && npm run build` | **PASS (`exit 0`)** | `17.84s`, `2.509` modul, `85` chunks; entry `index-*.js` = **`240.53 kB` (gzip `83.48 kB`)** |
| Frontend Tests | *(belum ada)* | — | 0 test runner & 0 test file |

---

## 2. Perubahan Config, Skrip & Tes (`devDependencies` Disetujui User)

- **Paket terpasang di `frontend/package.json` (`devDependencies`, diverifikasi via live npm registry 2026-11-25):**
  - `vitest@^3.2.7` *(kompatibel penuh dengan `vite@^6.1.0`)*
  - `happy-dom@^21.0.4`
- **Konfigurasi:**
  - [frontend/vite.config.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/vite.config.ts): menambahkan `build.rollupOptions.output.manualChunks` untuk memisahkan `vendor-vue` (`vue`, `@vue`, `vue-router`, `pinia`), `vendor-ui` (`vaul-vue`, `reka-ui`, `lucide-vue-next`, `vue-draggable-plus`), `vendor-leaflet` (`leaflet`), dan `vendor-qr` (`qrcode`).
  - [frontend/vitest.config.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/vitest.config.ts): konfigurasi Vitest (`environment: 'happy-dom'`, `include: ['tests/**/*.spec.ts']`).
  - [frontend/package.json](file:///home/kangjessy/Documents/projects/sangray-app/frontend/package.json): menambah skrip `lint` (`vue-tsc --noEmit`), `test` (`vitest run`), `test:watch` (`vitest`).
  - [package.json](file:///home/kangjessy/Documents/projects/sangray-app/package.json): menambah skrip terpadu `verify:fe` dan `verify:all`.
- **Frontend Characterization Tests (18 tes, 3 file):**
  - [frontend/tests/cart.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/tests/cart.spec.ts) (5 tes): subtotal `BigInt`, deduplikasi item & addon order-independent, batas `MAX_ITEM_QUANTITY`/`MAX_CART_LINE_ITEMS`, segregasi keranjang reguler vs PO (ADR-009), penghapusan saat qty `<= 0`.
  - [frontend/tests/voucher-and-security.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/tests/voucher-and-security.spec.ts) (8 tes): evaluasi voucher (`SOREANG5`, `NGOPIHEMAT`, min subtotal, kode palsu, kedaluwarsa, persentase berbatas `maxDiscountAmount`) serta proteksi open-redirect & role guard `resolveAuthenticatedStaffRedirect`.
  - [frontend/tests/place-order.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/tests/place-order.spec.ts) (5 tes): aturan batas COD `<= Rp 50.000` & fallback QRIS (ADR-007), blokir saat toko tutup (`F-C17`), wajib pin peta (`F-C08`), pengiriman `POST /checkout` + `Idempotency-Key` + pengosongan keranjang + redirect `/pembayaran/:orderNumber?t=...`, serta stabilitas `Idempotency-Key` saat retry jaringan (`F-C09`).

---

## 3. Verifikasi Ulang & Perbandingan Bundle (SEBELUM vs SESUDAH)

Perintah: `npm run verify:fe` (`lint` + `test` + `build`) ➔ **`exit 0`**

- **`npm --prefix frontend run lint` (`vue-tsc --noEmit`):** PASS (`exit 0`)
- **`npm --prefix frontend run test` (`vitest run`):** **3 / 3 test files PASS, 18 / 18 tests PASS** (`3.89s`)
- **`npm --prefix frontend run build` (`vue-tsc -b && vite build`):** PASS (`exit 0`, `17.04s`)

| Chunk / Metrik | Sebelum | Sesudah | Perubahan |
|---|---:|---:|---:|
| Entry `index-*.js` | `240.53 kB` (gzip `83.48 kB`) | **`55.88 kB` (gzip `17.84 kB`)** | **-76,8% raw / -78,6% gzip** |
| `V2AddressMapSheet...js` | `164.32 kB` (gzip `48.47 kB`) | **`13.89 kB` (gzip `4.82 kB`)** | **-91,5%** *(Leaflet terpisah di `vendor-leaflet`)* |
| `AdminMenuV2View-*.js` | `77.70 kB` (gzip `24.51 kB`) | **`33.78 kB` (gzip `9.14 kB`)** | **-56,5%** |
| `InvoiceV2View-*.js` | `52.16 kB` (gzip `17.29 kB`) | **`26.42 kB` (gzip `7.25 kB`)** | **-49,3%** *(QR terpisah di `vendor-qr`)* |
| Total Chunks | `85` chunks | **`43` chunks** | **-49,4%** *(waterfall lebih ringkas)* |
| `vendor-vue-*.js` *(cacheable)* | *(menyatu di entry)* | `118.24 kB` (gzip `45.92 kB`) | Cache jangka panjang |
| `vendor-ui-*.js` *(cacheable)* | *(menyatu di entry & views)* | `141.98 kB` (gzip `40.22 kB`) | Cache jangka panjang |
| `vendor-leaflet-*.js` *(lazy)* | *(menyatu di MapSheet)* | `149.73 kB` (gzip `43.42 kB`) | Hanya dimuat saat peta dibuka |
| `vendor-qr-*.js` *(lazy)* | *(menyatu di InvoiceView)* | `25.40 kB` (gzip `9.97 kB`) | Hanya dimuat di invoice |

---

## 4. Handoff yang Dibuat
- [098-devops-to-backend-stale-integration-specs.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/098-devops-to-backend-stale-integration-specs.md): 8 integration test backend lama yang gagal (`orders.spec.ts:348,439`, `preorder.spec.ts:71`, `pricing.spec.ts:106,131,151,168,205`) untuk disinkronkan oleh `role-backend`.
- **Frontend `src/`:** 0 error lint/type dan seluruh 23 rute di `frontend/src/router/index.ts` sudah memakai *lazy import* (`() => import(...)`), sehingga tidak ada handoff blokir ke `role-frontend`.
