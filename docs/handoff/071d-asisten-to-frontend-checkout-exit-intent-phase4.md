# Brief Handoff: Fase 4 — Modal *Exit-Intent* Countdown Ala ShopeeFood (`CheckoutV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-20
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 4 / Terakhir dari Sistem Promo & Diskon V2)

## Ruang Lingkup Perubahan (`frontend/src/views/CheckoutV2View.vue`)
1. **Deteksi Batal Checkout (`onBackClick` & `onBeforeRouteLeave`):**
   - Ambil promo `exit_intent` aktif pertama dari `v2Promos` (`promoType === 'exit_intent' && isActive`).
   - Cek syarat tampil:
     - Ada promo `exit_intent` aktif dan `cartStore.subtotal >= BigInt(exitPromo.minSubtotal)`.
     - Belum diklaim (`!exitIntentClaimed`), belum pernah tampil pada sesi/hari ini (`sessionStorage.getItem('sangray_v2_exit_intent_shown') !== '1'`), dan bukan sedang dalam proses/selesai submit order (`!submitting && !hasSubmittedOrder`).
     - *(Tetap muncul meskipun user sudah memakai kode voucher lain, sesuai keputusan bisnis user).*
   - Saat user mengetuk tombol **Kembali (`<ArrowLeft />`)** di header Checkout **atau** menekan Back browser (`onBeforeRouteLeave`), tahan navigasi sementara, set `sessionStorage.setItem('sangray_v2_exit_intent_shown', '1')`, simpan `pendingExitTo`, lalu buka **Modal *Exit-Intent* (`isExitIntentModalOpen`)** dan mulai countdown (`exitPromo.countdownSeconds || 300` detik).
2. **Tampilan Modal *Exit-Intent* Ala ShopeeFood (`rounded-3xl`, gaya V2):**
   - Badge countdown waktu terbatas (`tabular-nums`, mis. `Berakhir dalam 04:59` dengan ikon `<Clock />`).
   - Judul & nominal potongan ekstra yang jelas (mis. `Tunggu! Ambil Ekstra Potongan Rp 3.000` atau `exitPromo.title` + deskripsi).
   - 2 tombol aksi jelas:
     - **Primary (`#0F3822`):** **`Ambil Diskon & Lanjut Checkout`** → set `exitIntentClaimed = true` (otomatis terhitung di `evaluateCheckoutPromos` & tampil baris `Diskon Ekstra (Exit-Intent)` di Rincian Pembayaran) lalu tutup modal dan tetap di halaman Checkout.
     - **Secondary / Outline:** **`Tetap Keluar`** → tutup modal dan lanjutkan navigasi keluar (`router.back()` / `router.push(pendingExitTo)`).
3. **Timer Masa Berlaku Diskon *Exit-Intent*:**
   - Bila `exitIntentClaimed === true`, tampilkan pill/baris timer kecil yang masih berjalan di Rincian Pembayaran (`Ekstra Hemat • 04:42`), dan bila timer habis (`00:00`), otomatis nonaktifkan `exitIntentClaimed = false` dengan toast info singkat.

## Batasan
- Hanya ubah `frontend/src/views/CheckoutV2View.vue`.
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
