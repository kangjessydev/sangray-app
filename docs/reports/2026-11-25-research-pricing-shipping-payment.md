# Laporan Riset: Mesin Tarif Pengiriman Fleksibel & Metode Pengiriman/Pembayaran Dinamis

- **Peran:** `role-research` (Read-Only)
- **Tanggal Verifikasi:** `2026-11-25`
- **Proyek:** Sangray Kopi & Culture (`sangray-app`)
- **Profil Risiko:** `ketat` (transaksi uang nyata, data pribadi, single-cafe PWA mobile-first)
- **Lingkup Kode yang Diaudit (Read-Only):**
  - `src/database/schema.ts`
  - `src/modules/pricing/pricing.helper.ts`
  - `src/modules/operations/operations.dto.ts`
  - `src/modules/orders/orders.dto.ts` & `src/modules/orders/orders.repository.ts`
  - `src/modules/promotions/promotions.dto.ts` & `src/modules/promotions/promotions.helper.ts`

---

## Ringkasan Eksekutif

1. **Mesin Tarif Ongkir:** Untuk profil risiko `ketat` dan skala 1 kafe (operasional owner di HP), **Structured Pricing Builder (Pendekatan 1)** jauh lebih direkomendasikan daripada Visual Formula/Puzzle Builder bebas (Pendekatan 2). Pendekatan 1 sudah mampu mencakup 100% pola tarif industri nyata (*Flat*, *Base + Included KM + Per-KM*, *Tiered Zones*, *Peak Hour Surcharge*, dan *Free Shipping Threshold dengan Cap Subsidi*) dengan **nol risiko** `NaN`, pembagian nol, angka negatif, atau *float drift* pada `BIGINT` rupiah.
2. **Temuan Kode Aktual (Aset Terpendam):** Di [schema.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L196-L209), tabel `delivery_zones` dan `delivery_pricing_rules` **sudah tersedia**, namun saat ini tidak digunakan oleh [pricing.helper.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.helper.ts#L140-L146) yang masih memakai tarif *flat* dari `app_settings`.
3. **Metode Pengiriman & Pembayaran Dinamis:** Pola *archetype-based* (terinspirasi WooCommerce & MedusaJS v2) memungkinkan admin melakukan CRUD metode pengiriman & pembayaran baru tanpa ubah kode—termasuk mendukung **"Bayar di Kasir saat Pickup"** vs **"COD Kurir (Maks. Rp 50.000)"** secara natural—dengan **zero data loss** terhadap pesanan historis karena skema Sangray sudah memakai kolom `varchar` + snapshot (`payment_method_code_snapshot`, `pricing_rule_snapshot`) alih-alih PostgreSQL `ENUM` yang kaku.

---

## Bagian 1: Riset Model Tarif Ongkir di Platform Nyata

### 1.1 Fakta Terverifikasi dari Industri (Diverifikasi 2026-11-25)

| Platform / Referensi | Sumber Domain | Pola Tarif Jarak & Fitur Utama | Relevansi untuk Sangray |
|---|---|---|---|
| **WooCommerce Distance Rate Shipping** | `woocommerce.com` | Aturan berbasis *Min/Max Distance*, *Base Cost*, *Cost per KM/Mile*, pembatasan radius maksimum (*no shipping method* di luar batas), dan teknik *offset* untuk jarak gratis awal (*included free km*). | Sangat cocok sebagai model *Base + Per-KM* dan batas radius kurir kafe (3 km). |
| **WooCommerce Table Rate Shipping** | `woocommerce.com`, `wordpress.org` | Mendukung ekspresi ringan (`[qty]`, `[cost]`, `[fee percent="..."]`) + pembulatan (*round/ceil*) agar pecahan jarak/berat tidak jatuh di celah antar-tier. Namun fungsi matematika kompleks sengaja tidak dibuka bebas tanpa filter hook demi stabilitas. | Mengonfirmasi bahwa platform besar pun membatasi ekspresi bebas di UI admin dan memakai *bracket* + *rounding*. |
| **GoSend Instant, GrabExpress Instant, Lalamove Indonesia** | `everpro.id`, `lalamove.com`, `biteship.com`, `grab.com` | **Tarif Minimum (Base Fare)** mencakup jarak awal tertentu (umumnya 3–5 km pertama, kisaran Rp 15.000–20.000 untuk armada motor), lalu **Tarif per KM** di kisaran Rp 2.500–3.200/km. Menerapkan **Dynamic / Surge Pricing** saat *peak hour* (07:00–09:00 & 16:00–19:00 WIB) atau hujan (+20% s.d. >50%). | Menjadi acuan realistis untuk rumus *Estimasi GoSend* dan *Peak Hour Surcharge* di Soreang. |
| **Shopify Shipping Rates & Free Threshold** | `shopify.com`, `startexecution.app`, `multiscount.com`, `birdchime.com` | Zona bertingkat (*tiered zones*) + **Free Shipping Threshold** disarankan 15%–30% di atas AOV (*Average Order Value*) dan **berbeda per zona** (jangan global tanpa batas agar jarak jauh tidak membakar margin), disertai *progress bar* di keranjang. | Sangat relevan untuk aturan subsidi ongkir Sangray agar aman terhadap margin laba kafe. |

> **Catatan Kejujuran (Belum Terverifikasi):** Tarif persis GoSend Instant/GrabExpress di wilayah Kabupaten Bandung (Soreang/Katapang) pada jam tertentu bersifat dinamis dan hanya dapat diverifikasi secara *real-time* di aplikasi Gojek/Grab atau API aggregator kurir (mis. Biteship). Angka Rp 2.500–3.200/km di atas adalah kisaran publik nasional/Jabodetabek per sumber yang terverifikasi pada `2026-11-25`.

---

### 1.2 Perbandingan 2 Pendekatan: Structured Pricing Builder vs Visual Formula/Puzzle Builder

| Kriteria | Pendekatan 1: Structured Pricing Builder *(Preset 3 Mode + Peak Hour + Pembulatan + Free Threshold)* | Pendekatan 2: Visual Token/Block Formula Builder *(Puzzle Variabel + Operator `+ - * / min max ceil` via Safe Shunting-Yard AST)* |
|---|---|---|
| **Keamanan Eksekusi** | **Sangat Tinggi.** 100% kalkulasi dijalankan oleh fungsi TypeScript statis dengan validasi Zod ketat. | **Tinggi (jika tanpa `eval`/`new Function`),** memakai Lexer + Shunting-Yard + AST Evaluator dengan *whitelist* variabel & operator (`msadev.net`, `freecodecamp.org`). |
| **Risiko Edge-Case Keuangan** | **Nol.** Tidak mungkin terjadi `NaN`, `Infinity`, division-by-zero, atau hasil negatif. Semua operasi rupiah mudah dijaga tetap integer/`bigint` (tanpa float). | **Sedang–Tinggi.** Admin bisa menyusun rumus yang menghasilkan `0 / 0`, angka negatif, nilai terlalu besar (salah kurung), atau pecahan float yang harus dibulatkan paksa ke `bigint`. Wajib *clamp* (`>= 0`), *simulator wajib*, dan batas kedalaman AST. |
| **UX Owner di HP (Mobile-First)** | **Sangat Cepat (15–30 detik).** Pilih mode (*Flat* / *Per-KM* / *Zona*), isi 2–4 angka, langsung lihat tabel simulasi 0.5 km – 5 km. | **Cukup Rumit di Layar 360–430px.** Menyusun blok/chip kurung `max(0, ceil(km - 1)) * 3000 + 5000` di layar HP rawan salah klik dan membingungkan staf kasir/owner saat terburu-buru. |
| **Fleksibilitas Bisnis** | Mencakup ~95–100% skenario F&B & kurir lokal (Flat, Base+Per-KM, Tiered Zones, Peak Hour, Free/Subsidi Threshold). | Tak terbatas untuk formula aritmetika, tetapi jarang dibutuhkan oleh 1 outlet kafe. |
| **Kompleksitas Implementasi & Audit** | **Rendah–Sedang.** 1 helper deterministik + unit test penuh. Sesuai prinsip *"solusi terkecil"* dan profil risiko `ketat`. | **Tinggi.** Butuh Lexer, Shunting-Yard Parser, AST Validator, Sandbox Evaluator, UI Token Builder mobile, dan test matrix edge-case puluhan skenario. |
| **Kapan Cocok Dipakai** | **Sekarang (MVP hingga skala multi-kurir kafe).** | Hanya jika di masa depan Sangray menjadi platform SaaS multi-tenant dengan aturan logistik kustom per merchant. |

**Rekomendasi Jujur (`role-research`):**
Gunakan **Pendekatan 1 (Structured Pricing Builder)** dilengkapi **Live Simulator** di halaman Admin (ketik jarak atau lihat otomatis simulasi 0.5 km, 1 km, 2 km, 3 km, 5 km sebelum klik Simpan). Pendekatan 2 adalah *over-engineering* untuk 1 kafe dan berisiko tinggi menimbulkan salah ketik rumus ongkir di layar HP pada profil risiko `ketat`.

---

### 1.3 Empat Rekomendasi Rumus Konkret + Simulasi Rupiah

Simulasi dihitung untuk 3 titik uji: **0.4 km** (sangat dekat), **1.8 km** (dalam radius Kurir Kafe 3 km), dan **4.2 km** (di luar radius Kurir Kafe, masuk jangkauan kurir eksternal/GoSend).

#### Rumus 1 — Flat Rate (+ Opsional Peak Hour)
- **Kapan cocok:** Kurir Kafe radius dekat (0–3 km) yang ingin harga paling simpel & mudah diingat pelanggan.
- **Konfigurasi:** `flatFee = Rp 5.000`, `peakSurcharge = +Rp 3.000` (16:00–19:00 WIB).
- **Simulasi:**
  - `0.4 km` → Normal **Rp 5.000** | Jam Sibuk **Rp 8.000**
  - `1.8 km` → Normal **Rp 5.000** | Jam Sibuk **Rp 8.000**
  - `4.2 km` → Normal **Rp 5.000** | Jam Sibuk **Rp 8.000** *(atau nonaktif jika `maxDistance = 3 km`)*

#### Rumus 2 — Base Fee + Free Base KM + Per-KM *(Model GoSend / Lalamove / WooCommerce)*
- **Kapan cocok:** Tarif adil berbasis jarak (dekat murah, jauh proporsional), sangat cocok untuk **Estimasi GoSend** maupun **Kurir Kafe**.
- **Konfigurasi Contoh:** `baseFee = Rp 5.000`, `includedKm = 1.0 km`, `pricePerKm = Rp 3.000/km`, pembulatan ke atas kelipatan `Rp 1.000` (atau `ceil` per-km).
- **Formula Deterministik (Integer-Safe):**
  - Varian A (*Proporsional lalu bulat atas Rp 1.000*): `raw = baseFee + max(0, distanceM - includedM) * pricePerKm / 1000`, lalu `roundUp(raw, 1000)`.
  - Varian B (*Pembulatan `ceil` per-KM penuh*): `extraKm = ceil(max(0, distanceM - includedM) / 1000)`, lalu `baseFee + extraKm * pricePerKm`.
- **Simulasi:**
  | Jarak | Varian A (Proporsional + Bulat Atas Rp 1.000) | Varian B (`ceil` per-KM Penuh) |
  |---|---|---|
  | **0.4 km** | `5.000 + 0` = **Rp 5.000** | `5.000 + 0` = **Rp 5.000** |
  | **1.8 km** | `5.000 + (0.8 × 3.000) = 7.400` → **Rp 8.000** | `5.000 + (ceil(0.8)=1 × 3.000)` = **Rp 8.000** |
  | **4.2 km** | `5.000 + (3.2 × 3.000) = 14.600` → **Rp 15.000** | `5.000 + (ceil(3.2)=4 × 3.000)` = **Rp 17.000** |

#### Rumus 3 — Tiered Distance Zones *(Model Zona Bertingkat)*
- **Kapan cocok:** Owner ingin tarif pasti per ring area (mis. Ring 1 komplek/tetangga, Ring 2 Soreang–Katapang, Ring 3 luar kota) tanpa pelanggan bingung hitung koma kilometer.
- **Konfigurasi Contoh:**
  - Zona 1 (`0 – 1.0 km`): **Rp 3.000**
  - Zona 2 (`> 1.0 – 3.0 km`): **Rp 7.000**
  - Zona 3 (`> 3.0 – 5.0 km`): **Rp 15.000**
- **Simulasi:**
  - `0.4 km` (Zona 1) → **Rp 3.000**
  - `1.8 km` (Zona 2) → **Rp 7.000**
  - `4.2 km` (Zona 3) → **Rp 15.000**

#### Rumus 4 — Hybrid: Base + Per-KM + Peak Hour + Free Shipping Threshold Berbatas (*Cap Subsidi*)
- **Kapan cocok:** Strategi naikkan AOV (*Average Order Value*) ala Shopify + GoSend tanpa jebol margin di jarak jauh.
- **Konfigurasi Contoh:** Pakai Rumus 2 (Varian A) + `peakSurcharge = +Rp 3.000` (16:00–19:00) + `freeThresholdSubtotal = Rp 75.000` dengan `maxSubsidy = Rp 8.000`.
- **Simulasi:**
  | Jarak | Normal (Subtotal < 75rb) | Jam Sibuk (Subtotal < 75rb) | Normal (Subtotal ≥ 75rb, Cap 8rb) | Jam Sibuk (Subtotal ≥ 75rb, Cap 8rb) |
  |---|---|---|---|---|
  | **0.4 km** | **Rp 5.000** | **Rp 8.000** | **Rp 0** | **Rp 0** |
  | **1.8 km** | **Rp 8.000** | **Rp 11.000** | **Rp 0** | **Rp 3.000** |
  | **4.2 km** | **Rp 15.000** | **Rp 18.000** | **Rp 7.000** | **Rp 10.000** |

---

## Bagian 2: Arsitektur Metode Pengiriman & Pembayaran Dinamis (CRUD Admin)

### 2.1 Pola Industri: Archetype-Based Dynamic Payment Methods

Berdasarkan pola **MedusaJS v2 Payment Module** (`medusajs.com`, `@rokmohar/medusa-payment-manual`, `medusa-payment-manual-transfer`) dan **WooCommerce Manual Gateways** (`woocommerce.com`), metode pembayaran yang bisa ditambah/diubah oleh admin sebaiknya **tidak dikelompokkan berdasarkan nama merek** (seperti BCA, DANA, OVO, COD), melainkan berdasarkan **Archetype (pola tampilan & alur verifikasi)**:

| Archetype | Contoh Metode yang Bisa Dibuat Admin | Konfigurasi (`config` JSONB) | Alur Checkout & Verifikasi |
|---|---|---|---|
| **`qr_image`** | QRIS Sangray, QR GoPay, QR DANA, QR ShopeePay | `qrImageUrl` (validasi `isValidSafeImageUrl` maks 2 MB), `merchantName`, `instruction` | Order masuk `awaiting_payment` + timer kedaluwarsa (`payment_expires_at`). Pelanggan scan QR → upload bukti bayar → admin verifikasi. |
| **`account_transfer`** | Transfer BCA, Transfer Mandiri, Nomor HP GoPay/DANA/OVO | `providerName` (Bank/E-Wallet), `accountNumber` (no. rekening / no. HP), `accountHolder`, `instruction` | Order masuk `awaiting_payment` + timer. Pelanggan salin nomor rekening/HP → upload bukti bayar → admin verifikasi. |
| **`pay_on_fulfillment`** | **COD Kurir Kafe** (`allowedOrderTypes: ['delivery']`, `maxOrderAmount: 50000`) & **Bayar di Kasir saat Pickup** (`allowedOrderTypes: ['pickup']`, `maxOrderAmount: null` / sesuai kebijakan) | `instruction`, `requireCashConfirmationOnComplete` (`boolean`) | Tanpa upload bukti transfer di awal! Order langsung masuk `placed` (`payment_status: 'unpaid'`). Pembayaran dikonfirmasi saat serah terima oleh **kurir** (untuk COD delivery) atau **kasir/admin** (untuk pickup). |

**Keunggulan Pola Archetype:**
- Admin bisa menambah "Transfer BRI", "DANA 0812xxx", "QRIS Toko", "COD Kurir", atau "Bayar di Kasir (Pickup)" kapan saja dari UI tanpa developer menulis kode baru.
- Setiap metode punya aturan kelayakan mandiri: `allowedOrderTypes` (`['delivery']`, `['pickup']`, atau keduanya), `allowedShippingMethodCodes` (opsional, mis. COD hanya untuk `cafe_courier`, dilarang untuk `gosend_estimate`), `minOrderAmount`, dan `maxOrderAmount` (mis. batas COD Rp 50.000).

---

### 2.2 Audit Dampak terhadap Skema & Kode Aktual Sangray (*Zero Data Loss*)

Berikut pemetaan titik-titik keras (*hardcoded*) di kode aktual yang harus ditangani dengan **migrasi maju (forward migration)** tanpa menghapus/merusak data pesanan lama:

#### A. Sisi Pembayaran (`payment_methods` & `orders`)
1. **Kabar Baik di Skema Sekarang:**
   - Tabel `payment_methods` ([schema.ts:102-106](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L102-L106)) **sudah ada**, memakai `code: varchar(40)` (bukan PostgreSQL `ENUM`).
   - Tabel `orders` ([schema.ts:123-124](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L123-L124)) sudah punya `paymentMethodId` (`ON DELETE SET NULL`) dan `paymentMethodCodeSnapshot` (`varchar(40) NOT NULL`).
   - Ini menjamin **zero data loss**: jika admin menonaktifkan atau menghapus metode pembayaran di masa depan, pesanan lama tetap utuh.
2. **Yang Masih Hardcoded (Perlu Direfaktor saat Implementasi):**
   - `payment_methods.type` masih `CHECK (type IN ('cash','online'))` ([schema.ts:106](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L106)) dan detail QRIS/rekening masih tersimpan di `app_settings` (`payment_settings`) di [operations.dto.ts:267-286](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.dto.ts#L267-L286), bukan di baris masing-masing `payment_methods`.
   - [orders.dto.ts:64](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts#L64): `paymentMethodCode: z.enum(['cash', 'bank_transfer', 'gopay_qris'])` masih hardcoded.
   - [orders.repository.ts:405-411](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts#L405-L411) & `:1237`: masih mengecek string literal `'gopay_qris'`, `'bank_transfer'`, dan `'cash'` (`isCodOrder = order.paymentMethodCodeSnapshot === 'cash'`).
3. **Rancangan Migrasi Aman (*Zero Data Loss*):**
   - **Perluas `payment_methods`** (ALTER TABLE ADD COLUMN, bukan drop): tambah `archetype` (`qr_image` | `account_transfer` | `pay_on_fulfillment`), `config` (`jsonb`), `allowed_order_types` (`jsonb`), `allowed_shipping_codes` (`jsonb` nullable), `max_order_amount` (`bigint` nullable), `requires_proof` (`boolean`), `sort_order` (`integer`), `description` (`text`).
   - **Backfill data lama:** Baris `cash`, `bank_transfer`, `gopay_qris` yang sudah ada di-backfill dari `app_settings.payment_settings` sehingga konfigurasi admin yang sekarang aktif tidak hilang.
   - **Tambah `orders.payment_method_snapshot` (`jsonb` nullable):** Saat checkout baru, simpan snapshot `{ code, name, archetype, providerName, accountNumber, ... }` agar halaman tracking & riwayat order selalu menampilkan instruksi persis seperti saat pelanggan checkout.
   - **Hapus hardcode kode:** Ganti pengecekan `code === 'cash'` menjadi `method.archetype === 'pay_on_fulfillment'` (dan fallback `'cash'` hanya untuk baris historis yang `payment_method_snapshot`-nya `null`).

#### B. Sisi Pengiriman (`shipping_methods`, `deliveries`, `promotions`)
1. **Titik Hardcoded di Skema & Kode Sekarang:**
   - [schema.ts:227](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L227): `deliveries_type_ck` mengunci `delivery_type IN ('cafe_courier','gosend_estimate')`.
   - [schema.ts:209](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L209): `delivery_pricing_rules_type_ck` mengunci `delivery_type IN ('cafe_courier','gosend_estimate')`.
   - [schema.ts:259](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L259): `promotions_courier_ck` mengunci `applicable_courier IN ('all','cafe_courier','gosend_estimate')`.
   - [orders.dto.ts:63](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts#L63) & `:224`: `deliveryType` hardcoded enum, dan **RBAC kurir** mengecek `deliveryType === 'cafe_courier'`.
   - [pricing.helper.ts:140-146](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.helper.ts#L140-L146): hanya menghitung flat fee dari `app_settings`.
2. **Rancangan Migrasi Aman (*Zero Data Loss*):**
   - **Buat tabel master `shipping_methods`:**
     - `id` (UUID), `code` (`varchar(40)` UNIQUE), `name` (`varchar(100)`), `description` (`text`),
     - `fulfillment_kind` (`varchar(30)` `CHECK IN ('pickup', 'internal_courier', 'external_courier')`) — menentukan apakah ini pickup, kurir internal (memakai RBAC & flow kurir kafe), atau kurir eksternal (seperti GoSend/GrabExpress/Lalamove),
     - `pricing_mode` (`varchar(30)` `CHECK IN ('free', 'flat', 'distance_base_per_km', 'tiered_zones')`),
     - `pricing_config` (`jsonb` — divalidasi Zod *discriminated union* sesuai `pricing_mode`, termasuk `peakHour` & `freeThreshold`),
     - `operating_hours` (`jsonb` — `startTime`, `endTime`, `activeSlots`), `max_distance_m` (`integer` nullable), `sort_order`, `is_active`.
   - **Seed 3 metode bawaan dengan `code` persis sama:** `pickup`, `cafe_courier`, `gosend_estimate` (backfill dari `app_settings.delivery_operations`).
   - **Migrasi `deliveries`:** Tambah kolom opsional `shipping_method_id` (`ON DELETE SET NULL`), pertahankan `delivery_type` (`varchar(40)`) sebagai kode snapshot, lepas constraint `deliveries_type_ck` agar menerima kode metode dinamis baru (mis. `grabexpress_estimate`, `kurir_malam`), dan simpan detail rumus + `fulfillment_kind` ke `deliveries.pricing_rule_snapshot` (yang sudah `jsonb NOT NULL`).
   - **RBAC Kurir:** Ubah pengecekan dari `deliveryType === 'cafe_courier'` menjadi `fulfillmentKind === 'internal_courier'` (dengan fallback `deliveryType === 'cafe_courier'` untuk order lama).
   - **Nasib tabel `delivery_zones` & `delivery_pricing_rules`:** Dapat dipertahankan tidak tersentuh (atau di-deprecate terencana dengan catatan di `CHANGELOG.md`) jika seluruh konfigurasi rumus disimpan terpadu di `shipping_methods.pricing_config` agar CRUD admin tetap atomik dalam 1 transaksi tanpa join berlapis.

---

## Bagian 3: Keputusan Produk yang Perlu Dipilih User

Sebelum masuk ke tahap Blueprint/Implementasi (yang wajib dipecah dengan *Phase-Gating*: Fase 1 DB & Kontrak → Fase 2 Backend & Pricing Engine → Fase 3 Frontend Admin & Checkout → Fase 4 Audit), mohon user memilih 5 keputusan berikut:

1. **Model Mesin Tarif Ongkir:**
   - **Opsi 1A (Direkomendasikan):** *Structured Pricing Builder* (3 mode: `Flat`, `Base + Free KM + Per-KM`, `Tiered Zones` + opsi *Peak Hour Surcharge* + *Free/Subsidi Threshold* + *Live Simulator* jarak).
   - **Opsi 1B:** *Visual Puzzle / Formula Builder* (token variabel & operator via Shunting-Yard AST).
2. **Aturan Pembulatan Mode `Base + Per-KM`:**
   - **Opsi 2A (Direkomendasikan):** Proporsional jarak riil lalu bulat ke atas kelipatan `Rp 1.000` (atau `Rp 500` sesuai setting).
   - **Opsi 2B:** Bulat ke atas per-KM penuh (`ceil(extraKm) * pricePerKm`).
3. **Metode "Bayar di Kasir saat Pickup":**
   - Apakah dibuat sebagai metode terpisah dari **COD Kurir** (mis. `cash_pickup` tanpa batas Rp 50.000 & khusus `pickup`, sedangkan `cash` / COD Kurir tetap maks Rp 50.000 & khusus `cafe_courier`)?
4. **Cakupan CRUD Metode Pengiriman Admin:**
   - **Opsi 4A (Direkomendasikan):** Admin bebas Tambah/Edit/Nonaktifkan metode pengiriman berbasis 3 `fulfillment_kind` (`pickup`, `internal_courier`, `external_courier`), dengan proteksi minimal 1 metode harus selalu aktif.
   - **Opsi 4B:** Hanya ubah tarif & jam pada 3 metode tetap (`Pickup`, `Kurir Kafe`, `GoSend`) tanpa tombol "+ Tambah Metode Pengiriman".
5. **Pengaturan Subsidi / Gratis Ongkir:**
   - Apakah diletakkan **langsung di dalam konfigurasi tiap metode pengiriman** (auto-apply + cap subsidi seperti Rumus 4), atau tetap murni lewat modul **Promotions / Voucher** yang sudah ada (agar tidak tumpang tindih dengan promo)?

---

## Daftar Sumber Referensi (Diverifikasi `2026-11-25`)
- WooCommerce Distance Rate Shipping Documentation — `woocommerce.com`
- WooCommerce Table Rate Shipping Documentation — `woocommerce.com`, `wordpress.org`
- Shopify Shipping Rates & Free Shipping Threshold Guides — `shopify.com`, `startexecution.app`, `multiscount.com`, `birdchime.com`
- Layanan Kurir Instan Indonesia (GoSend, GrabExpress, Lalamove) — `everpro.id`, `lalamove.com`, `biteship.com`, `grab.com`
- MedusaJS v2 Payment Module & Manual Payment Providers — `medusajs.com`, `npmjs.com` (`@rokmohar/medusa-payment-manual`, `medusa-payment-manual-transfer`)
- Safe Math Expression Parser (Lexer, Shunting-Yard, AST Evaluator) — `msadev.net`, `freecodecamp.org`, `inspirnathan.com`, `plainenglish.io`
