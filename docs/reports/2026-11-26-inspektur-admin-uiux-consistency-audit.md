# Laporan: role-inspektur — Audit Konsistensi UI/UX, Topbar, Formulir, & BottomSheet (Admin & Kurir vs App Pelanggan)

- **Tanggal:** 2026-11-26   **Cakupan:** 9 Halaman (`Admin*.vue`, `CourierView.vue`, `StaffLoginView.vue`) + 43 Sub-Komponen (`components/admin/`, `components/courier/`) = **52 berkas Vue**
- **Mode:** normal (*Audit-Only Mode* — 0 baris kode diubah)
- **Acuan Standar:**
  - **App Pelanggan Sangray:** `AppHeader.vue` (`bg-[#F3F7F4]/95`, `border-[#DFE7E1]`, ikon bulat `#E5ECE7`, primer `#0F3822`), `HomeView.vue` (`bg-[#F3F7F4]`), `BottomSheet.vue` (`vaul-vue`).
  - **Vercel Web Interface Guidelines** (v1.0.0, via `.agents/references/anti-ai-slop-ui.md`) & `docs/conventions.md`.

---

## Ringkasan Temuan

| Kategori Audit | Status | Jumlah Temuan | Prioritas |
|---|---|---:|---|
| 1. Keseragaman Topbar / Header (9 Halaman) | **Perlu Penyeragaman** | 4 variasi berbeda | **Tinggi (P1)** |
| 2. Token Warna Primer (`#0F3822` vs `#1B5E3B`) & Kanvas (`#F3F7F4` vs `#F7FAF8`) | **Ada Drift** | 5 file (`#1B5E3B`) + 1 view (`#F7FAF8`) | **Tinggi (P1)** |
| 3. Standarisasi `<BottomSheet>` (Anti `<DrawerRoot>` Mentah) | **Ada Sisa** | 4 drawer mentah | **Sedang (P1/P2)** |
| 4. A11y Focus (`outline-none` tanpa `ring`) & Media CLS (`<img>` tanpa dimensi) | **Ada Minor** | 2 input + 3 `<img>` | **Sedang (P2)** |
| 5. `transition-all` & `<div @click>` di 52 file | **Lulus 100%** | 0 temuan | — |

---

## 1. Matriks Perbandingan Topbar / Header (9 Halaman)

| Halaman | Lokasi | Latar & Border | Z-Index | Gaya Kiri | Catatan Drift vs App Pelanggan |
|---|---|---|---|---|---|
| **Acuan: App Pelanggan** (`AppHeader.vue`) | `L102-135` | `bg-[#F3F7F4]/95 border-[#DFE7E1]` | `z-40` | Ikon bulat `#E5ECE7` (`h-9 w-9`) + Judul + Subjudul | **Standar Kanonis** |
| `AdminOrdersView.vue` | `L76-80` | `bg-[#F3F7F4]/95 border-[#DFE7E1]/70` | `z-30` | Ikon bulat `#E5ECE7` + Judul | Paling selaras |
| `CourierView.vue` | `L66-70` | `bg-[#F3F7F4]/95 border-[#DFE7E1]/70` | `z-30` | Ikon bulat `#E5ECE7` + Judul | Paling selaras |
| `AdminView.vue` | `L172-176` | **`bg-[#F7FAF8]/95`** `border-gray-200/70` | `z-30` | Teks saja (tanpa ikon bulat) | **Drift warna latar & border** |
| `AdminMenuView.vue` | `L443-447` | `bg-[#F3F7F4]/95 border-gray-200/70` | `z-20` | Teks saja (`py-3.5`) | Border & z-index berbeda |
| `AdminAccountView.vue` | `L463-467` | `bg-[#F3F7F4]/95 border-gray-200/60` | `z-20` | Teks saja (`font-extrabold`) | Font weight & border berbeda |
| `AdminOrderDetailView.vue` | `L78-82` | `bg-[#F3F7F4]/95 border-[#DFE7E1]/70` | `z-30` | Tombol Kembali + Judul | Selaras warna, perlu komponen standar |
| `AdminProductFormView.vue` | `L551-555` | `bg-[#F3F7F4]/95 border-gray-200/70` | `z-20` | Tombol Kembali + Judul | Border & z-index berbeda |
| `AdminPromosView.vue` | `L107-111` | `bg-[#F3F7F4]/95 border-gray-200/70` | `z-30` | Tombol Kembali + Judul | Border berbeda |

**Rekomendasi:** Ekstrak 1 komponen bersama **`StaffPageHeader.vue`** (`bg-[#F3F7F4]/95 backdrop-blur-md border-b border-[#DFE7E1]`, `z-30`, `px-4 py-3`) dengan 2 mode kanonis:
- Mode `root` (Beranda, Pesanan, Menu, Akun, Kurir): ikon bulat `h-9 w-9 bg-[#E5ECE7] text-[#0F3822] border-[#D5E0D8]` + Judul `font-black` + Subjudul + slot kanan (Refresh/Tambah).
- Mode `subpage` (Detail Pesanan, Form Produk, Kelola Promo): tombol Kembali seragam + Judul + slot kanan.

---

## 2. Temuan Token Warna & Permukaan (*Design Drift*)

1. **Hijau Primer `#1B5E3B` (51 kemunculan) vs Kanonis `#0F3822` (574 kemunculan):**
   - [AccountShippingMethodsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountShippingMethodsSheet.vue)
   - [ShippingMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/ShippingMethodFormSheet.vue)
   - [AccountPaymentMethodsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountPaymentMethodsSheet.vue)
   - [PaymentMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/PaymentMethodFormSheet.vue)
   - *(Catatan: `DashboardRevenueChart.vue` menggunakan `#1B5E3B/45` secara sengaja sebagai warna bar non-aktif yang lebih terang dibanding bar aktif `#0F3822` — ini wajar untuk kontras grafik).*
2. **Kanvas Latar Halaman `AdminView.vue:147`:** Memakai `bg-[#F7FAF8]`, sedangkan seluruh App Pelanggan (`HomeView`, `NotificationsView`) dan 8 halaman Admin/Kurir lainnya memakai **`bg-[#F3F7F4]`**.

---

## 3. Temuan Formulir, Modal, & BottomSheet

1. **4 `<DrawerRoot>` Mentah di Luar Wrapper `<BottomSheet>` (melanggar `conventions.md:50`):**
   - [AdminMenuView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminMenuView.vue#L938) (Sheet Kategori) & [AdminMenuView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminMenuView.vue#L1250) (Sheet Hapus Produk)
   - [CourierCompleteSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/courier/CourierCompleteSheet.vue#L31)
   - [CourierWhatsAppSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/courier/CourierWhatsAppSheet.vue#L24)
2. **Input `focus:outline-none` Tanpa Pengganti `ring-` (2 lokasi — WCAG 2.1):**
   - [AdminMenuView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminMenuView.vue#L1019)
   - [ProductIdentitySection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/product-form/ProductIdentitySection.vue#L265)
3. **Tag `<img>` Tanpa `width`/`height` Eksplisit (3 lokasi — potensi CLS):**
   - [AdminOrderPaymentVerifySheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/orders/AdminOrderPaymentVerifySheet.vue#L141-L145)
   - [AdminPaymentProofLightbox.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/orders/AdminPaymentProofLightbox.vue#L53-L57)
   - [AdminOrderDetailBillingCard.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/orders/AdminOrderDetailBillingCard.vue#L123-L126)
4. **Label Form Tanpa `for`/`id`:** Pada input teks/angka di [ShippingMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/ShippingMethodFormSheet.vue) & [PaymentMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/PaymentMethodFormSheet.vue).

---

## 4. Usulan Peta Penyelarasan Bertahap (Phase-Gated untuk `role-frontend`)

Agar aman tanpa regresi, perbaikan disarankan dibagi menjadi **3 fase kecil**:
- **Fase U1 — Penyeragaman Topbar & Kanvas Latar:** Buat 1 komponen bersama `StaffPageHeader.vue` (100% serasi dengan `AppHeader.vue` pelanggan: `bg-[#F3F7F4]/95`, `border-[#DFE7E1]`, ikon bulat `#E5ECE7`), terapkan ke 8 halaman Admin & Kurir, dan samakan kanvas `AdminView.vue` ke `bg-[#F3F7F4]`.
- **Fase U2 — Penyelarasan Token Warna `#0F3822` & A11y Form:** Samakan `#1B5E3B` → `#0F3822` + tambah `<label for>` di 4 sheet Metode Pengiriman/Pembayaran, perbaiki `focus-visible:ring-2` pada 2 input slug, dan tambahkan dimensi `width`/`height` pada 3 `<img>` bukti bayar.
- **Fase U3 — Migrasi 4 `<DrawerRoot>` Mentah ke `<BottomSheet>`:** Migrasikan 2 drawer di `AdminMenuView.vue` + `CourierCompleteSheet.vue` + `CourierWhatsAppSheet.vue` ke `<BottomSheet>` standar.
