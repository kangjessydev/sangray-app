---
id: 073b-asisten-to-frontend-floating-order-review-phase2
from: role-asisten
to: role-frontend
status: open
date: 2026-11-20
---

# Handoff 073b: Integrasi Floating Active Order Bar & Post-Order Review (Fase 2)

## Konteks
Fase 1 (`073a`) telah selesai:
- `frontend/src/utils/v2OrderReviewStorage.ts`
- `frontend/src/components/v2/V2FloatingOrderBar.vue`
- `frontend/src/components/v2/V2OrderReviewModal.vue`

Pada Fase 2 ini, integrasikan komponen-komponen tersebut ke shell aplikasi dan halaman Customer V2 (maks 3 file yang diubah: `App.vue`, `TrackingV2View.vue`, `OrdersV2View.vue`).

## Ruang Lingkup Fase 2

### 1. `frontend/src/App.vue` (Global Shell V2)
- Pasang `<V2FloatingOrderBar>` dan `<V2OrderReviewModal>` di dalam container shell `max-w-md`.
- **Aturan Visibilitas `V2FloatingOrderBar`:**
  - Hanya tampil di halaman Customer V2 (`route.path.startsWith('/v2')`), dan **disembunyikan** di:
    - Area staff/admin/kurir (`/v2/admin`, `/v2/courier`, `/v2/login`)
    - Halaman yang sudah fokus pada alur transaksi/tracking saat ini (`/v2/tracking`, `/v2/pembayaran`, `/v2/checkout`, `/v2/invoice`)
  - **Penumpukan Opsi A (Stacked):**
    - Cek `cartStore` (dari `useCartStore` atau store keranjang yang dipakai di `HomeV2View.vue` & `MenuV2View.vue`): bila `route.name === 'home-v2' || route.name === 'menu-v2'` dan `cartStore.totalItemsCount > 0`, kirim prop `has-floating-cart="true"` ke `V2FloatingOrderBar` sehingga duduk rapi tepat di atas `V2FloatingCartBar`.
    - Jika sedang berada di halaman tanpa `V2BottomNav` (mis. sub-halaman non-main-tab yang diizinkan seperti `/v2/promo/` atau `/v2/notifikasi`), gunakan offset bawah yang proporsional (`bottom-4` atau sesuai posisi aman di halaman tersebut — cek dulu jika ada sticky CTA di halaman terkait).
- **Interaksi:**
  - `@open-tracking="orderId => router.push('/v2/tracking/' + orderId)"`
  - `@open-review="orderId => activeReviewOrderId = orderId"` (membuka `V2OrderReviewModal`)
  - `@dismiss-review="orderId => dismissReviewPrompt(orderId)"`

### 2. `frontend/src/views/TrackingV2View.vue`
- Ketika `orderData.status === 'completed'`:
  - Periksa `getOrderReview(orderId)` dari `v2OrderReviewStorage.ts` (reaktif terhadap event `sangray-v2-orders-updated` / `submit`).
  - **Jika belum diulas:** Tampilkan kartu ajakan **"Bagaimana Pesananmu? Beri Rating & Ulasan"** dengan tombol CTA utama yang membuka `<V2OrderReviewModal>` untuk `orderId` ini.
  - **Jika sudah diulas:** Tampilkan ringkasan ulasan terkirim (`★ X/5`, quick tags yang dipilih, dan komentar jika ada) dengan badge **"Sudah Diulas"**.

### 3. `frontend/src/views/OrdersV2View.vue`
- Pada daftar riwayat pesanan berstatus `completed`:
  - **Jika belum diulas:** Tampilkan tombol aksi sekunder/primer **"Beri Ulasan ⭐"** pada kartu pesanan yang membuka `<V2OrderReviewModal>` untuk `order.id`.
  - **Jika sudah diulas:** Tampilkan badge rating terkirim (`★ X.0 • Diulas`) pada kartu pesanan tersebut agar user langsung tahu pesanan mana yang sudah diberi ulasan.
- Pastikan state daftar ulasan ikut refresh otomatis setelah submit dari modal (termasuk jika user submit lewat `V2FloatingOrderBar` saat sedang berada di tab Riwayat).

## Kriteria Selesai Fase 2
- Verifikasi tidak ada tabrakan UI (`z-index`, posisi `V2BottomNav`, `V2FloatingCartBar`, `V2FloatingOrderBar`).
- Jalankan `npm run build` di `frontend/` dan pastikan lulus tanpa error TypeScript/Vite.
- Perbarui `CHANGELOG.md` di bagian `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-20-frontend-floating-order-review-phase2.md`.
