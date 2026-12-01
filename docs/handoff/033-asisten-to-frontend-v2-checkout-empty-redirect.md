# Brief Handoff: Auto-Redirect ke `/v2/menu` Saat Keranjang Checkout Kosong

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-17
- **Status:** `open`
- **Prioritas:** Normal (permintaan langsung user)

## Ruang Lingkup Perubahan (`frontend/src/views/CheckoutV2View.vue`)
1. Tambahkan mekanisme redirect otomatis ke `/v2/menu` menggunakan `router.replace('/v2/menu')` apabila `cartStore.items.length === 0`:
   - Saat halaman checkout pertama kali dimuat (`onMounted`) dalam kondisi keranjang kosong.
   - Saat isi keranjang menjadi kosong ketika user menghapus/mengurangi item terakhir di halaman checkout (`watch(() => cartStore.items.length, ...)`).
2. **Penjaga Wajib (Anti-Bentrok Pasca-Checkout):**
   - Tambahkan flag `hasSubmittedOrder` (set `true` sebelum `cartStore.clearCart()` di `handleSubmitCheckout()`).
   - Jangan lakukan redirect ke `/v2/menu` apabila `submitting.value` atau `hasSubmittedOrder.value` bernilai `true`, agar alur sukses checkout menuju `/v2/pembayaran/:id` atau `/v2/tracking/:id` tidak pernah terganggu.
3. Opsional: tampilkan toast singkat (mis. `toastStore` jika tersedia, atau cukup `router.replace('/v2/menu')` secara halus tanpa spam jika user baru saja menghapus item dengan toast undo yang sudah ada).

## Batasan
- Hanya ubah `frontend/src/views/CheckoutV2View.vue`.
- Jangan sentuh `src/`, `Admin*`, maupun `CourierV2View.vue`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
