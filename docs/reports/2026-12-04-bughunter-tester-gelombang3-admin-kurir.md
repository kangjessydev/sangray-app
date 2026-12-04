# Laporan Cek Ulang `role-bug-hunter` & `role-tester` — Gelombang 3

- **Tanggal:** 2026-12-04
- **Peran:** `role-bug-hunter` + `role-tester`
- **Mode:** Audit-Only (Read-Only, tanpa perubahan kode atau berkas tes)
- **Acuan Bisnis:** Tanpa Pre-Order, Tanpa Pengiriman Terjadwal, Full Cashless (QRIS & Transfer per ADR-017)
- **Cakupan:** 9 halaman Gelombang 3 (`/login`, `/admin`, `/admin/orders`, `/admin/orders/:id`, `/admin/menu`, `/admin/products/new`, `/admin/products/:id/edit`, `/kurir`, `/antar/:token`) + backend `auth`, `catalog`, `orders` (admin/kurir), `payments`, `analytics`
- **Anti-Duplikasi:** Seluruh 29 temuan di [2026-12-04-inspektur-uiux-gelombang3-admin-kurir.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-12-04-inspektur-uiux-gelombang3-admin-kurir.md) dilewati agar hanya temuan baru yang dicatat.

---

## Bagian 1 — Temuan BARU `role-bug-hunter` (0 P0, 4 P1, 5 P2, 1 P3)

### [P1 — Tinggi]

#### 1. Orphan Order Kurir Kafe saat Owner Memindahkan Status `ready → delivering`
- **Lokasi:** `src/modules/orders/orders.repository.ts:519-520, 1747-1757, 1926-1931`
- **Bukti & Reproduksi:** Saat `owner` mengubah status pesanan `internal_courier` dari `ready` ke `delivering`, `deliveries.courierId` tetap `null` (hanya terisi jika `actorRole === 'courier'`). Akibatnya `canCourierAccessOrder` mengembalikan `false` dan kurir ditolak `403 Forbidden` saat mencoba menyelesaikan pesanan.
- **Rekomendasi:** Tolak transisi `ready → delivering` oleh `owner` pada `internal_courier` tanpa `courierId` eksplisit, atau izinkan kurir mengklaim/menyelesaikan order `delivering` dengan `courierId === null`.

#### 2. Celah State Machine: Owner Dapat Melompati `ready → completed` pada Order `delivery`
- **Lokasi:** `src/modules/orders/orders.dto.ts:192, 270-286` & `src/modules/orders/orders.repository.ts:1918-1935`
- **Bukti & Reproduksi:** `validateOrderStatusTransition` memblokir `pickup → delivering`, tetapi tidak memblokir `delivery → completed` langsung dari `ready` untuk `owner`. Hasilnya `deliveries.status` menjadi `'delivered'` sementara `assignedAt`, `pickedUpAt`, dan `courierId` tetap `null`.
- **Rekomendasi:** Tolak transisi `ready → completed` untuk `orderType === 'delivery'` dengan `409 Conflict`.

#### 3. Kebocoran Sesi SSE Pasca-Logout/401 & Over-Broadcast Event Pesanan ke Peran Kurir
- **Lokasi:** `src/modules/orders/orders.module.ts:161-168`, `src/modules/orders/orders.events.ts:160-210`, `frontend/src/stores/auth.ts:161-174`, `frontend/src/router/index.ts:328-331`, `frontend/src/composables/useAdminOrderStream.ts:18-88`
- **Bukti & Reproduksi:**
  1. Handshake SSE hanya memeriksa JWT/sesi sekali di awal; setelah logout (`revokeSession`), koneksi SSE yang sudah terbuka tetap mengalirkan `order_update` hingga 30 menit.
  2. `authStore.logout()` dan `registerUnauthorizedHandler` tidak memanggil `stopAdminOrderStream()`.
  3. Stream global memancarkan event order `pickup`, `gosend`, maupun kurir lain ke akun `courier`.
- **Rekomendasi:** Panggil `stopAdminOrderStream()` saat `clearSession()`/`logout()`; lacak subscriber SSE per `userId` di backend untuk memutus stream saat revoke, serta filter event untuk peran `courier`.

#### 4. Kurir dengan Profil `couriers.isActive = false` Tetap Bisa Mengakses PII Pelanggan Order `ready`
- **Lokasi:** `src/modules/orders/orders.repository.ts:485-496, 516-518, 1656-1685`
- **Bukti & Reproduksi:** `resolveCourierIdForActor` mengembalikan `null` jika `couriers.isActive = false`, namun `canCourierAccessOrder` mengembalikan `true` pada kondisi `!delivery?.courierId` — membocorkan nama, nomor HP, alamat, dan koordinat GPS pelanggan order `ready`.
- **Rekomendasi:** Tambah guard `if (!actorCourierId) return false;` di awal `canCourierAccessOrder`.

---

### [P2 — Sedang]

5. **Race Condition `handleKeyboardReorder` di `AdminMenuView.vue:140, 162-184`:** `isSavingReorder` baru diset `true` setelah `await nextTick()`, sehingga menekan panah cepat memicu request reorder paralel dengan snapshot `prev` berbeda.
6. **Race Condition `hydrateSession()` vs `login()`/`logout()` di `stores/auth.ts:99-174`:** Respons terlambat `/admin/auth/me` tanpa `sessionEpoch` guard bisa menimpa sesi yang baru login.
7. **Schema/DTO Drift `note` & `cancellationReason` Melebihi `max(255)` (`orders.dto.ts:310-311, 326-331`, `useAdminOrders.ts:579-583, 637-641, 708-734`, `useAdminOrderDetail.ts:274-281`):** Gabungan prefix + `gosendDriverNote` (hingga 500 char) maupun `cancellationReason` tidak dipotong ke 255 karakter sebelum `PATCH /status`.
8. **Analytics Dashboard (`analytics.service.ts:158-161, 184-219, 243, 252-255`):** Menghitung order `awaiting_payment` yang sudah melewati `paymentExpiresAt`, menghitung omzet tanpa filter `paymentStatus = 'paid'`, dan menghitung promo kedaluwarsa (`endsAt` lewat).
9. **`GET /admin/orders` Tanpa `LIMIT` / Paginasi (`orders.repository.ts:1584-1660`):** Memuat seluruh tabel `orders` dan relasinya ke memori Node.js pada setiap refresh / event SSE.

---

### [P3 — Minor]

10. **Counter `failedLoginAttempts` Tidak Di-reset Setelah Lockout 15 Menit Berakhir (`auth.module.ts:271-297`):** Kegagalan login pertama setelah masa lockout 15 menit langsung mengunci akun 15 menit lagi (`5 + 1 >= 5`).

### Verifikasi Positif (Sudah Aman)
- Race confirm payment vs auto-expire (`payments.module.ts:359-479` `FOR UPDATE` + lazy expiration), race claim kurir (`orders.repository.ts:1711-1758` `FOR UPDATE`), dan integritas katalog (`catalog.repository.ts:513-820`) sudah aman.

---

## Bagian 2 — Audit Cakupan & Kualitas Tes `role-tester`

### 1. Inventarisasi & Celah Cakupan
- **Frontend (`frontend/tests/`):** 7 berkas menyentuh G3 (`authFrontendHardening.spec.ts`, `adminOrdersHardening.spec.ts`, `adminOrderHelpers.spec.ts`, `courierHardening.spec.ts`, `catalogFrontendAlignment.spec.ts`, `adminPromosHardening.spec.ts`, `preorderFrontendAlignment.spec.ts`).
- **Zero-Coverage FE:** `StaffLoginView.vue`, `AdminOrderDetailView.vue`, `DeliveryPassView.vue`, `useAdminCashierAlert.ts`, `useAdminOrderStream.ts`, `orderReviewStorage.ts`.
- **Zero-Coverage BE:** `GET /api/v1/orders/delivery-pass/:token` dan `POST /api/v1/admin/payments/:orderId/reject`.

### 2. Tes Tautologis & Tes Usang
- **Mock `onMounted: vi.fn()` + 15 Tes `readFileSync` Statis:** `adminOrdersHardening.spec.ts` dan `courierHardening.spec.ts` mematikan `onMounted`, sehingga SSE, `fetchOperationalSettingsFromApi()`, dan listener foreground tidak pernah jalan saat tes.
- **Tes Usang Mengunci Legacy COD & PO:** `catalogFrontendAlignment.spec.ts:274-335` & `preorderFrontendAlignment.spec.ts:148-157` memaksa call `/admin/preorder/batches`; `courierHardening.spec.ts`, `adminOrdersHardening.spec.ts`, & `adminOrderHelpers.spec.ts` masih mengunci logika `cash`/`cash_pickup`/`needsCodCollection`.

### 3. Ringkasan Matriks Red-First Adversarial (`T-G3-01` s/d `T-G3-11`)
11 kasus uji prioritas P0/P1 siap ditulis sebagai tes RED sebelum perbaikan:
- `T-G3-01` (P0): `GET /orders/delivery-pass/:token` HMAC, tampered signature, TTL 6 jam, auto-revoke `410`.
- `T-G3-02` (P0): `POST /admin/payments/:orderId/reject` & race 5x concurrent `confirmPayment` vs `rejectPayment`.
- `T-G3-03` (P1): `useAdminCashierAlert` anti-double beep, anti self-trigger saat konfirmasi bayar, & auto-stop saat buka kartu.
- `T-G3-04` (P1): `AdminOrderDetailView` nyata anti double-fetch & redirect `401` mempertahankan target URL.
- `T-G3-05` (P1): Komponen kartu/sheet order admin bebas teks `"Ambil Sendiri • Ambil Sendiri"`, COD, dan badge PO/Terjadwal.
- `T-G3-06` (P1): `AdminView` tidak menampilkan rating dummy `4.8 (0 ulasan)` maupun fallback `localStorage`.
- `T-G3-07` (P1): `AdminMenuView` toggle stok paralel in-place (0 full refetch) + kartu `"Daftar menu habis"`.
- `T-G3-08` (P1): `AdminProductFormView` tidak memanggil `/admin/preorder/batches` & bebas blok PO.
- `T-G3-09` (P1): `CourierView` nyata sinkronisasi 3-Layer Courier Gate dari API + KPI `grid-cols-3` bebas `Tagih COD`.
- `T-G3-10` (P1): `DeliveryPassView` bedakan `410` vs error jaringan + tombol `Coba Lagi` & anti-overflow nama panjang.
- `T-G3-11` (P1): `StaffLoginView` validasi form, `401`, RBAC redirect `owner`/`courier`, & tolak open-redirect `//evil.com`.
