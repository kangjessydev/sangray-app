# Glosarium Istilah Proyek

Daftar istilah baku domain bisnis proyek agar AI dan User memiliki bahasa yang selaras.

| Istilah | Arti / Definisi | Catatan |
|---|---|---|
| Admin (`admin_users`) | Pengelola kafe dengan role `owner`, `manager`, atau `staff` | Memiliki akun login |
| Guest / Customer | Pelanggan pemesan tanpa akun (Guest Checkout) | Data disimpan sebagai snapshot di `orders` |
| Courier (`couriers`) | Kurir internal kafe untuk pengiriman radius <= 3 km (`cafe_courier`) | - |
| GoSend Estimate (`gosend_estimate`) | Estimasi ongkir di luar radius kurir kafe (tanpa integrasi API langsung) | Dihitung dari `delivery_pricing_rules` |
| Variant (`product_variants`) | Variasi tunggal produk (misal: Hot/Iced, Regular/Large) dengan `price_adjustment` | - |
| Addon (`product_addon_groups` / `options`) | Tambahan opsional/wajib pada produk dengan aturan `min_selections` & `max_selections` | - |
| Snapshot | Salinan nama/harga/alamat pada saat checkout agar histori pesanan tidak berubah jika master produk diedit | Wajib di `orders`, `order_items`, `order_item_addons`, `deliveries` |
| Access Token Hash (`access_token_hash`) | Hash kriptografis dari token pelacakan pesanan guest (`/tracking/:token`) | Token asli hanya diberikan 1x saat checkout |
| Idempotency Key (`idempotency_keys`) | Kunci unik per `scope` + `key` untuk mencegah duplikasi pesanan saat request diulang | - |

---

## Kamus Istilah Kanonis Order & Food-Delivery V2

Kunci/enum/kode menggunakan Bahasa Inggris baku; label UI menggunakan Bahasa Indonesia food-delivery yang seragam (**dilarang membedakan racikan/seduhan vs masakan**).

| Kunci / Enum Kanonis | Label UI Resmi (Bahasa Indonesia) | Step / Catatan & Larangan |
|---|---|---|
| `order` | **Pesanan** | **Dilarang** pakai `Orderan` atau `Transaksi` untuk objek order |
| `awaiting_payment` (belum kirim bukti) | **Menunggu Pembayaran** | `step: 0` (belum ada `paymentSubmittedAt` / `paymentProofUrl` / record valid di `sangray_v2_payment_proofs`) |
| `awaiting_payment` (sudah kirim bukti / `hasSubmittedPaymentProof`) | **Menunggu Verifikasi Kasir** | `step: 1` (sudah kirim konfirmasi/bukti bayar, menunggu verifikasi kasir) |
| `placed` | **Pesanan Masuk** | `step: 1` |
| `confirmed` | **Dikonfirmasi** | `step: 1` |
| `preparing` | **Sedang Disiapkan** (stepper: **Disiapkan**) | `step: 2`. **Dilarang** pakai `Diseduh`, `Diracik`, `Diproses`, `Barista`, atau `seduhan` |
| `ready` | **Siap Diambil** (pickup) / **Siap Diantar** (delivery) | `step: 3` |
| `delivering` | **Sedang Diantar** | `step: 3` |
| `completed` | **Selesai** | `step: 4` |
| `cancelled` | **Dibatalkan** | `step: 0` |
| `gosend_estimate` | **Estimasi GoSend** | **Dilarang** pakai `GoSend Instan` |
| `cafe_courier` | **Kurir Kafe** | Pengiriman oleh kurir internal kafe |
| `pickup` | **Ambil Sendiri** | Pelanggan mengambil pesanan langsung di outlet |
| `kitchen` | **Dapur** | **Dilarang** pakai `Bar & Kitchen` atau `Barista` |
| `receipt` / `invoice` | **Struk Pesanan** | Sub-referensi: *No. Invoice* |
