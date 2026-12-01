# Laporan `role-simplifier` — Fix-16B Batch 1 (God-View Decomposition: `F-M28`)

- **Tanggal:** 2026-11-25
- **Peran:** `role-simplifier`
- **Cakupan:** Dekomposisi 3 *God-Views* terbesar (`CheckoutV2View.vue`, `AdminOrdersV2View.vue`, `AdminPromosV2View.vue`) menjadi composables kohesif dan sub-komponen domain terisolasi (*zero behavior change*).
- **Acuan Konvensi:** `docs/conventions.md:51` (target parent view `<= 600–700` baris sebagai *orchestrator*).

---

## 1. Perbandingan Jumlah Baris Parent View (Sebelum vs Sesudah)

| Parent View | Sebelum (`wc -l`) | Sesudah (`wc -l`) | Pengurangan | Persentase |
|---|---:|---:|---:|---:|
| [CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue) | 1.609 | 523 | -1.086 | -67,5% |
| [AdminOrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrdersV2View.vue) | 1.575 | 370 | -1.205 | -76,5% |
| [AdminPromosV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminPromosV2View.vue) | 1.509 | 361 | -1.148 | -76,1% |
| **Total 3 Parent Views** | **4.693** | **1.254** | **-3.439** | **-73,3%** |

Seluruh 3 parent view kini berada jauh di bawah batas `600–700` baris (semuanya `<= 523` baris).

---

## 2. Daftar File Baru (Composables & Sub-Komponen)

### A. Domain Checkout (`CheckoutV2View.vue`)
| File Baru | Baris (`wc -l`) | Tanggung Jawab |
|---|---:|---|
| [useCheckoutDeliveryAndSlots.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCheckoutDeliveryAndSlots.ts) | 508 | Pengaturan operasional, jam buka WIB, status kurir/GoSend/pickup, fetch slot server (`/operations/delivery-slots`), quote ongkir server (`/pricing/delivery-quote`), validasi jarak & pin peta, serta auto-fallback metode pemenuhan. |
| [useCheckoutPromosAndExitIntent.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCheckoutPromosAndExitIntent.ts) | 472 | Fetch & evaluasi promo server (`/promotions/evaluate`), sinkronisasi voucher terpilih, badge promo metode bayar/antar, serta logika Exit-Intent modal, countdown timer, & guard navigasi `onBeforeRouteLeave`. |
| [useCheckoutSubmit.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCheckoutSubmit.ts) | 501 | Validasi COD (`<= Rp 50.000`) & pecahan tunai, kalkulasi `grandTotal`, persistent `checkoutAttemptKey` (`Idempotency-Key`), fingerprint keranjang, submit `POST /checkout`, perbandingan total server vs estimasi, dan update indeks bookmark guest. |

### B. Domain Admin Orders (`AdminOrdersV2View.vue`)
| File Baru | Baris (`wc -l`) | Tanggung Jawab |
|---|---:|---|
| [useAdminOrders.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useAdminOrders.ts) | 824 | Sinkronisasi status toko, fetch & polling pesanan (`/admin/orders`) dengan `AbortController`, deteksi pesanan baru (beep, toast, browser notification, highlight), filter/tab/metrik 4 kolom, serta seluruh mutasi status & konfirmasi pembayaran/GoSend/pickup. |
| [AdminOrderActiveCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderActiveCard.vue) | 451 | Kartu pesanan aktif (`role="button"`, keyboard A11y, checklist item + expand, catatan, strip pembayaran kanonis `getPaymentStatusLabel`, tombol print & aksi utama, serta animasi `.new-order-glow` dengan `prefers-reduced-motion`). |
| [AdminOrderHistoryCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/orders/AdminOrderHistoryCard.vue) | 103 | Kartu riwayat pesanan selesai/dibatalkan dengan border status, keyboard A11y, tombol cetak struk, alasan pembatalan, dan catatan selesai. |

### C. Domain Admin Promos (`AdminPromosV2View.vue`)
| File Baru | Baris (`wc -l`) | Tanggung Jawab |
|---|---:|---|
| [useAdminPromos.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useAdminPromos.ts) | 272 | Fetch & CRUD promo (`/admin/promotions`), statistik banner (`/admin/banners`), filter & pencarian, serta helper format nominal/target/tanggal berlaku. |
| [AdminPromoCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/promos/AdminPromoCard.vue) | 173 | Kartu aturan promo (badge kode/jenis/stackable, switch aktif/nonaktif, ringkasan potongan & min. belanja, status kedaluwarsa, tombol Edit & Hapus). |
| [AdminPromoFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/promos/AdminPromoFormSheet.vue) | 840 | Bottom sheet tambah/edit promo berbasis `<V2BottomSheet>` lengkap dengan input formatter, field kondisional, validasi duplikat kode, dan Simulasi Anti-Nombok live. |
| [AdminPromoDeleteSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/promos/AdminPromoDeleteSheet.vue) | 55 | Bottom sheet konfirmasi hapus promo berbasis `<V2BottomSheet>`. |

---

## 3. Verifikasi Build, Bundle Size, & Audit Regresi

### A. Build Produksi (`vue-tsc -b && vite build`)
- **Perintah:** `cd /home/kangjessy/Documents/projects/sangray-app/frontend && npm run build`
- **Status:** `exit 0` (0 error TypeScript, selesai dalam `15.16s`).
- **Perbandingan Chunk Terkait:**

| Chunk | Sebelum | Sesudah |
|---|---:|---:|
| `index-*.js` (main entry) | `240.53 kB` (gzip `83.48 kB`) | `240.53 kB` (gzip `83.48 kB`) |
| `CheckoutV2View-*.js` | `72.36 kB` (gzip `19.57 kB`) | `77.45 kB` (gzip `21.38 kB`) |
| `AdminOrdersV2View-*.js` | `36.17 kB` (gzip `10.29 kB`) | `39.17 kB` (gzip `11.37 kB`) |
| `AdminPromosV2View-*.js` | `75.54 kB` (gzip `17.98 kB`) | `77.86 kB` (gzip `18.52 kB`) |

*(Kenaikan kecil ~2–5 kB pada chunk per-route berasal dari wrapper props/emits Vue & batas modul fungsi composable — `index-*.js` tetap 0 byte berubah.)*

### B. Audit Regresi Hardening (`Fix-9`..`Fix-16A`)
- `grep -rn "transition-all" frontend/src/ | wc -l` → **`0`** (Lulus)
- `grep -rn "6281234567890" frontend/src/ | wc -l` → **`0`** (Lulus)
- Atribut A11y (`role="button"`, `tabindex="0"`, `@keydown.enter.self.prevent`, `@keydown.space.self.prevent`, `focus-visible:ring-2`) tetap dipertahankan 100% pada `AdminOrderActiveCard.vue` & `AdminOrderHistoryCard.vue`.
- Tidak ada prefix navigasi `/v2/` maupun perubahan perilaku fitur/API.
