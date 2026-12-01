# Laporan Audit Mutu: Fase 5 — Pre-Order Batch, Pemisahan Keranjang, & Alur Checkout

**Tanggal:** 2026-11-14  
**Auditor:** role-inspektur (KruAI Team — Mode Audit-Only)  
**Status:** Audit Selesai (Ditemukan 2 Temuan Kritis Runtime + 2 Temuan Ergonomi)  
**Skor Kelayakan Produksi:** **84 / 100** (Perlu Perbaikan Cepat Sebelum Melangkah ke Fase 6)

---

## 1. Ringkasan Eksekutif

Audit independen ini dilakukan secara menyeluruh (Triple Audit Sweep) terhadap seluruh artefak yang dihasilkan pada **Fase 5**:
- Basis data dan migrasi batch Pre-Order (`schema.ts`, `0005_clever_the_twelve.sql`).
- Endpoint backend Pre-Order dan validasi order (`preorder/`, `orders/`).
- Antarmuka baru `/preorder` ([PreorderView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PreorderView.vue)).
- Pembaruan beranda ([HomeView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue)).
- Form konfirmasi dan validasi checkout ([CheckoutView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue)).

### Kesimpulan Utama
Fondasi arsitektur Pre-Order berbasis batch tanggal dan pemisahan keranjang (*cart segregation*) berjalan sangat kokoh pada level data persisten dan pengujian otomatis backend (53/53 tests pass). Namun, audit menemukan **2 celah kritis (*blocker*)** pada interaksi frontend dan integrasi alur pemenuhan yang wajib segera ditambal sebelum beralih ke Fase 6.

---

## 2. Temuan Kritis & Analisis Dampak (High Signal-to-Noise)

### 🚨 Temuan 1 (CRITICAL - Runtime Crash): Potensi `TypeError: Cannot read properties of undefined` saat Membuka Modal Menu PO di `/preorder`
- **Lokasi:** [PreorderView.vue:115, 121, 144](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PreorderView.vue#L115-L144) & [preorder.service.ts:37-60](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/preorder/preorder.service.ts#L37-L60)
- **Bukti Kode:**
  Di `PreorderService.getActiveBatch()`:
  ```ts
  const batchProducts = await this.db
    .select({
      id: products.id,
      name: products.name,
      ...
      isPreorder: products.isPreorder,
    })
    .from(products)
    // TIDAK memuat relasi variants dan addonGroups
  ```
  Di `PreorderView.vue`:
  ```ts
  if (batchRes.products && batchRes.products.length > 0) {
    poProducts.value = batchRes.products; // variants & addonGroups berstatus undefined
  }
  
  function openProductModal(prod: Product) {
    modalSelectedVariantId.value = prod.variants.length > 0 ? ... : null; // CRASH!
    ...
    for (const grp of activeModalProduct.value.addonGroups) { ... } // CRASH!
  }
  ```
- **Dampak Pengguna:** Ketika pelanggan membuka halaman `/preorder` dan mengetuk salah satu kartu produk batch PO, antarmuka akan mengalami *unhandled JavaScript TypeError* dan modal konfigurasi varian gagal terbuka.
- **Rekomendasi Perbaikan (`role-frontend` / `role-backend`):**
  1. Di `PreorderView.vue`, saat `loadPreorderData()`, padukan produk batch dengan katalog lengkap dari `/catalog?availableOnly=true` yang sudah memiliki array `variants` dan `addonGroups`, atau berikan nilai fallback aman: `(prod.variants || []).length` dan `(activeModalProduct.value?.addonGroups || [])`.
  2. Di `PreorderService.getActiveBatch()`, sertakan pemuatan relasi `variants` dan `addonGroups` serupa dengan `CatalogService.listPublicCatalog()`.

---

### 🚨 Temuan 2 (CRITICAL - Logic Block): Kegagalan Checkout Jika Pelanggan Memilih Pickup Mandiri untuk Produk PO
- **Lokasi:** [CheckoutView.vue:688](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue#L688) & [orders.repository.ts:248-253](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts#L248-L253)
- **Bukti Kode:**
  Di `CheckoutView.vue`:
  ```ts
  deliveryTimingType: orderType.value === 'delivery' 
    ? (hasPreorderItems.value ? 'scheduled' : deliveryTimingType.value) 
    : 'asap' // Saat pickup dipilih, deliveryTimingType selalu 'asap'!
  ```
  Di `orders.repository.ts`:
  ```ts
  if (preorderProducts.length > 0) {
    if (dto.deliveryTimingType === 'asap') {
      throw new BadRequestException(
        `Pesanan mengandung produk Pre-Order (${poNames}). Pengantaran harus dijadwalkan (terjadwal), tidak bisa instan (sekarang).`
      );
    }
  }
  ```
- **Dampak Pengguna:** Jika pelanggan yang memesan PO membuka modal pemenuhan dan memilih opsi "Ambil Mandiri di Toko (Pickup)", sistem backend langsung menolak pesanan dengan error `400 Bad Request` karena `deliveryTimingType` terkirim sebagai `'asap'`.
- **Rekomendasi Perbaikan (`role-frontend` & `role-backend`):**
  1. Untuk produk Pre-Order, jika bisnis kafe memang mewajibkan pengantaran khusus (delivery serentak), nonaktifkan tombol pergantian ke Pickup saat `hasPreorderItems === true` dengan label info: *"Khusus Pre-Order hanya melayani Pesan Antar Serentak"*.
  2. Atau, jika pickup diizinkan, di `CheckoutView.vue` pastikan `deliveryTimingType` tetap dikirim sebagai `'scheduled'` dan `scheduledAt` mencatat tanggal batch pengantaran.

---

### ⚠️ Temuan 3 (MEDIUM - Anti-Slop UI): Elemen Non-Semantik `@click` Tanpa Aksesibilitas Keyboard
- **Lokasi:** [PreorderView.vue:406](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PreorderView.vue#L406) & [HomeView.vue:426](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue#L426)
- **Bukti Kode:**
  ```html
  <!-- PreorderView.vue -->
  <div v-for="prod in poProducts" @click="openProductModal(prod)" class="... cursor-pointer">
  
  <!-- HomeView.vue -->
  <div @click="router.push('/preorder')" class="... cursor-pointer">
  ```
- **Dampak Pengguna:** Pengguna keyboard (Tab/Enter) dan teknologi asistif (screen reader) tidak dapat memfokuskan atau membuka modal produk dan banner pre-order.
- **Rekomendasi Perbaikan (`role-frontend`):** Tambahkan atribut semantik `role="button"`, `tabindex="0"`, `@keydown.enter="openProductModal(prod)"`, `@keydown.space.prevent="openProductModal(prod)"`, atau gunakan elemen `<button>`.

---

### 💡 Temuan 4 (LOW - Visual Polish): Indikator Fokus Input Checkout
- **Lokasi:** [CheckoutView.vue:1167, 1188, 1208](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue#L1167)
- **Bukti Kode:**
  ```html
  class="... focus:border-sangray-700 focus:outline-none"
  ```
- **Dampak Pengguna:** Menghilangkan outline bawaan peramban tanpa menambahkan cincin fokus visual pengganti (`focus-visible:ring-2 focus-visible:ring-sangray-700`) mengurangi kontras fokus navigasi keyboard pada layar mobile OLED tertentu.

---

## 3. Matriks Sinkronisasi Data End-to-End (UI ➔ API ➔ DB)

| Komponen & Aksi UI | Endpoint Backend | Tabel & Kolom Basis Data | Status Alur Data | Catatan Auditor |
| :--- | :--- | :--- | :--- | :--- |
| **Kartu Batch PO (`/preorder`)** | `GET /api/v1/preorder/active-batch` | `po_batches` (`name`, `order_closes_at`, `delivery_date`) | **Sinkron Penuh** | Data tanggal serentak dan cut-off terhubung dinamis ke DB. |
| **Daftar Menu Batch (`/preorder`)** | `GET /api/v1/preorder/active-batch` | `products` (`po_batch_id`, `is_preorder`) | **Perlu Patch** | Array `variants` & `addonGroups` belum dimuat di respons batch. |
| **Segregasi Keranjang (`HomeView` & `PreorderView`)** | Client Pinia Store (`cartStore`) & `POST /checkout` | `orders` & `order_items` | **Sinkron Penuh** | Dicegat di frontend (`AppModal`) dan ditolak di backend jika dicampur. |
| **Jadwal PO Checkout (`CheckoutView`)** | `GET /api/v1/preorder/active-batch` | `orders.delivery_slot_start`, `delivery_slot_end` | **Sinkron Penuh** | Tanggal serentak batch otomatis menggantikan pemilih slot jam reguler. |
| **Fulfillment Pickup PO (`CheckoutView`)** | `POST /checkout` | `orders.delivery_timing_type` | **PUTUS (Bug Logic)** | Memilih Pickup mengirim `deliveryTimingType: asap` yang ditolak guard backend. |
| **Validasi Form Checkout (`CheckoutView`)** | Client Validation + `POST /checkout` | `orders` (`customer_name`, `customer_phone`, `delivery_address`) | **Sinkron Penuh** | Server error format `Validasi input gagal: [field]` berhasil di-parse. |

---

## 4. Rekomendasi Solusi & Rencana Perbaikan Segera

Sebelum melanjutkan ke **Fase 6 (CMS Banner Promosi & Restrukturisasi Beranda)**, kedua temuan kritis di atas harus diselesaikan:

1. **Tiket Handoff `role-inspektur` ➔ `role-frontend`:**
   - **Patch 1:** Beri fallback aman `(prod.variants || [])` dan `(activeModalProduct.value?.addonGroups || [])` di `PreorderView.vue`, serta sinkronkan objek produk dengan katalog utama agar varian & addon dapat dikonfigurasi tanpa crash.
   - **Patch 2:** Di `CheckoutView.vue`, kunci metode pemenuhan menjadi khusus Pesan Antar (Delivery) saat `hasPreorderItems === true`, atau pastikan `deliveryTimingType: 'scheduled'` tetap terkirim saat opsi Pickup dipilih.
   - **Patch 3:** Lengkapi semantik aksesibilitas keyboard (`role="button"`, `tabindex="0"`) pada kartu menu `/preorder` dan banner PO di beranda.

2. **Tiket Handoff `role-inspektur` ➔ `role-backend`:**
   - Di `PreorderService.getActiveBatch()`, muat relasi `variants` dan `addonGroups` untuk produk batch agar API mandiri dan tidak mewajibkan perakitan data di sisi frontend.
   - Di `orders.repository.ts`, perjelas pesan validasi jika pesanan PO memilih pickup agar tidak rancu dengan terminologi "pengantaran".
