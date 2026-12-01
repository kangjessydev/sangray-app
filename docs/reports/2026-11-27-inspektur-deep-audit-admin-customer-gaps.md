# Laporan Audit Mendalam (5 Pilar) — Kesenjangan Admin, Kontrak Dinamis, State, & UI/UX Mobile

- **Peran:** `role-inspektur` / `role-asisten` (Mode Audit Saja — Read-Only)
- **Tanggal:** 2026-11-27
- **Cakupan:** Backend (`src/modules/*`, `src/common/*`) & Frontend (`frontend/src/*`: Admin, Kurir, & Pelanggan)

---

## Ringkasan Eksekutif
Ditemukan **11 temuan konkret berbasis kode (`file:baris`)** yang terbagi menjadi **3 Kritis**, **5 Penting**, dan **3 Poles**.

---

## A. Temuan KRITIS (Mematahkan Alur Nyata Pelanggan / Admin)

### [A1] Validasi Promo & Pricing Masih Hardcode Enum Lama (Penyebab Error Gambar 4)
- **Bukti:**
  - `src/modules/promotions/promotions.dto.ts:19, 28, 29, 41, 62, 65`: masih memakai `z.enum(['cafe_courier', 'gosend_estimate'])` dan `z.enum(['cash', 'bank_transfer', 'gopay_qris'])`.
  - `src/modules/pricing/pricing.dto.ts:51`: `deliveryType: z.enum(['cafe_courier', 'gosend_estimate'])`.
  - `src/modules/orders/orders.dto.ts:107`: pesan error menyebut literal `'cafe_courier' atau 'gosend_estimate'`.
- **Dampak:** Begitu Admin membuat metode pengiriman/pembayaran baru dengan kode dinamis (mis. `kurir_kafe`, `qris_sangray`), evaluasi promo di Checkout langsung gagal dengan error Zod mentah: `Validasi input gagal: deliveryType: Invalid option: expected one of "cafe_courier"|"gosend_estimate"`.
- **Solusi:** Ubah DTO promo & pricing agar menerima kode metode dinamis (`z.string().trim().min(1).max(50)`), perbarui `promotions.helper.ts`, dan bersihkan pesan error di `orders.dto.ts`.

### [A2] Keranjang Belanja (`cartStore`) Tidak Disimpan ke `localStorage`
- **Bukti:** `frontend/src/stores/cart.ts:73` hanya memakai `const items = ref<CartItem[]>([]);` di memori RAM (berbeda dengan `guestProfile.ts`, `location.ts`, dan `notifications.ts` yang sudah memakai `localStorage`).
- **Dampak:** Setiap kali pelanggan menekan **Refresh (F5)** di halaman Checkout/Menu, keranjang langsung kosong `[]` dan `CheckoutView.vue:221` melempar pelanggan balik ke `/menu`.
- **Solusi:** Tambahkan persistensi `localStorage` (`sangray_cart_items_v1`) dengan serialisasi aman `BigInt` → string dan re-hidrasi otomatis lewat `sanitizeCartItem()`.

### [A3] Pengaturan "Jadwalkan Waktu" (Hari & Slot Jam) Hardcoded & Putus dari `shipping_methods`
- **Bukti:** `src/modules/operations/operations.module.ts:545-700`:
  - Mem-hardcode **4 hari ke depan** (*Hari Ini, Besok, Lusa, H+3*) dan slot per-1 jam (`h = startHour..endHour`).
  - Membaca `deliveryOperations.isCafeCourierOnline` / `isGoSendEnabled` (konfigurasi lama), **bukan** dari tabel `shipping_methods` aktif di PostgreSQL.
  - Tidak ada kontrol Admin untuk: (a) mengaktifkan/menonaktifkan fitur *Jadwalkan Waktu*, (b) mengatur **maksimal hari ke depan** (mis. 0 = hanya Hari Ini, 1 = Hari Ini + Besok, dst.), dan (c) mengatur interval/jam slot kirim.
- **Solusi:** Tambah konfigurasi *Pesanan Terjadwal* (`allowScheduledOrders: boolean`, `scheduledMaxDaysAhead: 0..7`, `slotIntervalMinutes: 30|60`) di `store_operations` + UI pengaturannya di Profil Admin (`AccountWeeklyScheduleSheet` atau sheet khusus), serta sinkronkan `getDeliverySlots()` dengan jam aktif `shipping_methods` di PostgreSQL.

---

## B. Temuan PENTING (Logika UX & Konsistensi Data)

### [B1] Voucher Belum Memenuhi Syarat Masih Tampil di Atas & Bisa Diklik
- **Bukti:** `frontend/src/components/checkout/CheckoutPromoSheet.vue:76-119` & `frontend/src/composables/useCheckoutPromosAndExitIntent.ts:105-109`.
- **Fakta:** Voucher nonaktif/hangus/kuota habis sudah otomatis tersaring oleh `isPromoCurrentlyUsable()`, **tetapi** voucher yang belum memenuhi `minSubtotal` masih bercampur di atas dan tombolnya **tidak `disabled`** (bisa diklik lalu memicu error).
- **Solusi:** Urutkan voucher **siap pakai di paling atas**, taruh voucher belum memenuhi syarat di bawah dengan `:disabled="true"` + badge *"Tambah Rp X lagi"*.

### [B2] Pesan Error Zod Teknis Bocor Mentah ke Layar Pelanggan
- **Bukti:** `src/common/http.common.ts:34` mengembalikan `Validasi input gagal: ${detailedSummary}` dengan nama field teknis (`deliveryType`, `paymentMethodCode`, `expected one of ...`).
- **Solusi:** Sanitasi pesan error di UI Checkout/Promo agar pelanggan melihat bahasa manusiawi bila terjadi error validasi teknis, sekaligus menjaga detail field tetap rapi di respons API.

### [B3] Form "Ambil Sendiri" Masih Menampilkan 4 Opsi Mode Ongkos Kirim & Penjelas Estimasi
- **Bukti:** `frontend/src/components/admin/account/ShippingMethodFormSheet.vue:407-433` (4 kartu *Mode Ongkos Kirim* tetap muncul saat `fulfillmentKind === 'pickup'`).
- **Solusi:** Sembunyikan blok *Mode Ongkos Kirim* saat `pickup` (otomatis `free` / Rp 0) dan tambahkan teks penjelas 1 baris pada *Estimasi Penyiapan Pesanan* (plus pilihan apakah di Checkout memakai angka pickup atau `max(prepTime produk)`).

### [B4] Pemilih Target Kurir & Pembayaran di Form Promo Admin Masih Hardcoded
- **Bukti:** `frontend/src/components/admin/promos/AdminPromoFormSheet.vue:129, 224, 329` masih mengasumsikan `gopay_qris` / enum lama.
- **Solusi:** Muat daftar metode pengiriman & pembayaran dinamis dari API di `AdminPromoFormSheet.vue` agar Admin bisa menargetkan promo ke metode baru yang dibuat sendiri.

### [B5] Estimasi Pickup di Checkout Masih Membaca `deliveryOps.pickupPrepMinutes` Lama
- **Bukti:** `frontend/src/components/checkout/CheckoutFulfillmentSection.vue:170` membaca `deliveryOps.pickupPrepMinutes` (dari `localStorage`/setting lama) alih-alih `operatingHours.prepMinutes` dari metode `pickup` di `shipping_methods`.
- **Solusi:** Baca `prepMinutes` langsung dari `publicShippingMethods` (`fulfillmentKind === 'pickup'`).

---

## C. Temuan POLES (UI/UX Mobile-First Sisi Pelanggan)

### [C1] 24 Ikon Sisi Pelanggan Masih Memakai Kelas Tailwind v4 `h-4.5 w-4.5` (Tidak Ter-Compile di Tailwind v3.4.17)
- **Bukti:** Ditemukan di 8 file pelanggan:
  - `AccountView.vue` (10 ikon), `ProfileQuickDrawer.vue` (4 ikon), `AppHeader.vue` (2 ikon: logo kopi & lonceng notifikasi!), `CheckoutFulfillmentSection.vue` (2 ikon), `AddressMapSheet.vue` (2 ikon), `VoucherDetailSheet.vue` (1 ikon), `ShareMenuDrawer.vue` (1 ikon), `MenuFilterDrawer.vue` (1 ikon).
- **Dampak:** Di Tailwind v3.4.17, kelas `h-4.5 w-4.5` tidak menghasilkan CSS width/height (ikon kembali ke ukuran default SVG `24px` yang terlalu besar/tidak seragam).
- **Solusi:** Ganti seluruh 24 titik ke `h-[18px] w-[18px]` atau `h-5 w-5` (valid Tailwind v3).

### [C2] 1 Input `type="number"` Native Tersisa di Sisi Pelanggan (Nominal Uang Tunai COD)
- **Bukti:** `frontend/src/components/checkout/CheckoutPaymentSummarySection.vue:150` masih memakai `type="number"` (ada panah spinner native & tanpa titik ribuan `.`).
- **Solusi:** Ganti dengan komponen `NumericField.vue` (`prefix="Rp"`, titik ribuan otomatis `50.000`).

### [C3] Teks Alamat & Cabang Hardcoded di Checkout Pickup
- **Bukti:** `CheckoutFulfillmentSection.vue:111, 170` & `CheckoutView.vue:352` masih mem-hardcode `'Ambil di Sangray Soreang'` dan `'Jl. Sukaramai No. 111, Cingcin, Soreang'` padahal Admin sudah punya pengaturan *Profil Usaha* (`businessProfile`).
- **Solusi:** Ambil nama cabang & alamat outlet dari `businessProfile` (fallback ke teks default hanya bila kosong).
