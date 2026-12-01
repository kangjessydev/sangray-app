# Konvensi Proyek & Panduan Stack

_Disintesis oleh `role-asisten` dari `.agents/references/backend-architecture-best-practices.md` (Layered/Vertical Slice, Supabase Postgres Best Practices, OWASP API Top 10) dan blueprint._
_Terakhir diverifikasi: 2026-11-11 | Stack: NestJS ^11 + Vue 3 + PostgreSQL + Drizzle_

## 1. Stack & Versi (dikunci sesuai ADR-004)
- Backend: NestJS ^11.0.0, TypeScript ^5.8.0, Node LTS
- ORM: drizzle-orm ^0.44.0, drizzle-kit ^0.31.0, driver `pg` ^8.16
- Validasi: zod ^4 | Database: PostgreSQL
- Frontend (nanti): Vue 3 + Vite, PWA, Tailwind atau CSS biasa (diputuskan di Fase frontend)
- Terbaru per 2026-11-11 (hanya info, JANGAN dipakai tanpa izin): NestJS 12.4.2, TS 7.0.2

## 2. Struktur & Layering (setara Laravel)
Satu folder per fitur di `src/modules/<fitur>/` (sudah sesuai blueprint). Isi tiap modul:

| Layer | File | Setara Laravel | Aturan |
|---|---|---|---|
| Controller | `*.controller.ts` | Controller + Route | Hanya terima request, panggil service. Dilarang ada query atau logika bisnis. |
| DTO | `dto/*.ts` (zod) | FormRequest | Semua input divalidasi di sini. |
| Service | `*.service.ts` | Service/Action | 100% logika bisnis dan transaksi. |
| Repository | `*.repository.ts` | Eloquent | Satu-satunya tempat query Drizzle. Hanya dibuat bila query kompleks; tidak ada abstraksi generik. |
| Schema | `src/database/schema.ts` | Migration + Model | Satu sumber kebenaran tabel. |

Kode bersama di `src/common/` hanya jika dipakai >2 modul.

## 3. Prinsip dalam Sintaks Stack

### A. Validasi & Keamanan
- Validasi: zod di DTO; pipe validasi global menolak field tak dikenal.
- Uang: `bigint` di TS, string di JSON. Dilarang `Number()` atas kolom BIGINT, dilarang float.
- Query: hanya lewat Drizzle atau `sql` template (terparameter). Dilarang string-concat SQL.
- Rahasia: hanya dari environment, divalidasi saat boot (app gagal start jika kurang). `.env` tidak masuk git.
- IDOR: endpoint publik tidak pernah menerima ID urut. Tracking pakai token acak (disimpan hash-nya). Endpoint admin dijaga guard.
- Rate limit: wajib di login admin dan checkout (`@nestjs/throttler`, tambah dependensi hanya dengan izin user).

### B. Database
- Hindari N+1: ambil relasi dengan satu query.
  ```ts
  db.query.products.findMany({ with: { variants: true, addonGroups: { with: { options: true } } } })
  ```
- Pagination: `page`, `limit` (maks 100) untuk katalog/admin. Untuk daftar yang terus tumbuh (pesanan) pakai cursor.
- Kolom wajib tiap tabel: `id` UUID, `created_at`, `updated_at` (TIMESTAMPTZ).
- Migrasi: jangan edit migrasi yang sudah diterapkan. Buat migrasi maju. Cek SQL hasil `drizzle-kit generate` agar tidak menghapus constraint exclusion kustom.

### C. Frontend (Mobile-First & Token Baku Sangray)
- **Token Visual Baku:** Primary Forest Green `#0F3822` (hover `#174E31`), Canvas `#F3F7F4`, Soft Sage `#EAF1EC`/`#F0F5F2` (border `#D5E3D8`/`#E2ECE5`), Kartu Putih `#FFFFFF` `rounded-2xl` (`16px`) `border-gray-200/80` `shadow-2xs`, strip internal `rounded-xl` (`12px`), tombol CTA utama & segmented tab `rounded-full` dengan `h-10`–`h-12` / `min-h-[44px]`. **Pembedaan Chip Inline:** tombol sekunder inline & stepper (`Ubah`, `Ubah Pin`, `Catatan`, `−/+`, `+` mini, `Pakai`/`Lepas`) wajib menjaga tinggi visual ramping **`28–32px` (`h-7`–`h-8`)** dengan perluasan area sentuh transparan (`relative` + `after:-inset-2`) bila perlu — **dilarang** membesarkan fisik pill kecil ke `44px`. **Dilarang** memasang `divide-y` pada induk yang anak langsungnya memiliki `rounded-*` atau `border`, **dilarang** memakai `ring-1` luar pada status aktif/terpilih (*Anti-Zoomed Illusion* — gunakan `ring-1 ring-inset`, border tunggal `1px`, atau permukaan solid/elevated), **dilarang** menumpuk `border-[#0F3822] + ring-1` pada banyak baris pilihan di dalam Bottom Sheet, serta setiap kontainer `overflow-y-auto` / `overflow-x-auto` yang membungkus kontrol ber-ring/shadow wajib diberi ruang napas 4 sisi (`p-1.5 -m-1.5`, aman terhadap `pb-0`/footer/`p-0`). Tipografi `Plus Jakarta Sans` + `font-mono` untuk nomor/kode pesanan. Terapkan *flat rhythm* (tanpa *box soup* & tanpa elemen dekoratif palsu), **Anti *Middot Soup*** (dilarang menggabung 2–3 info dengan `•`; gunakan baris key-value, tumpukan 2 baris, atau spasi `gap-2` + kontras bobot), serta **Single Close Control** pada modal preview (hanya 1 tombol `×` `44×44px` kanan atas + backdrop + `Esc`, tanpa tombol `Tutup` ganda di bawah).
- **Semantik, A11y & Animasi:** Tombol = `<button>`, link = `<a>`/`<RouterLink>`. Tab memakai `role="tablist"`/`role="tab"`/`aria-selected`. Wajib `:focus-visible` (`focus-visible:ring-2 focus-visible:ring-[#0F3822]`), `aria-hidden="true"` pada ikon dekoratif. Animasi hanya `transform` (termasuk `scaleX` pada progress track) dan `opacity` (`120–250ms`), dilarang `transition: all` atau `transition-[width]`, serta wajib patuh `prefers-reduced-motion`.
- **Gambar & Layout:** Gambar wajib `width`/`height` eksplisit dan `loading="lazy"` di bawah lipatan. Angka uang, hitungan, & jam wajib `tabular-nums`. Target sentuh `>= 44px` untuk CTA/baris/tab navigasi (sedangkan chip inline tetap `28–32px` secara visual). Layout dirancang di lebar `360–430px` (`max-w-md mx-auto`) tanpa horizontal overflow.
- Form admin cermin 100% kolom skema (Schema Mirroring).
- **Standarisasi Komponen Interaktif & Gestur (Anti-Reinventing the Wheel):** Dilarang membuat komponen interaktif dasar (seperti Bottom Sheet, Drawer, Dialog Modal, Swipe Gesture) secara custom native CSS hack dari nol. Wajib menggunakan pustaka standar industri teruji (`vaul-vue` / Radix) untuk menjamin konsistensi visual, animasi fisika pegas, aksesibilitas A11y, dan gestur tarik/drag alami (*drag-to-dismiss*) yang seragam di seluruh aplikasi.
- **Batas Ukuran File & Dekomposisi Mandiri (Anti God-View):** Targetkan setiap halaman (`views/*.vue`) tetap ringkas (<= 600–700 baris sebagai *orchestrator*). Jika sebuah halaman mulai tumbuh atau memiliki blok modal/bottom-sheet/section form mandiri, **wajib dipecah** ke sub-komponen domain (`components/v2/<domain>/`) dan logika/state ke `utils/` atau `composables/`. Khusus bridge/state `DEV Preview`, wajib diekstrak ke composable terpisah (`composables/use*DevPreview.ts`) — dilarang menimbun puluhan `computed` preview langsung di dalam `views/*.vue`. Gunakan *lazy loading* rute (`() => import(...)`) pada router untuk memisahkan bundle Customer vs Admin/Kurir.

## 4. Cuplikan Baku (Golden Sample): alur Catalog
```ts
// dto/create-category.dto.ts
export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(100),
  slug: z.string().regex(/^[a-z0-9-]+$/),
}).strict();
export type CreateCategoryDto = z.infer<typeof createCategorySchema>;

// categories.controller.ts: tanpa logika
@Post()
create(@Body(new ZodPipe(createCategorySchema)) dto: CreateCategoryDto) {
  return this.service.create(dto);
}

// categories.service.ts: logika bisnis
async create(dto: CreateCategoryDto) {
  const [row] = await this.db.insert(categories).values(dto).returning();
  return row;
}

// serialisasi uang: bigint -> string
const toMoney = (v: bigint) => v.toString();
```
(`ZodPipe` dibuat peran backend di `src/common/`. Contoh ini acuan pola, bukan kode final.)
