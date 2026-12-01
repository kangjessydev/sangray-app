# Project Brief

_Terakhir diverifikasi: 2026-11-11, belum ada commit (proyek belum berisi kode)_
_Status: brief disetujui user 2026-11-11; handoff menunggu izin per langkah_

## Tujuan & pengguna
Aplikasi pemesanan web khusus **satu kafe**, bergaya aplikasi mobile (acuan visual: Gojek). Pengguna:
pelanggan publik (guest checkout, PWA), admin kafe, dan kurir kafe. Sumber kebutuhan: `prompt.md` dan
`cafe-ordering-blueprint.zip` (hasil diskusi dengan ChatGPT; **bukan sumber kebenaran final**, wajib diaudit).

## Informasi Bisnis Kafe (Dikonfirmasi User 2026-11-12)
- **Nama Kafe:** Sangray
- **Alamat:** Jl. Sukaramai no.111 Cingcin, Soreang, Bandung, Jawa Barat 40914 (kmp. cingcin kolot)
- **Koordinat Kafe:**
  - Latitude: `-7.027892859620936`
  - Longitude: `107.54536381349256`
- **Batas Radius Kurir Kafe:** `3.000` meter (3 km, menjangkau radius hingga Kecamatan Katapang). Di atas 3 km opsi kurir kafe dinonaktifkan.
- **Karakteristik Pengiriman Kurir Internal:**
  - Kurir tunggal (Owner sendiri).
  - Waktu estimasi pengiriman (*delivery ETA*) membedakan kurir di jalan (+20 mnt bolak-balik) vs pesanan disiapkan di kafe (+5 mnt batching).
- **Aturan Opsi Pengiriman (Fulfillment Options):**
  - Checkout selalu menampilkan 3 opsi: Pickup Mandiri, Kurir Kafe, dan GoSend Instan.
  - Jika kurir sedang mengantar di jalan, sistem menampilkan banner peringatan antrean kurir dan merekomendasikan alternatif GoSend Instan bagi pembeli yang butuh cepat.
- **Aturan Pembayaran & Batas COD Rp 50.000:**
  - Total order $\le$ Rp 50.000: Pembayaran COD / Tunai diperbolehkan aktif.
  - Total order $>$ Rp 50.000: Pembayaran COD dinonaktifkan (wajib transfer non-tunai demi keamanan kafe dari pembeli fiktif).
  - Pilihan transfer: Transfer Rekening Bank Pribadi dan GoPay / QRIS Merchant.
- **Kupon Promosi & Ongkir (Admin Configurable):**
  - Admin/Owner bebas menentukan kupon potongan ongkir (mis. kupon Rp 5.000 dengan syarat min. belanja tertentu) yang dihitung dari margin laba.


## Profil risiko  (dikonfirmasi user: ya, 2026-11-11)
- Jenis proyek: web publik (PWA) + API
- Data yang disentuh: pribadi (nama, telepon, alamat), pembayaran
- Pengguna: publik, admin, kurir
- Dampak jika gagal: besar (uang dan pesanan nyata)
- **Tingkat keamanan:** ketat

## Stack
| Bagian | Teknologi | Versi (di blueprint / terbaru per 2026-11-11) | Alasan | Sumber alasan |
|---|---|---|---|---|
| Backend | NestJS (modular monolith, REST) | ^11.0.0 / **12.4.2** | Disepakati di prompt.md | prompt.md, blueprint |
| Bahasa | TypeScript | ^5.8.0 / **7.0.2** | Disepakati | prompt.md |
| Database | PostgreSQL | belum ditentukan | UUID, BIGINT, JSONB, exclusion constraint | blueprint README |
| ORM | Drizzle ORM + drizzle-kit | ^0.44.0 / 0.45.4; kit ^0.31.0 / 0.31.11 | Disepakati | blueprint |
| Validasi | zod | ^4.0.0 / 4.6.7 | Ada di blueprint | package.json blueprint |
| Frontend | Vue 3 + Vite, PWA, satu app untuk pelanggan, admin, kurir | vue 3.5.45 / vite 8.3.8 | Disepakati user 2026-11-11 | user |
| Deploy | VPS | TBD | | blueprint |

Versi terbaru diverifikasi lewat `npm view` pada 2026-11-11 (Node lokal v24.11.0). Blueprint menyematkan NestJS 11 dan TS 5, sedangkan
terbaru adalah NestJS 12 dan TS 7. **Keputusan user 2026-11-11: pakai versi blueprint (NestJS 11, TS 5); upgrade jadi tugas terpisah nanti.**

## Perintah penting (dari blueprint, belum terverifikasi)
- Jalankan: `npm run start:dev`
- Tes: belum ada
- Build: `npm run build`
- Lint: `npm run lint` (belum ada konfigurasi ESLint di ZIP)
- Migrasi awal: `npm run db:apply-initial` (psql, hanya ke DB development)

## Doktrin Desain & Visual Tokens (Dikunci & Didaftarkan: 2026-11-30)
- **Pendekatan:** **Mobile-first murni**. Dirancang khusus untuk layar `360px–430px` (`max-w-md mx-auto`); desktop hanya mengikuti sebagai kolom tengah terpusat tanpa layout desktop khusus.
- **Gaya Desain:** Mengadopsi pola aplikasi **Gojek / GoFood / Fore Coffee**: bersih, kartu membulat tenang, bottom navigation, bottom sheet (`vaul-vue`), dan **ritme datar (*flat rhythm*)** — hindari kotak di dalam kotak (*box soup*) maupun elemen dekoratif palsu (no fake barcode, no placeholder icon boxes berulang).
- **Jenis Aset Visual:** Aset berlisensi terbuka / buatan internal (`qris-logo.svg`, ikon `lucide-vue-next`); foto menu nyata bila tersedia di katalog, tanpa kotak placeholder ikon berulang di daftar pesanan/struk.
- **Tipografi:** **Plus Jakarta Sans** (`font-sans`, Google Fonts OFL, weights 400–800) untuk heading & body, `font-mono` untuk nomor pesanan & kode ambil 6-karakter, wajib `tabular-nums` untuk semua nominal rupiah, waktu, dan angka hitungan. Gunakan tanda kutip tipografi (`“ ”`) & elipsis (`…`) serta `text-wrap: balance` pada heading hero.
- **Palet Warna Baku:**
  - **Primary Forest Green:** `#0F3822` (hover `#174E31`)
  - **Canvas Background:** `#F3F7F4`
  - **Soft Sage Surface:** `#EAF1EC` / `#F0F5F2` (border `#D5E3D8` / `#E2ECE5`)
  - **Card Surface:** `#FFFFFF` (border `border-gray-200/80`, `shadow-2xs`)
  - **Warm Accent (soft badge):** `#FFE7D9` teks `#C75A1F`
  - **Status Semantik:** Hijau (`bg-emerald-50 text-[#0F3822]`), Amber (`bg-amber-50 text-amber-800`), Merah (`bg-rose-50 text-rose-700`), Biru (`bg-sky-50 text-sky-800`).
- **Token Bentuk & Target Sentuh:**
  - Kartu utama: `rounded-2xl` (16px)
  - Strip/sub-blok internal: `rounded-xl` (12px)
  - Tombol CTA utama, tombol aksi kartu, & segmented control: `rounded-full` (pill) dengan target sentuh `min-h-[44px]`.
- **Karakter Motion & Aksesibilitas:** Snappy `120–250ms`, **GPU-only** (`transform`, `opacity`, dan `scaleX` untuk progress bar), dilarang `transition: all` atau `transition-[width]`. Wajib menghormati `prefers-reduced-motion: reduce`, `:focus-visible` ring (`focus-visible:ring-2 focus-visible:ring-[#0F3822]`), dan atribut ARIA lengkap (`role="tablist"`, `role="tab"`, `aria-selected`).
- **Copywriting:** Nada santai, hangat, jelas, dan jujur (bahasa Indonesia sehari-hari — kerangka *Systematic UX Writing & Microcopy*).
- Catatan: Gojek/GoFood/Fore Coffee adalah referensi pihak ketiga. Yang ditiru adalah **pola UX dan ergonomi umum**. Logo, nama, ikon, dan aset aslinya tidak boleh dipakai.

## Rencana Pembagian Fase (Phase-Gating Plan)
- **Prerequisites:** ekstrak ZIP ke root; audit blueprint; keputusan versi stack; PostgreSQL development lokal; nilai TBD bisnis (daftar di bawah).
- **Fase 0 (Persiapan):** ekstrak ZIP, `npm install`, tanpa mengubah isi. (role-backend)
- **Fase 1 (Audit & Database):** audit schema vs SQL (role-inspektur, audit saja), lalu perbaikan (role-database) dan uji di DB bersih.
- **Fase 2 (Fondasi Backend):** bootstrap NestJS, config + validasi env, koneksi PG, modul Drizzle, validasi global, format respons/error, logging, `/api/v1`, health, CORS. (role-backend)
- **Fase 3 (Modul Catalog):** categories, products, variants, addon groups/options; CRUD, pagination, filter, ketersediaan, transaksi, tes, dokumentasi API. (role-backend; mungkin dipecah lagi karena >3 file)
- **Fase 4+ (Nanti, belum dimulai):** operations, pricing, checkout, orders, payments, deliveries, tracking, auth admin, lalu frontend Vue PWA (role-frontend) dan audit akhir.
- **Fitur Fundamental:** catalog, operations (jam buka), checkout guest dengan quote server-side dan idempotency, order + status history, tracking token, auth admin, CRUD admin 100% cermin skema.
- **Fitur Lanjutan:** promosi, integrasi payment gateway otomatis, notifikasi, reporting, tampilan kurir.

## Batasan & hal yang tidak boleh berubah
- Stack tidak diganti tanpa diskusi dengan user terlebih dahulu.
- Tanpa akun pelanggan atau buku alamat. Data pelanggan hanya berupa snapshot pesanan.
- Uang: BIGINT rupiah, tanpa float. Di TS pakai `bigint` dan serialisasi string.
- Harga, diskon, ongkir, dan total tidak pernah dipercaya dari frontend.
- Tanpa microservice, Redis, atau message broker tanpa kebutuhan terbukti.
- Constraint exclusion di `0000_initial.sql` dipertahankan; jangan edit migrasi yang sudah diterapkan (buat migrasi maju).
- Tidak menyentuh database production. Tanpa operasi DB destruktif.
- Frontend tidak dimulai sebelum fondasi dan catalog terverifikasi.
- Nilai bisnis belum final ditulis **TBD**, tidak boleh dikarang.

## TBD bisnis (dari blueprint)
Nama, alamat, dan koordinat kafe; batas zona serta tarif; jarak maksimum GoSend dan metode estimasi; minimum order, buffer persiapan,
horizon pemesanan; payment gateway dan metode; kebijakan refund, pembatalan, dan masa kedaluwarsa pembayaran; retensi data PII;
VPS (penyedia, ukuran, backup, monitoring, storage).

## Kondisi dasar (baseline)
- Tes/linter: belum ada. Kode belum diekstrak ke root. Temuan awal akan datang dari audit Fase 1.
