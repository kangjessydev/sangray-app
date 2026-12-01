# Laporan Audit Sinkronisasi Checkout & Inventarisasi Bottom Sheet

- **Auditor:** `role-inspektur` (Mode: Audit-Only, Read-Only)
- **Tanggal:** 2026-11-12
- **Fokus Audit:** Investigasi Akar Masalah Kalkulasi Realtime, Desync Kurir vs Ongkir, Inventarisasi Modal Native vs Standar `vaul-vue`, dan Penyelarasan Sticky Bottom Bar.
- **Status Kode:** READ-ONLY (Nol baris kode diubah selama sesi audit ini).
- **Skor Kesiapan Arsitektur:** **82 / 100** (Fungsional berjalan, namun terdapat celah desync kalkulasi ongkir dan ketiadaan library gesture drawer standar).

---

## 1. Ringkasan Eksekutif & Temuan Kunci

Berdasarkan penelusuran menyeluruh dari UI (`CheckoutView.vue`, `HomeView.vue`), Pinia store (`cart.ts`), hingga backend endpoint (`pricing.service.ts`, `orders.repository.ts`, `orders.dto.ts`), ditemukan alasan konkret mengapa pengguna merasakan kalkulasi tidak realtime dan mengapa komponen interaktif terasa kaku.

---

## 2. Matriks Temuan Desync & Akar Masalah Kalkulasi Realtime

| ID | Area / File:Baris | Masalah Temuan | Dampak Pengguna & Sistem | Tingkat Keparahan |
| :--- | :--- | :--- | :--- | :--- |
| **DS-01** | `frontend/src/views/CheckoutView.vue#L294-L298` | Rumus `deliveryFee` hanya membaca `deliveryQuote.value.deliveryFee` tanpa memeriksa `selectedDeliveryType.value`. | Saat pembeli memilih **GoSend Instan (Rp 12.000)**, ongkir dan total tagihan di bawah **tidak berubah** (tetap Rp 5.000). Kalkulasi tampak macet/tidak realtime. | **KRITIS** |
| **DS-02** | `src/modules/orders/orders.repository.ts#L248-L256` & `src/modules/pricing/pricing.service.ts#L123-L125` | Backend `pricingService.calculateQuote` hanya menetapkan delivery type berdasarkan jarak. Jika jarak $\le 3$ km, backend selalu memaksakan `cafe_courier` (Rp 5.000), mengabaikan `dto.deliveryType === 'gosend_estimate'`. | Pelanggan yang memilih GoSend tetap ditagih tarif kurir kafe Rp 5.000 oleh backend, menyebabkan kerugian operasional kafe. | **KRITIS** |
| **DS-03** | `frontend/src/views/CheckoutView.vue#L1088-L1170` | Urutan metode pembayaran di modal: 1. COD, 2. Transfer BCA, 3. GoPay QRIS. | Tidak sesuai instruksi owner/user. COD seharusnya menjadi opsi terakhir, sedangkan GoPay QRIS menjadi opsi utama. | **SEDANG** |
| **DS-04** | `frontend/src/views/CheckoutView.vue#L857-L869` | Sticky bottom bar memiliki teks label `"TOTAL"` kecil yang membuat hierarki teks jomplang dan memakan ruang vertikal. | Tampilan kurang ringkas dan kurang estetis di layar mobile sempit. | **RENDAH** |
| **DS-05** | `frontend/src/views/CheckoutView.vue#L545` & `#L575` | Kartu kurir menggunakan `<div @click>` tanpa atribut aksesibilitas `role="radio"` dan `aria-checked`. | Pelanggaran standar Anti-AI Slop (A11y). Pengguna keyboard tidak bisa memilih kurir via tombol panah/spasi. | **SEDANG** |

---

## 3. Inventarisasi Modal Native vs Standarisasi `vaul-vue`

Saat ini seluruh modal dan sheet di frontend masih dibangun secara **native manual** menggunakan tag `<transition>` Tailwind CSS (`translate-y-full`). 

### Daftar Modal yang Perlu Dimigrasikan ke `vaul-vue`:

1. **Detail Produk (`frontend/src/views/HomeView.vue#L348-L450`):**
   - Tipe: Bottom Sheet Drawer.
   - Status Saat Ini: Native transition kaku, tidak ada drag-to-dismiss gesture.
   - Rencana `vaul-vue`: Menggunakan `<Drawer.Root>` dengan drag handle alami.
2. **Modal Kategori Menu (`frontend/src/views/HomeView.vue#L463-L540`):**
   - Tipe: Centered Dialog dengan Searchbar.
   - Status Saat Ini: Native transition scale-95 ke scale-100.
3. **Ganti Metode Pemenuhan (`frontend/src/views/CheckoutView.vue#L886-L960`):**
   - Tipe: Bottom Sheet Drawer (Delivery vs Pickup).
   - Status Saat Ini: Native transition.
4. **Kupon & Voucher Diskon (`frontend/src/views/CheckoutView.vue#L970-L1053`):**
   - Tipe: Bottom Sheet Drawer (Daftar voucher promo aktif & input kode).
   - Status Saat Ini: Native transition.
5. **Pilihan Metode Pembayaran (`frontend/src/views/CheckoutView.vue#L1056-L1178`):**
   - Tipe: Bottom Sheet Drawer (Urutan: GoPay -> BCA -> COD + 3 Pil Uang Pas).
   - Status Saat Ini: Native transition.
6. **Edit Catatan Per Item (`frontend/src/views/CheckoutView.vue#L1180-L1238`):**
   - Tipe: Bottom Sheet Drawer (Input catatan barista per porsi).
   - Status Saat Ini: Native transition.

> **Rekomendasi Inspektur:** Pasang dependensi `vaul-vue` (`npm i vaul-vue@^0.4.1`) di folder `frontend/`, lalu buat satu komponen wrapper reusable `src/components/ui/AppDrawer.vue` agar semua 5 drawer di atas memiliki animasi pegas (*spring physics*), drag handle, dan gesture swipe-down yang seragam persis seperti aplikasi Gojek/iOS.

---

## 4. Matriks Sinkronisasi Alur Data (Trace UI ➔ API ➔ DB)

| Input / Elemen UI | Validasi Frontend | Endpoint Backend | Skema DTO Backend | Kolom Database | Status Integrasi |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Nama Lengkap** | Wajib isi, trim | `POST /checkout` | `customerName` (zod min 2 max 100) | `orders.customer_name` | ✅ SINKRON |
| **No. WhatsApp** | Normalisasi `+62` ➔ `08...` | `POST /checkout` | `customerPhone` (regex Indonesia) | `orders.customer_phone` | ✅ SINKRON |
| **Pilihan Kurir** | `cafe_courier` / `gosend_estimate` | `POST /checkout` | `deliveryType` (enum) | `orders.delivery_type` | ⚠️ DESYNC ONGKIR (DS-01, DS-02) |
| **Koordinat Peta** | Leaflet + Nominatim | `POST /checkout` | `latitude`, `longitude` (number) | `orders.latitude`, `orders.longitude` | ✅ SINKRON |
| **Catatan Menu** | Modal Catatan Per Item | `POST /checkout` | `items[].note` (max 200) | `order_items.note` | ✅ SINKRON |
| **Metode Bayar** | `gopay_qris`, `bank_transfer`, `cash` | `POST /checkout` | `paymentMethodCode` (enum) | `orders.payment_method_code` | ✅ SINKRON |
| **Limit COD Rp 50k** | Auto disable jika > 50rb | `POST /checkout` | Guard COD di service/repo | Enforced di logic | ✅ SINKRON (ADR-007) |

---

## 5. Kesimpulan & Rekomendasi Tindakan

1. **Akar Masalah Kalkulasi Realtime:** Terletak pada `deliveryFee` di `CheckoutView.vue` yang tidak membaca `selectedDeliveryType.value`, dan backend `orders.repository.ts` yang menimpa ongkir GoSend menjadi ongkir kurir kafe.
2. **Solusi Arsitektur UI:** Standarisasi Bottom Sheet menggunakan library `vaul-vue` terbukti layak (paket resmi ada di registry npm v0.4.1), menghapus kode native manual yang kaku.
3. **Rekomendasi Delegasi:** Seluruh temuan perbaikan diteruskan ke **`role-frontend`** melalui tiket handoff `012-inspektur-to-frontend.md`.
