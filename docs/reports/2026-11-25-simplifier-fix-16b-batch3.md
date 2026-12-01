# Laporan `role-simplifier` — Fix-16B Batch 3 (FINAL God-View Decomposition: `F-M28`)

- **Tanggal:** 2026-11-25
- **Peran:** `role-simplifier`
- **Cakupan:** Dekomposisi 3 *God-Views* terakhir dari `F-M28` (`OrdersV2View.vue`, `ProductDetailV2View.vue`, `MenuV2View.vue`) menjadi composables kohesif dan sub-komponen domain terisolasi dengan prinsip **Zero Behavior Change**.
- **Acuan Konvensi:** `docs/conventions.md:51` (target parent view `<= 600–700` baris sebagai *orchestrator*).

---

## 1. Perbandingan Baris Parent View — Batch 3 (SEBELUM vs SESUDAH)

| Parent View | Sebelum (`wc -l`) | Sesudah (`wc -l`) | Pengurangan | Persentase | Status Target (`< 450–550`) |
|---|---:|---:|---:|---:|---|
| [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue) | 1.238 | **305** | -933 | -75,4% | Lulus |
| [ProductDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/ProductDetailV2View.vue) | 1.122 | **261** | -861 | -76,7% | Lulus |
| [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue) | 1.119 | **241** | -878 | -78,5% | Lulus |
| **Total Batch 3 (3 Parent Views)** | **3.479** | **807** | **-2.672** | **-76,8%** | **Lulus** |

---

## 2. Daftar File Baru Batch 3 (Composables & Sub-Komponen)

### A. Composables (`frontend/src/composables/`)
| File | Baris (`wc -l`) | Tanggung Jawab |
|---|---:|---|
| [useOrdersHistory.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useOrdersHistory.ts) | 637 | Load/hydrate pesanan lokal, sinkronisasi batch ke server (`AbortController`, `SYNC_BATCH_CONCURRENCY = 3`, `visibilityState`/focus guard), filter ongoing/scheduled/history, review modal & sync, kontak WA outlet (`formatOperationalWhatsappNumber`, `'noopener,noreferrer'`), reorder katalog publik, & cart bar state. |
| [useProductDetail.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useProductDetail.ts) | 537 | Fetch detail produk (`fetchPublicProductBySlug` / `fetchPublicCatalog` UUID fallback), sinkronisasi favorit lintas-tab, seleksi varian & grup addon dinamis (`tab`/`radio`/`checkbox`, `visibleVariantIds`, validasi `minSelections`/`maxSelections`), kalkulasi harga BigInt/rupiah, edit item keranjang, & segregasi keranjang PO vs reguler. |
| [useMenuCatalog.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useMenuCatalog.ts) | 627 | Fetch katalog publik & promo aktif API, sinkronisasi favorit & voucher terpilih, pembangunan chip taksonomi dinamis dari varian & addon aktual, filter pencarian/kategori/harga/dietary/drawer, toggle list/grid, quick add-to-cart, & cart bar state. |

### B. Sub-Komponen Domain (`frontend/src/components/v2/`)
| File | Baris (`wc -l`) | Domain |
|---|---:|---|
| [OrderOngoingCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/orders/OrderOngoingCard.vue) | 263 | Orders — Kartu pesanan aktif: status/slot terjadwal, info pengantaran, stepper 4-langkah, daftar item, bar layanan dapur + chat WA, panel rincian biaya expandable, & tombol aksi/invoice. |
| [OrderHistoryCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/orders/OrderHistoryCard.vue) | 165 | Orders — Kartu riwayat pesanan selesai/dibatalkan: badge status/ulasan, thumbnail & total/hemat/metode bayar, tombol Lihat Invoice & Pesan Lagi, ringkasan ulasan, & rating bintang inline 1–5. |
| [ProductHeroInfoSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/product/ProductHeroInfoSection.vue) | 144 | Product Detail — Hero image + overlay badges (Habis, Best Seller, Rating, PrepTime) serta blok metadata, harga & diskon, catatan PO, nutrition note, & deskripsi. |
| [ProductCustomizationSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/product/ProductCustomizationSection.vue) | 297 | Product Detail — Container kustomisasi dinamis: pilihan varian, grup addon (`tab`/`radio`/`checkbox`) dengan A11y `radiogroup`/`radio`, & textarea catatan untuk dapur. |
| [MenuFilterBar.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/menu/MenuFilterBar.vue) | 183 | Menu — Search input (dengan `defineExpose({ focusSearchInput })`), tombol filter lanjutan, quick filter chips (Terlaris, Favorit, `< 30rb`, taksonomi dinamis), & category pills. |
| [MenuProductSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/menu/MenuProductSection.vue) | 233 | Menu — Section kategori menu dengan toggle List/Grid (pada `sectionIndex === 0`), tampilan List Card, & tampilan Grid Card 2-kolom lengkap dengan A11y keyboard (`role="link"`, `tabindex="0"`, `@keydown.enter`, `focus-visible:ring-2`). |

---

## 3. Ringkasan Gabungan Seluruh 9 God-Views `Fix-16B` (`F-M28`: Batch 1 + 2 + 3)

| Batch | Parent View | Sebelum (`wc -l`) | Sesudah (`wc -l`) | Pengurangan | Persentase | Status (`< 600`) |
|---|---|---:|---:|---:|---:|---|
| Batch 1 | [CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue) | 1.609 | 523 | -1.086 | -67,5% | Lulus |
| Batch 1 | [AdminOrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrdersV2View.vue) | 1.575 | 370 | -1.205 | -76,5% | Lulus |
| Batch 1 | [AdminPromosV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminPromosV2View.vue) | 1.509 | 361 | -1.148 | -76,1% | Lulus |
| Batch 2 | [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue) | 1.375 | 222 | -1.153 | -83,9% | Lulus |
| Batch 2 | [CourierV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierV2View.vue) | 1.296 | 305 | -991 | -76,5% | Lulus |
| Batch 2 | [AdminOrderDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue) | 1.245 | 350 | -895 | -71,9% | Lulus |
| Batch 3 | [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue) | 1.238 | 305 | -933 | -75,4% | Lulus |
| Batch 3 | [ProductDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/ProductDetailV2View.vue) | 1.122 | 261 | -861 | -76,7% | Lulus |
| Batch 3 | [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue) | 1.119 | 241 | -878 | -78,5% | Lulus |
| **TOTAL** | **9 God-Views (`F-M28`)** | **12.088** | **2.938** | **-9.150** | **-75,7%** | **100% Lulus** |

- Laporan terkait:
  - Batch 1: [2026-11-25-simplifier-fix-16b-batch1.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-simplifier-fix-16b-batch1.md)
  - Batch 2: [2026-11-25-simplifier-fix-16b-batch2.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-simplifier-fix-16b-batch2.md)
  - Batch 3: [2026-11-25-simplifier-fix-16b-batch3.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-simplifier-fix-16b-batch3.md)

---

## 4. Bukti Verifikasi Build & Audit Regresi

### A. Build Produksi (`vue-tsc -b && vite build`)
- **Perintah:** `cd /home/kangjessy/Documents/projects/sangray-app/frontend && npm run build`
- **Status:** **Exit code `0`** (`✓ built in 15.32s`, 0 error TypeScript).
- **Ukuran Chunk Terkait:**
  - `index-*.js` (main entry): `240.53 kB` (gzip `83.48 kB`) — tidak bertambah.
  - `OrdersV2View-*.js`: `33.00 kB` (gzip `10.58 kB`)
  - `MenuV2View-*.js`: `41.45 kB` (gzip `12.18 kB`)
  - `ProductDetailV2View-*.js`: `50.65 kB` (gzip `13.51 kB`)

### B. Audit Regresi Hardening (`Fix-9`..`Fix-16A`)
- `grep -rn "transition-all" frontend/src/ | wc -l` → **`0`**
- `grep -rn "6281234567890" frontend/src/ | wc -l` → **`0`**
- `window.open(...)` di `useOrdersHistory.ts`: tetap menyertakan `'noopener,noreferrer'`.
- Seluruh 9 target parent view `F-M28` terverifikasi `< 600` baris (rentang `222`–`523` baris).
- Tidak ada rute legacy `/v2/` baru, seluruh atribut A11y (`role`, `tabindex`, `@keydown`, `aria-pressed`, `focus-visible:ring-2`) dipertahankan 100% identik.
