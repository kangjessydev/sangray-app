# Laporan: role-inspektur — Audit Integrasi E2E & Anti-AI Slop (Fase 1D ADR-013)

- **Tanggal:** 2026-11-25   **Brief/handoff terkait:** [102-frontend-to-inspektur-adr013-e2e-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/102-frontend-to-inspektur-adr013-e2e-audit.md)
- **Mode:** normal (*Audit-Only Mode* — hanya membaca, 0 baris kode diubah)
- **Atribusi Standar Audit:**
  - **Vercel Web Interface Guidelines** (v1.0.0, via `.agents/references/anti-ai-slop-ui.md`) & **W3C WCAG 2.1**.
  - **Konvensi Proyek & Stack** (`docs/conventions.md`, **ADR-013** di `docs/decisions.md`).

---

## Ringkasan Kesehatan Kode

- **Status Kelayakan Produksi (Wave 1 — ADR-013):** **SIAP RILIS**
- **Temuan Kritis (P0) / Tinggi (P1):** **0**
- **Temuan Rendah (P2 — Non-Blocker / Opsional):** **3** (2 file yatim lama di Admin Account, binding `for`/`id` pada `<label>` form admin baru, dan 1 pesan error redaksi lama di `orders.dto.ts`).
- **Hasil Verifikasi Lintas-Stack (`npm run verify:all`, exit code `0`):**
  - Backend: `tsc --noEmit` (0 error), `nest build` (OK), `node --test` **147/147 pass, 0 fail** (`48` suites).
  - Frontend: `vue-tsc --noEmit` (0 error), `vitest run` **18/18 pass, 0 fail** (`3` test files), `vite build` sukses (`18.24s`; `index-DrX0WHii.js` = `55.61 kB`, gzip `17.82 kB`).

---

## 1. Matriks Sinkronisasi Alur Data (UI ➔ API ➔ DB)

| Elemen UI / Form | Endpoint Backend | Tabel & Kolom DB | Status Alur Data |
| :--- | :--- | :--- | :--- |
| Admin Kelola Metode Pengiriman (`AccountShippingMethodsSheet.vue` & `ShippingMethodFormSheet.vue`) | `GET/POST/PATCH/DELETE /api/v1/admin/shipping-methods` | `shipping_methods` (`code`, `name`, `description`, `fulfillment_kind`, `pricing_mode`, `pricing_config`, `operating_hours`, `max_distance_m`, `sort_order`, `is_active`) | **Sinkron Penuh** (100% Schema Mirroring) |
| Live Simulator Tarif (`ShippingMethodFormSheet.vue:617-673`) | `POST /api/v1/admin/shipping-methods/simulate` | Read-only kalkulasi murni `BIGINT` (`structured-pricing.helper.ts:85-260`) | **Sinkron Penuh** |
| Checkout Pilihan Pengiriman & Ongkir (`CheckoutView.vue:382`, `useCheckoutDeliveryAndSlots.ts:366-416`, `CheckoutFulfillmentSection.vue`) | `POST /api/v1/pricing/delivery-quote` & `GET /api/v1/shipping-methods` | Baca `shipping_methods` → tulis `deliveries.shipping_method_id` & `deliveries.pricing_rule_snapshot` (`orders.repository.ts:756-757,1038,1043`) | **Sinkron Penuh** |
| Admin Kelola Metode Pembayaran (`AccountPaymentMethodsSheet.vue` & `PaymentMethodFormSheet.vue`) | `GET/POST/PATCH/DELETE /api/v1/admin/payment-methods` | `payment_methods` (`code`, `name`, `type` derivasi archetype, `provider` default archetype, `archetype`, `description`, `config`, `allowed_order_types`, `allowed_shipping_codes`, `min_order_amount`, `max_order_amount`, `requires_proof`, `sort_order`, `is_active`) | **Sinkron Penuh** (100% Schema Mirroring) |
| Checkout Pilihan Pembayaran & Pemisahan `cash_pickup` vs `cash` (`CheckoutView.vue:139`, `CheckoutPaymentSheet.vue`, `useCheckoutSubmit.ts`) | `GET /api/v1/payment-methods?orderType=&shippingCode=` & `POST /api/v1/orders` | Baca `payment_methods` → validasi min/maks `BIGINT` (`orders.repository.ts:792-801`) → tulis `orders.payment_method_snapshot` (`orders.repository.ts:814-820,963`) | **Sinkron Penuh** |
| Halaman Instruksi Pembayaran (`PaymentView.vue:150-182`) | `GET /api/v1/payments/instructions/:orderNumber?token=` | Baca `orders.payment_method_snapshot` berdasarkan `archetype` + fallback order historis (`payments.module.ts:221-316`) | **Sinkron Penuh** |
| RBAC Kurir (`/kurir`) | `PATCH /api/v1/courier/orders/:id/status` | Baca `deliveries.pricing_rule_snapshot.fulfillmentKind === 'internal_courier'` (fallback `deliveryType === 'cafe_courier'`, `orders.dto.ts:232-236`, `orders.repository.ts:1251-1262`) | **Sinkron Penuh** |

---

## 2. Audit Kepatuhan Anti-AI Slop & Keamanan (Bukti)

### Yang Lulus Penuh
- **`transition-all` / `transition: all`:** **0 temuan** di seluruh 13 file Frontend ADR-013 (`grep` → `NONE`).
- **Semantik Interaksi (`<div @click>` / `<span @click>`):** **0 temuan** di seluruh komponen ADR-013 (`grep` → `NONE`).
- **Indikator Fokus (`outline-none`):** Seluruh penggunaan `focus-visible:outline-none` berpasangan dengan pengganti `focus-visible:ring-2` (`AccountShippingMethodsSheet.vue`, `ShippingMethodFormSheet.vue`, `AccountPaymentMethodsSheet.vue`, `PaymentMethodFormSheet.vue`, `CheckoutPaymentSheet.vue`, `CheckoutFulfillmentSection.vue`).
- **Dimensi Gambar (`<img>`):** Pratinjau QRIS di `PaymentMethodFormSheet.vue:346-353` memiliki `width="120" height="120"` eksplisit dan ukuran `h-28 w-28`.
- **Tabular Numbers (`tabular-nums`):** Seluruh input nominal rupiah, jarak, jam, dan tabel Live Simulator menggunakan `tabular-nums`.
- **Data Dummy / Mocking Tersembunyi:** **0 temuan** (`grep -rni "const mock\|faker\|lorem\|TODO:"` → `NONE`).
- **Keamanan `BIGINT` & Layering Backend:**
  - Tidak ada `Number()` pada kolom uang `BIGINT` di `structured-pricing.helper.ts`, `shipping-methods.service.ts`, maupun `payment-methods.service.ts` (satu-satunya `Number(...)` di `structured-pricing.helper.ts:251` hanya untuk display `distanceKm`).
  - Controller di `pricing.module.ts` dan `payments.module.ts` bersih dari query database; seluruh akses DB ada di service/repository.
  - Kontrak API di `docs/contract/api-specs.md:407-424` sinkron 100% dengan endpoint aktual.

### Temuan Pelanggaran Ringan (P2 — Non-Blocker)
1. **A11y `<label>` tanpa `for`/`id` pada Form Admin Baru (Prioritas: Rendah)**
   - **Lokasi:** [ShippingMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/ShippingMethodFormSheet.vue#L324-L606) dan [PaymentMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/PaymentMethodFormSheet.vue#L278-L480).
   - **Masalah:** Elemen `<label>` pada input teks/angka/select belum memakai atribut `for="..."` yang terikat ke `id="..."` input terkait (acuan: Vercel Web Interface Guidelines v1.0.0 / W3C WCAG 2.1).
   - **Dampak Pengguna:** Klik pada teks label tidak otomatis memindahkan fokus ke input dan screen reader tidak otomatis membacakan asosiasi label.

---

## 3. Audit Kode Mati & Redaksi (Clean Architecture)

1. **File Yatim (*Orphan Files*) Lama (Prioritas: Rendah)**
   - **Lokasi:**
     - [AccountDeliveryOperationsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountDeliveryOperationsSheet.vue) (`26.8 KB`)
     - [AccountPaymentChannelsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountPaymentChannelsSheet.vue) (`10.3 KB`)
   - **Bukti:** `grep -rn "AccountDeliveryOperationsSheet\|AccountPaymentChannelsSheet" frontend/src/` mengembalikan `NONE`. Keduanya sudah digantikan oleh `AccountShippingMethodsSheet.vue` dan `AccountPaymentMethodsSheet.vue`.
   - **Rekomendasi:** Hapus melalui `role-simplifier` disertai catatan `Dihapus & Alasan` di `CHANGELOG.md` (tidak menghalangi rilis maupun Wave 2 ADR-014).

2. **Pesan Error Validasi Redaksi Lama (Prioritas: Rendah)**
   - **Lokasi:** [orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts#L107)
   - **Masalah:** Pesan error masih menyebut `"Tipe pengantaran ('cafe_courier' atau 'gosend_estimate') wajib dipilih untuk delivery"` padahal kode kurir kini dinamis.
   - **Dampak:** Hanya kosmetik redaksi saat payload `deliveryType` kosong; tidak memblokir kurir kustom.

---

## Belum terverifikasi
- Pengujian visual/interaksi manual langsung di peramban mobile riil (360–430px) untuk drag gesture BottomSheet & tampilan Live Simulator pada layar sempit (seluruh logika & build sudah terverifikasi otomatis via `npm run verify:all`).

## Log Penyimpangan
| Langkah/pertanyaan tambahan | Alasan | Disetujui user? |
|---|---|---|
| Tidak ada penyimpangan | Audit mengikuti protokol Audit-Only dan ruang lingkup handoff 102 | ya |

## Handoff yang dibuat
- [103-inspektur-to-simplifier-adr013-orphan-cleanup.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/103-inspektur-to-simplifier-adr013-orphan-cleanup.md) *(Prioritas: Rendah / Opsional — pembersihan 2 file yatim lama & A11y label binding; **tidak memblokir Wave 2 ADR-014**).*

## Rangkuman sesi
Audit **Fase 1D (ADR-013)** selesai dalam mode *Audit-Only*. Seluruh alur E2E DB ➔ API ➔ Admin/Customer UI sinkron penuh, `npm run verify:all` lulus **100%** (BE `147/147`, FE `18/18` + `vue-tsc` + `vite build`), dengan **0 temuan kritis/tinggi** dan **3 temuan ringan non-blocker** yang telah dicatat. **Wave 1 (ADR-013) dinyatakan SIAP RILIS** dan proyek siap melangkah ke **Wave 2 (ADR-014)** kapan pun disetujui user.
