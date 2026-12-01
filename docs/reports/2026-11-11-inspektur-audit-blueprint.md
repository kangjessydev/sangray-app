# Laporan Audit: role-inspektur — Audit Menyeluruh Blueprint Awal

- **Tanggal:** 2026-11-11
- **Brief/Handoff Terkait:** `docs/handoff/002-asisten-to-inspektur.md`
- **Mode:** audit-only (Hanya Membaca — Dilarang Mengubah Kode)
- **Status Kelayakan Produksi:** **PERLU PERBAIKAN KRITIS SEBELUM RUNTIME**

---

## 1. Ringkasan Eksekutif
Audit menyeluruh telah dilakukan terhadap seluruh berkas blueprint (`README.md`, `IMPLEMENTATION_NOTES.md`, `package.json`, `tsconfig.json`, `drizzle.config.ts`, `src/main.ts`, `src/app.module.ts`, `src/database/schema.ts`, dan `src/database/migrations/0000_initial.sql`).

Meskipun rancangan arsitektur data (PostgreSQL types, BigInt, exclusion constraints) sangat komprehensif, ditemukan **2 masalah fatal (Showstopper Crash)** pada bootstrap aplikasi NestJS dan skrip npm, serta beberapa ketidaksinkronan antara Drizzle ORM schema dengan SQL migration.

---

## 2. Temuan Kritis & Analisis Masalah

### [CRITICAL] 1. Fatal Runtime Crash: `class-validator` Tidak Ada di Dependensi
- **Lokasi:** `src/main.ts:11` dan `package.json:27`
- **Kode:**
  ```ts
  // src/main.ts:11
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  ```
- **Bukti Uji:** Eksekusi runtime `node dist/src/main.js` langsung berhenti (exit code 1) dengan pesan:
  `ERROR [PackageLoader] The "class-validator" package is missing. Please, make sure to install it to take advantage of ValidationPipe.`
- **Penyebab:** Blueprint memilih `zod` (`package.json:27`), namun bootstrap NestJS menggunakan `ValidationPipe` bawaan `@nestjs/common` yang mewajibkan paket `class-validator` dan `class-transformer`.
- **Rekomendasi:** Ganti `ValidationPipe` bawaan dengan `ZodValidationPipe` kustom di `src/common/pipes/zod-validation.pipe.ts` sesuai standar `docs/conventions.md`.

---

### [HIGH] 2. Script `start:prod` Gagal (`MODULE_NOT_FOUND`)
- **Lokasi:** `package.json:9` dan `tsconfig.json:11`
- **Kode:**
  ```json
  "start:prod": "node dist/main.js"
  ```
- **Bukti Uji:** Hasil kompilasi `nest build` menghasilkan struktur:
  `dist/src/main.js` dan `dist/drizzle.config.js`.
  Perintah `node dist/main.js` menghasilkan error:
  `Error: Cannot find module '.../dist/main.js'`
- **Penyebab:** Berkas `drizzle.config.ts` berada di root proyek sehingga TypeScript menganggap root folder sebagai `rootDir`, mendistribusikan `src/` ke dalam `dist/src/`.
- **Rekomendasi:** Tambahkan `"rootDir": "./src"` di `tsconfig.json` atau perbarui script menjadi `"start:prod": "node dist/src/main.js"`, serta kecualikan `drizzle.config.ts` dari build app.

---

### [HIGH] 3. Skrip `npm run lint` Rusak
- **Lokasi:** `package.json:10`
- **Kode:**
  ```json
  "lint": "eslint \"src/**/*.ts\""
  ```
- **Bukti Uji:** Eksekusi `npm run lint` menghasilkan: `sh: 1: eslint: not found` (exit code 127).
- **Penyebab:** Paket `eslint` tidak terdaftar di `devDependencies` `package.json`.
- **Rekomendasi:** Pasang `eslint` dan `@typescript-eslint` atau perbaiki konfigurasi linting.

---

### [HIGH] 4. Drizzle Kit Snapshot Belum Terinisialisasi (`_journal.json` Kosong)
- **Lokasi:** `src/database/migrations/meta/_journal.json`
- **Bukti:** Berkas `_journal.json` bernilai `{"version":"7","dialect":"postgresql","entries":[]}`.
- **Dampak:** Karena `0000_initial.sql` ditulis secara manual, Drizzle Kit tidak mengenali bahwa migrasi awal sudah ada. Jika developer menjalankan `drizzle-kit generate` atau `drizzle-kit migrate`, Drizzle Kit akan mencoba membuat migrasi penuh dari awal atau mengalami konflik tabel.
- **Rekomendasi:** Terapkan migrasi awal via `psql` (`npm run db:apply-initial`), lalu sinkronkan snapshot Drizzle Kit.

---

### [HIGH] 5. Perangkap Serialisasi BigInt pada JSON Response
- **Lokasi:** `src/database/schema.ts` (pada seluruh kolom harga dan rupiah)
- **Kode:** `bigint('price', { mode: 'bigint' })`
- **Dampak:** Node.js V8 tidak mendukung serialisasi native `BigInt` melalui `JSON.stringify()`. Jika objek Drizzle dikembalikan langsung oleh Controller NestJS, aplikasi akan melempar: `TypeError: Do not know how to serialize a BigInt`.
- **Rekomendasi:** Wajib membuat Global Interceptor di `src/common/interceptors/bigint-serializer.interceptor.ts` yang mengonversi tipe `bigint` menjadi string sebelum dikirimkan ke client.

---

### [MEDIUM] 6. Ketidaksinkronan Skema Drizzle (`schema.ts`) vs Migrasi SQL (`0000_initial.sql`)

| Tabel | Fitur di `0000_initial.sql` | Status di `src/database/schema.ts` | Tingkat Dampak |
| :--- | :--- | :--- | :--- |
| `pickup_slot_rules` | `CREATE UNIQUE INDEX pickup_slot_rules_one_active_uq ON pickup_slot_rules(is_active) WHERE is_active;` | **HILANG / BELUM DIDEFINISIKAN** | Medium (Integritas aturan pickup aktif) |
| `idempotency_keys` | `CREATE INDEX idempotency_keys_expires_idx ON idempotency_keys(expires_at);` | **HILANG / BELUM DIDEFINISIKAN** | Medium (Performa cron pembersihan key) |
| `orders` | `CHECK (straight_line_distance_m >= 0)` & `CHECK (estimated_road_distance_m >= 0)` | **HILANG** di array check constraints Drizzle | Rendah |
| `delivery_pricing_rules` | `CHECK (max_distance_m IS NULL OR max_distance_m > 0)` | **HILANG** di check constraints Drizzle | Rendah |
| `promotions` | `CHECK (maximum_discount >= 0)` & `CHECK (maximum_delivery_subsidy >= 0)` | **HILANG** di check constraints Drizzle | Rendah |
| `delivery_zones` | `CONSTRAINT delivery_zones_no_overlap EXCLUDE USING gist ...` | Tidak didukung native oleh Drizzle TypeScript | **Tinggi (Resiko jika migrasi di-generate otomatis)** |
| `delivery_pricing_rules` | `CONSTRAINT delivery_pricing_rules_no_period_overlap EXCLUDE USING gist ...` | Tidak didukung native oleh Drizzle TypeScript | **Tinggi (Resiko jika migrasi di-generate otomatis)** |

---

### [MEDIUM] 7. Modul Database Belum Diimplementasikan
- **Lokasi:** `src/app.module.ts:1-7`
- **Temuan:** Berkas `src/database/database.module.ts` yang dicantumkan pada struktur `README.md` belum dibuat di dalam blueprint. `AppModule` belum menghubungkan NestJS ke PostgreSQL.

---

## 3. Matriks Keputusan Bisnis (TBD Status)
Parameter bisnis berikut belum ditentukan dan ditandai sebagai TBD:
1. Koordinat pasti latitude/longitude dan alamat kafe Sangray.
2. Radius pengiriman kurir kafe (default blueprint: 3.000 meter).
3. Batas jarak maksimum pengiriman estimasi GoSend.
4. Jam operasional harian kafe (`business_hours`).
5. Akun penyedia Payment Gateway (Midtrans/Xendit/Doku) dan secret keys.
6. Minimum order dan buffer waktu persiapan pickup (menit).

---

## 4. Rekomendasi Rencana Aksi (Action Plan)

1. **Ke `role-database`:**
   - Tambahkan partial unique index `pickup_slot_rules_one_active_uq` dan index `idempotency_keys_expires_idx` ke dalam `src/database/schema.ts`.
   - Lengkapi CHECK constraints yang hilang pada `schema.ts`.
   - Siapkan skrip penerapan migrasi database development (`0000_initial.sql`).
2. **Ke `role-backend`:**
   - Perbaiki `src/main.ts` dengan mengganti `ValidationPipe` menjadi `ZodValidationPipe`.
   - Pasang Global Interceptor untuk serialisasi `BigInt`.
   - Konfigurasi `tsconfig.json` dan `package.json` agar `start:prod` dan `lint` berjalan sempurna.
   - Buat `DatabaseModule` dan integrasikan Drizzle provider ke `AppModule`.
