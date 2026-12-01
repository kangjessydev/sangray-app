---
id: 073a-asisten-to-frontend-floating-order-review-phase1
from: role-asisten
to: role-frontend
status: open
date: 2026-11-20
---

# Handoff 073a: Floating Active Order Bar & Post-Order Review (Fase 1 - Storage & Komponen Inti)

## Konteks & Keputusan User
User meminta dua fitur UX di sisi pelanggan (Customer V2, frontend-only + `localStorage` tanpa login):
1. **Floating Active Order Status Bar** (ala GoFood/GrabFood):
   - Muncul **setelah bayar** (status aktif setelah pembayaran: `placed`, `confirmed`, `preparing`, `ready`, `delivering`, atau `awaiting_verification` jika ada) ketika user keluar dari halaman Tracking.
   - **Opsi A (Stacked):** Jika di halaman Home/Menu ada `<V2FloatingCartBar>`, keduanya harus ditumpuk rapi tanpa saling menimpa (Cart Bar di bawah, Order Bar tepat di atasnya).
   - Jika pesanan baru berstatus `completed` dan belum diulas, Floating Bar berubah menjadi prompt *"Pesanan Selesai • Beri Ulasan ⭐"* dengan tombol tutup (`×`) untuk dismiss prompt di floating bar.
   - Tidak dapat di-dismiss selama pesanan masih aktif (`placed` s/d `delivering`), dan otomatis sembunyi saat input/keyboard fokus atau saat berada di `/v2/tracking/:id`.
2. **Post-Order Rating & Review**:
   - 1 ulasan per `orderId` (tersimpan di `localStorage`, tidak bisa spam kirim ulang untuk order yang sama).
   - Berisi: Rating bintang `1–5`, Quick Tags (misal: *"Rasa Enak"*, *"Sesuai Pesanan"*, *"Pengemasan Rapi"*, *"Pengiriman Cepat"*), dan komentar singkat opsional.

## Ruang Lingkup Fase 1 (Maks 3 File Baru)
Pada Fase 1 ini, buat fondasi storage dan 2 komponen UI inti (belum integrasi ke `App.vue` / `TrackingV2View.vue` / `OrdersV2View.vue` — itu di Fase 2):

1. **`frontend/src/utils/v2OrderReviewStorage.ts`**
   - Kelola data ulasan di `localStorage` key `sangray_v2_order_reviews` (record/map per `orderId`: `{ orderId, rating, tags, comment, createdAt }`).
   - Kelola status dismiss prompt floating review per `orderId` (`sangray_v2_dismissed_review_prompts`).
   - Sediakan helper untuk membaca daftar pesanan aktif (`getActivePaidOrders()`) dan pesanan selesai yang belum diulas (`getUnreviewedCompletedOrder()`) dari `sangray_v2_user_orders` (+ sinkronisasi event custom `'sangray-v2-orders-updated'` & `'storage'` agar reaktif lintas halaman).
   - Sediakan helper `saveOrderReview(payload)` dan `getOrderReview(orderId)`.

2. **`frontend/src/components/v2/V2FloatingOrderBar.vue`**
   - Komponen bar melayang dengan desain V2 (forest green `#1B3B2B` / warm cream / hairline border, `rounded-2xl`, shadow halus, `tabular-nums`, mikro-interaksi 120–200ms).
   - Layout 3 bagian:
     - Kiri: ikon status beranimasi/pulsing (atau bintang untuk state `completed` unreviewed)
     - Tengah: judul status ringkas + info order (misal `Sedang Diracik • #ORD-...` atau `Pesanan Selesai • Beri Ulasan ⭐`)
     - Kanan: chevron `>` (atau tombol `×` tambahan khusus saat mode prompt review `completed`).
   - Props/emits jelas: menerima `bottomOffsetClass` / `hasFloatingCart` untuk penumpukan Opsi A, emit `open-tracking(orderId)`, `open-review(orderId)`, `dismiss-review(orderId)`.
   - Auto-hide ketika input/textarea sedang fokus (keyboard mobile terbuka).

3. **`frontend/src/components/v2/V2OrderReviewModal.vue`**
   - Bottom-sheet / modal responsif untuk memberi rating & review sebuah `orderId`.
   - Menampilkan info singkat pesanan (nomor order, ringkasan item), **5 bintang interaktif** (dengan label rating misal *"Kurang"*, *"Lumayan"*, *"Enak"*, *"Mantap"*, *"Sempurna!"*), **Quick Tags** multi-select, dan **textarea komentar opsional**.
   - Validasi: minimal pilih 1 bintang sebelum tombol *"Kirim Ulasan"* aktif.
   - Aksesibilitas keyboard (`Escape` tutup, focus visible, aria-label).

## Kriteria Selesai Fase 1
- Ketiga file dibuat sesuai standar produksi dan konvensi V2 di `docs/conventions.md`.
- Jalankan `npm run build` di `frontend/` dan pastikan lulus tanpa error TypeScript/Vite.
- Buat laporan di `docs/reports/` sesuai protokol dan laporkan hasil ke `role-asisten`.
