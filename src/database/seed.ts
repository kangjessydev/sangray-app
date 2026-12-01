import 'dotenv/config';
import { Pool } from 'pg';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { createHash, randomBytes } from 'node:crypto';
import * as schema from './schema';

const ALLOWED_SEED_ENVS = new Set(['development', 'test']);
const LOCAL_SEED_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function assertSafeSeedEnvironment(): void {
  const normalizedEnv = (process.env.NODE_ENV ?? '').trim().toLowerCase();
  if (!ALLOWED_SEED_ENVS.has(normalizedEnv)) {
    console.error(
      `❌ [FATAL] Eksekusi seed.ts ditolak (fail-closed): NODE_ENV="${process.env.NODE_ENV ?? ''}". Hanya diizinkan pada NODE_ENV=development atau test.`,
    );
    process.exit(1);
  }
}

assertSafeSeedEnvironment();

async function seed() {
  assertSafeSeedEnvironment();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL connection URL');
  }

  if (
    !LOCAL_SEED_HOSTS.has(parsedUrl.hostname.toLowerCase()) &&
    process.env.ALLOW_REMOTE_DEV_SEED !== 'YES_I_KNOW'
  ) {
    throw new Error(
      `Refusing destructive seed.ts on non-local database host "${parsedUrl.hostname}". Set ALLOW_REMOTE_DEV_SEED=YES_I_KNOW only if intentional.`,
    );
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const rootDb = drizzle(pool, { schema });

  try {
    console.log('🌱 Starting Sangray Database Clean Flush & Seeding...');

    // Validasi prasyarat SEBELUM TRUNCATE agar kegagalan prasyarat tidak pernah mengosongkan DB
    const dbPaymentMethods = await rootDb.select().from(schema.paymentMethods);
    const paymentMap = new Map(dbPaymentMethods.map((m) => [m.code, m]));

    const cashMethod = paymentMap.get('cash');
    const transferMethod = paymentMap.get('bank_transfer');
    const qrisMethod = paymentMap.get('gopay_qris');

    if (!cashMethod || !transferMethod || !qrisMethod) {
      throw new Error('Payment methods not initialized! Please run migrations first.');
    }

    await rootDb.transaction(async (db) => {
      // 1. Clean up old test data (Preserve admin_users, payment_methods, delivery_pricing_rules, delivery_zones, business_hours)
      console.log('🧹 Cleaning old test orders, products, and categories...');
      await db.execute(sql.raw(`
        TRUNCATE TABLE 
          payment_webhook_events,
          delivery_status_histories,
          deliveries,
          payments,
          order_status_histories,
          order_item_addons,
          order_items,
          order_discounts,
          idempotency_keys,
          orders,
          banner_promotions,
          banner_products,
          banners,
          promotions,
          product_addon_options,
          product_addon_groups,
          product_variants,
          products,
          categories,
          po_batches
        CASCADE;
      `));

      // Ensure default couriers exist
      console.log('🚴 Ensuring couriers exist...');
      const existingCouriers = await db.select().from(schema.couriers);
      let courierId: string;
      if (existingCouriers.length === 0) {
        const [c1] = await db
          .insert(schema.couriers)
          .values([
            {
              name: 'Asep Hidayat',
              phone: '081234567890',
              isActive: true,
            },
            {
              name: 'Rahmat Santoso',
              phone: '081987654321',
              isActive: true,
            },
          ])
          .returning({ id: schema.couriers.id });
        courierId = c1.id;
      } else {
        courierId = existingCouriers[0].id;
      }

  // 2. Insert 4 Official Categories
  console.log('📁 Seeding categories...');
  const [catKopi, catNonKopi, catMakanan, catBeans] = await db
    .insert(schema.categories)
    .values([
      {
        name: 'Kopi Espresso & Signature',
        slug: 'kopi',
        description: 'Racikan kopi espresso pilihan dan kreasi signature drink Sangray.',
        sortOrder: 1,
        isActive: true,
      },
      {
        name: 'Non-Kopi & Teh Artisan',
        slug: 'non-kopi',
        description: 'Matcha grade Uji, artisan tea segar, dan cokelat murni tanpa kafein tinggi.',
        sortOrder: 2,
        isActive: true,
      },
      {
        name: 'Makanan & Cemilan Kafe',
        slug: 'makanan',
        description: 'Pastry renyah, toast gurih hangat, dan camilan pendamping kopi.',
        sortOrder: 3,
        isActive: true,
      },
      {
        name: 'Biji Kopi Sangray Roasted',
        slug: 'biji-kopi',
        description: 'Whole beans sangrai segar lokal pilihan siap giling untuk seduh di rumah.',
        sortOrder: 4,
        isActive: true,
      },
    ])
    .returning();

  // 3. Insert Active PO Batch
  console.log('📦 Seeding active Pre-Order Batch...');
  const [activePoBatch] = await db
    .insert(schema.poBatches)
    .values({
      name: 'PO Batch Akhir Pekan Spesial Sangray',
      description: 'Batch produksi eksklusif Artisan Canelé Box of 4 dan Kopi Susu Literan 1L segar. Pesanan dipanggang & diseduh khusus untuk pengantaran serentak hari Sabtu.',
      orderOpensAt: new Date(Date.now() - 24 * 3600 * 1000),
      orderClosesAt: new Date(Date.now() + 5 * 24 * 3600 * 1000),
      deliveryDate: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      deliveryNotes: 'Pengantaran serentak mulai pukul 10:00 WIB. Jam pasti kedatangan kurir akan dihubungi admin/kurir via WhatsApp.',
      maxQuota: 50,
      isActive: true,
    })
    .returning();

  // 4. Insert Realistic Products
  console.log('☕ Seeding realistic menu items...');
  const insertedProducts = await db
    .insert(schema.products)
    .values([
      // Kategori 1: Kopi Espresso & Signature (6 items)
      {
        categoryId: catKopi.id,
        name: 'Es Kopi Kisahku',
        slug: 'es-kopi-kisahku',
        description: 'Setiap tegukan punya cerita. Signature iced coffee blend dengan susu creamy dan sentuhan manis khas Sangray.',
        price: 23000n,
        imagePath: '/banners/banner-es-kopi-kisahku.jpg',
        isAvailable: true,
        isActive: true,
        sortOrder: 1,
      },
      {
        categoryId: catKopi.id,
        poBatchId: activePoBatch.id,
        name: 'Kopi Susu Literan Sangray (1 Liter)',
        slug: 'kopi-susu-literan-1l',
        description: 'Sajian 1 liter cold brew & fresh milk racikan barista Sangray. Diseduh batch khusus agar rasa tetap pekat, bertahan 5 hari di kulkas.',
        price: 85000n,
        isPreorder: true,
        preorderLeadDays: 1,
        preorderNote: 'Pre-Order Batch Sabtu: Diseduh segar pagi hari pengantaran serentak',
        isAvailable: true,
        isActive: true,
        sortOrder: 2,
      },
      {
        categoryId: catKopi.id,
        name: 'Kopi Susu Gula Aren Sangray',
        slug: 'kopi-susu-gula-aren',
        description: 'Signature espresso dengan paduan susu segar creamy dan gula aren murni organik Cianjur.',
        price: 22000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 2,
      },
      {
        categoryId: catKopi.id,
        name: 'Cold Brew Sangray Klasik',
        slug: 'cold-brew-sangray-klasik',
        description: 'Diseduh dingin selama 16 jam, halus di lambung dengan hint rasa fruity dan caramel manis lembut.',
        price: 25000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 2,
      },
      {
        categoryId: catKopi.id,
        name: 'Spanish Latte Dolce',
        slug: 'spanish-latte-dolce',
        description: 'Double shot espresso bold dipadu susu kental manis gurih dan fresh milk dingin segar.',
        price: 28000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 3,
      },
      {
        categoryId: catKopi.id,
        name: 'Espresso Romano Single / Double',
        slug: 'espresso-romano',
        description: 'Single/Double shot espresso murni dengan twist lemon zest aromatik segar.',
        price: 18000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 4,
      },
      {
        categoryId: catKopi.id,
        name: 'Americano Iced Bold Roast',
        slug: 'americano-iced-bold',
        description: 'Double shot espresso biji kopi Flores dengan air dingin es segar. [Stok Habis / Testing Out-of-Stock]',
        price: 20000n,
        isAvailable: false, // Testing out-of-stock
        isActive: true,
        sortOrder: 5,
      },

      // Kategori 2: Non-Kopi & Teh Artisan (4 items)
      {
        categoryId: catNonKopi.id,
        name: 'Matcha Latte Uji Kyoto',
        slug: 'matcha-latte-uji-kyoto',
        description: 'Matcha seremonial asli Kyoto berpadu susu segar gurih creamy dengan rasa umami khas.',
        price: 28000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 6,
      },
      {
        categoryId: catNonKopi.id,
        name: 'Dark Chocolate Signature 70%',
        slug: 'dark-chocolate-signature',
        description: 'Kakao Jawa Barat 70% dengan rasa manis pas, creamy, dan sensasi aftertaste earthy.',
        price: 26000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 7,
      },
      {
        categoryId: catNonKopi.id,
        name: 'Earl Grey Milk Tea Macchiato',
        slug: 'earl-grey-milk-tea',
        description: 'Teh hitam bergamot wangi berpadu fresh milk dan foam lembut di atasnya.',
        price: 24000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 8,
      },
      {
        categoryId: catNonKopi.id,
        name: 'Berry Hibiscus Cold Tea',
        slug: 'berry-hibiscus-tea',
        description: 'Seduhan kembang sepatu asam manis segar dengan sari buah blackberry liar. [Draft / Non-aktif]',
        price: 22000n,
        isAvailable: true,
        isActive: false, // Testing inactive / draft
        sortOrder: 9,
      },

      // Kategori 3: Makanan & Cemilan Kafe (4 items)
      {
        categoryId: catMakanan.id,
        name: 'Butter Croissant Almond Paris',
        slug: 'butter-croissant-almond',
        description: 'Croissant renyah berlapis butter Perancis bertabur irisan almond sangrai harum.',
        price: 26000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 10,
      },
      {
        categoryId: catMakanan.id,
        name: 'Truffle Fries with Garlic Dip',
        slug: 'truffle-fries-garlic',
        description: 'Kentang goreng renyah bumbu sea salt, siraman minyak truffle, dan cocolan garlic mayo.',
        price: 28000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 11,
      },
      {
        categoryId: catMakanan.id,
        name: 'Smoked Beef & Mozzarella Toast',
        slug: 'smoked-beef-mozzarella-toast',
        description: 'Brioche toast tebal dengan isian daging sapi asap premium dan lelehan keju mozzarella panas.',
        price: 32000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 12,
      },
      {
        categoryId: catMakanan.id,
        name: 'Cinnamon Roll Cream Cheese',
        slug: 'cinnamon-roll-cream-cheese',
        description: 'Pastry kayu manis hangat berlapis glaze cream cheese lumer. [Stok Habis / Testing Out-of-Stock]',
        price: 24000n,
        isAvailable: false, // Testing out-of-stock
        isActive: true,
        sortOrder: 13,
      },

      {
        categoryId: catMakanan.id,
        poBatchId: activePoBatch.id,
        name: 'Artisan Canelé Box of 4',
        slug: 'artisan-canele-box-4',
        description: 'Pastry klasik khas Bordeaux Prancis dengan kerak karamel renyah dan bagian dalam lembut beraroma vanila Bourbon asli & rum halus.',
        price: 75000n,
        isPreorder: true,
        preorderLeadDays: 2,
        preorderNote: 'Pre-Order Batch Sabtu: Dipanggang khusus pagi hari pengantaran serentak',
        isAvailable: true,
        isActive: true,
        sortOrder: 14,
      },
      // Kategori 4: Biji Kopi Sangray Roasted (3 items)
      {
        categoryId: catBeans.id,
        name: 'Sangray House Blend 250g',
        slug: 'sangray-house-blend-250g',
        description: 'Campuran 70% Arabika Flores Bajawa & 30% Robusta Dampit Malang. Cocok untuk mesin espresso rumahan.',
        price: 85000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 14,
      },
      {
        categoryId: catBeans.id,
        name: 'Single Origin Gayo Honey 200g',
        slug: 'gayo-honey-200g',
        description: 'Proses Honey, Roast Medium. Notes: Jasmine, Peach, Brown Sugar. Sangat pas untuk V60.',
        price: 95000n,
        isAvailable: true,
        isActive: true,
        sortOrder: 15,
      },
      {
        categoryId: catBeans.id,
        name: 'Single Origin Toraja Sapan 200g',
        slug: 'toraja-sapan-200g',
        description: 'Proses Washed, Roast Medium-Dark. Notes: Dark Cocoa, Herbal, Sweet Citrus. [Arsip Batch / Non-aktif]',
        price: 90000n,
        isAvailable: false,
        isActive: false, // Testing inactive / archived
        sortOrder: 16,
      },
    ])
    .returning();

  const prodMap = new Map(insertedProducts.map((p) => [p.slug, p]));

  // 4. Add Variants for Selected Products
  console.log('✨ Adding variants...');
  const espressoProd = prodMap.get('espresso-romano');
  if (espressoProd) {
    await db.insert(schema.productVariants).values([
      {
        productId: espressoProd.id,
        name: 'Single Shot (30ml)',
        priceAdjustment: 0n,
        isAvailable: true,
      },
      {
        productId: espressoProd.id,
        name: 'Double Shot (60ml)',
        priceAdjustment: 5000n,
        isAvailable: true,
      },
    ]);
  }

  const esKopiKisahkuProd = prodMap.get('es-kopi-kisahku');
  if (esKopiKisahkuProd) {
    await db.insert(schema.productVariants).values([
      {
        productId: esKopiKisahkuProd.id,
        name: 'Regular Cup (Original)',
        priceAdjustment: 0n,
        isAvailable: true,
      },
      {
        productId: esKopiKisahkuProd.id,
        name: 'Large Cup (Up-size)',
        priceAdjustment: 5000n,
        isAvailable: true,
      },
    ]);
  }

  const kopiSusuProd = prodMap.get('kopi-susu-gula-aren');
  if (kopiSusuProd) {
    await db.insert(schema.productVariants).values([
      {
        productId: kopiSusuProd.id,
        name: 'Regular (250ml)',
        priceAdjustment: 0n,
        isAvailable: true,
      },
      {
        productId: kopiSusuProd.id,
        name: 'Large (500ml)',
        priceAdjustment: 8000n,
        isAvailable: true,
      },
    ]);
  }

  // 5. Seed Official Promotions & CMS Banners
  console.log('🏷️ Seeding promotions & relational marketing banners...');
  const [promoDiskon5, promoSangray10, promoGratisOngkir] = await db
    .insert(schema.promotions)
    .values([
      {
        code: 'DISKON5RB',
        name: 'Diskon Spesial Rp 5.000',
        discountType: 'fixed',
        discountValue: 5000n,
        minimumSubtotal: 30000n,
        isActive: true,
        startsAt: new Date(Date.now() - 24 * 3600 * 1000),
        endsAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      },
      {
        code: 'SANGRAYSERU10',
        name: 'Diskon 10% Nongkrong Seru',
        discountType: 'percentage',
        discountValue: 10n,
        maximumDiscount: 15000n,
        minimumSubtotal: 50000n,
        isActive: true,
        startsAt: new Date(Date.now() - 24 * 3600 * 1000),
        endsAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      },
      {
        code: 'GRATISONGKIR',
        name: 'Gratis Ongkir Kurir Sangray',
        discountType: 'free_delivery',
        discountValue: 10000n,
        maximumDeliverySubsidy: 10000n,
        minimumSubtotal: 40000n,
        isActive: true,
        startsAt: new Date(Date.now() - 24 * 3600 * 1000),
        endsAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      },
    ])
    .returning();

  const [b1, b2, b3] = await db
    .insert(schema.banners)
    .values([
      {
        title: 'Es Kopi Kisahku Signature',
        slug: 'es-kopi-kisahku-signature',
        subtitle: 'Kopi susu gula aren racikan barista pilihan Sangray',
        content: '# Kisah di Balik Setiap Tegukan\n\nNikmati kehangatan dan rasa manis alami khas Aren Cianjur yang dipadukan dengan double espresso Flores Bajawa dan fresh milk creamy.\n\nPesan sekarang dan gunakan voucher **DISKON5RB** untuk potongan langsung!',
        imageUrl: '/banners/banner-es-kopi-kisahku.jpg',
        ctaText: 'Pesan Sekarang',
        sortOrder: 1,
        isActive: true,
        startsAt: new Date(Date.now() - 24 * 3600 * 1000),
        endsAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      },
      {
        title: 'Paket Kombo Sarapan & Nongkrong',
        slug: 'paket-kombo-sarapan-nongkrong',
        subtitle: 'Kombinasi kopi favorit & croissant renyah lebih hemat',
        content: '# Sarapan Sempurna di Pagi Hari\n\nMulai harimu dengan kombinasi nikmat Butter Croissant Almond hangat dan Kopi Susu Gula Aren.\n\nHemat 10% dengan kode voucher **SANGRAYSERU10**!',
        imageUrl: 'https://images.unsplash.com/photo-1509785307050-d4066910ec1e?w=800',
        ctaText: 'Lihat Menu Kombo',
        sortOrder: 2,
        isActive: true,
        startsAt: new Date(Date.now() - 24 * 3600 * 1000),
        endsAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      },
      {
        title: 'Pre-Order Batch Akhir Pekan Spesial',
        slug: 'pre-order-batch-akhir-pekan',
        subtitle: 'Kopi literan & Artisan Canelé diseduh segar serentak',
        content: '# Batch Eksklusif Akhir Pekan\n\nSajian Kopi Susu Literan (1 Liter) dan Artisan Canelé Box of 4 dipanggang dan diseduh segar pada hari pengantaran serentak.\n\nSlot terbatas per batch! Gunakan voucher **GRATISONGKIR** untuk subsidi ongkos kirim.',
        imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=800',
        ctaText: 'Ikut Pre-Order',
        sortOrder: 3,
        isActive: true,
        startsAt: new Date(Date.now() - 24 * 3600 * 1000),
        endsAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      },
    ])
    .returning();

  // Relasikan produk dan voucher ke banner
  const pKisahku = prodMap.get('es-kopi-kisahku');
  const pGulaAren = prodMap.get('kopi-susu-gula-aren');
  const pCroissant = prodMap.get('butter-croissant-almond');
  const pLiteran = prodMap.get('kopi-susu-literan-1l');
  const pCanele = prodMap.get('artisan-canele-box-4');

  // Relasi Banner 1: Es Kopi Kisahku -> Produk & DISKON5RB
  if (pKisahku) {
    await db.insert(schema.bannerProducts).values([
      { bannerId: b1.id, productId: pKisahku.id, sortOrder: 0 },
    ]);
  }
  await db.insert(schema.bannerPromotions).values([
    { bannerId: b1.id, promotionId: promoDiskon5.id, sortOrder: 0 },
  ]);

  // Relasi Banner 2: Paket Kombo -> Gula Aren & Croissant & SANGRAYSERU10
  const b2Products = [pGulaAren, pCroissant].filter(Boolean) as (typeof schema.products.$inferSelect)[];
  if (b2Products.length > 0) {
    await db.insert(schema.bannerProducts).values(
      b2Products.map((p, idx) => ({ bannerId: b2.id, productId: p.id, sortOrder: idx })),
    );
  }
  await db.insert(schema.bannerPromotions).values([
    { bannerId: b2.id, promotionId: promoSangray10.id, sortOrder: 0 },
  ]);

  // Relasi Banner 3: Pre-Order -> Kopi Literan & Canelé & GRATISONGKIR
  const b3Products = [pLiteran, pCanele].filter(Boolean) as (typeof schema.products.$inferSelect)[];
  if (b3Products.length > 0) {
    await db.insert(schema.bannerProducts).values(
      b3Products.map((p, idx) => ({ bannerId: b3.id, productId: p.id, sortOrder: idx })),
    );
  }
  await db.insert(schema.bannerPromotions).values([
    { bannerId: b3.id, promotionId: promoGratisOngkir.id, sortOrder: 0 },
  ]);

  // 6. Seed 6 Realistic Orders with Staggered Timestamps
  console.log('📦 Seeding realistic orders with chronological timestamps...');
  const now = Date.now();

  const helperHash = () => {
    const raw = randomBytes(32).toString('hex');
    return createHash('sha256').update(raw).digest('hex');
  };

  // Helper date offset: minutes ago
  const minsAgo = (m: number) => new Date(now - m * 60 * 1000);

  const order1Date = minsAgo(45); // 45 menit lalu - Confirmed (COD)
  const order2Date = minsAgo(25); // 25 menit lalu - Preparing (QRIS)
  const order3Date = minsAgo(15); // 15 menit lalu - Ready (Transfer)
  const order4Date = minsAgo(8);  // 8 menit lalu - Delivering (COD)
  const order5Date = minsAgo(90); // 90 menit lalu - Completed
  const order6Date = minsAgo(180);// 3 jam lalu - Completed

  // Order 1: Confirmed (COD delivery)
  const [o1] = await db
    .insert(schema.orders)
    .values({
      orderNumber: 'SG-20261113-1001',
      accessTokenHash: helperHash(),
      customerName: 'Rian Pratama',
      customerPhone: '08122334455',
      customerNote: 'Tolong jangan terlalu manis gula arennya ya mas',
      orderType: 'delivery',
      status: 'confirmed',
      paymentStatus: 'unpaid',
      paymentMethodId: cashMethod.id,
      paymentMethodCodeSnapshot: 'cash',
      subtotal: 22000n,
      deliveryFee: 5000n,
      totalAmount: 27000n,
      deliveryAddress: 'Jl. Raya Soreang No. 45, Soreang, Kab. Bandung',
      deliveryLatitude: '-7.0312000',
      deliveryLongitude: '107.5189000',
      straightLineDistanceM: 1200,
      confirmedAt: minsAgo(40),
      createdAt: order1Date,
      updatedAt: minsAgo(40),
    })
    .returning();

  if (kopiSusuProd) {
    await db.insert(schema.orderItems).values({
      orderId: o1.id,
      productId: kopiSusuProd.id,
      productNameSnapshot: kopiSusuProd.name,
      basePriceSnapshot: 22000n,
      unitPriceSnapshot: 22000n,
      quantity: 1,
      subtotal: 22000n,
      note: 'Less sweet',
    });
  }

  // Order 2: Preparing (QRIS Paid delivery)
  const matchaProd = prodMap.get('matcha-latte-uji-kyoto');
  const friesProd = prodMap.get('truffle-fries-garlic');
  const [o2] = await db
    .insert(schema.orders)
    .values({
      orderNumber: 'SG-20261113-1002',
      accessTokenHash: helperHash(),
      customerName: 'Siti Rahma',
      customerPhone: '08571122334',
      customerNote: 'Saus truffle mayo dipisah di cup kecil ya',
      orderType: 'delivery',
      status: 'preparing',
      paymentStatus: 'paid',
      paymentMethodId: qrisMethod.id,
      paymentMethodCodeSnapshot: 'gopay_qris',
      subtotal: 56000n,
      deliveryFee: 5000n,
      totalAmount: 61000n,
      deliveryAddress: 'Komp. Soreang Indah Blok C2 No. 14, Soreang',
      deliveryLatitude: '-7.0345000',
      deliveryLongitude: '107.5210000',
      straightLineDistanceM: 1800,
      confirmedAt: minsAgo(24),
      createdAt: order2Date,
      updatedAt: minsAgo(20),
    })
    .returning();

  if (matchaProd && friesProd) {
    await db.insert(schema.orderItems).values([
      {
        orderId: o2.id,
        productId: matchaProd.id,
        productNameSnapshot: matchaProd.name,
        basePriceSnapshot: 28000n,
        unitPriceSnapshot: 28000n,
        quantity: 1,
        subtotal: 28000n,
      },
      {
        orderId: o2.id,
        productId: friesProd.id,
        productNameSnapshot: friesProd.name,
        basePriceSnapshot: 28000n,
        unitPriceSnapshot: 28000n,
        quantity: 1,
        subtotal: 28000n,
        note: 'Mayo dipisah',
      },
    ]);
  }

  // Order 3: Ready (Pickup Mandiri - Transfer Paid)
  const coldBrewProd = prodMap.get('cold-brew-sangray-klasik');
  const [o3] = await db
    .insert(schema.orders)
    .values({
      orderNumber: 'SG-20261113-1003',
      accessTokenHash: helperHash(),
      customerName: 'Dimas Anggara',
      customerPhone: '08139988776',
      customerNote: 'Saya ambil pas jam istirahat kantor sekitar 15 menit lagi',
      orderType: 'pickup',
      status: 'ready',
      paymentStatus: 'paid',
      paymentMethodId: transferMethod.id,
      paymentMethodCodeSnapshot: 'bank_transfer',
      subtotal: 25000n,
      deliveryFee: 0n,
      totalAmount: 25000n,
      confirmedAt: minsAgo(14),
      createdAt: order3Date,
      updatedAt: minsAgo(5),
    })
    .returning();

  if (coldBrewProd) {
    await db.insert(schema.orderItems).values({
      orderId: o3.id,
      productId: coldBrewProd.id,
      productNameSnapshot: coldBrewProd.name,
      basePriceSnapshot: 25000n,
      unitPriceSnapshot: 25000n,
      quantity: 1,
      subtotal: 25000n,
    });
  }

  // Order 4: Delivering (COD - Cafe Courier jalan)
  const [o4] = await db
    .insert(schema.orders)
    .values({
      orderNumber: 'SG-20261113-1004',
      accessTokenHash: helperHash(),
      customerName: 'Hendra Wijaya',
      customerPhone: '08215566778',
      customerNote: 'Titip di satpam pos gerbang depan kalau belum sampai',
      orderType: 'delivery',
      status: 'delivering',
      paymentStatus: 'unpaid',
      paymentMethodId: cashMethod.id,
      paymentMethodCodeSnapshot: 'cash',
      subtotal: 25000n,
      deliveryFee: 12000n,
      totalAmount: 37000n,
      deliveryAddress: 'Perum Gading Tutuka 2 Blok E No. 9, Soreang',
      deliveryLatitude: '-7.0289000',
      deliveryLongitude: '107.5312000',
      straightLineDistanceM: 2600,
      confirmedAt: minsAgo(12),
      createdAt: order4Date,
      updatedAt: minsAgo(3),
    })
    .returning();

  if (coldBrewProd) {
    await db.insert(schema.orderItems).values({
      orderId: o4.id,
      productId: coldBrewProd.id,
      productNameSnapshot: coldBrewProd.name,
      basePriceSnapshot: 25000n,
      unitPriceSnapshot: 25000n,
      quantity: 1,
      subtotal: 25000n,
    });
  }

  // Create delivery record for o4
  await db.insert(schema.deliveries).values({
    orderId: o4.id,
    courierId,
    deliveryType: 'cafe_courier',
    status: 'delivering',
    estimatedFee: 12000n,
    actualFee: 12000n,
    distanceM: 2600,
    pricingRuleSnapshot: { type: 'cafe_courier', fee: 12000 },
    assignedAt: minsAgo(7),
    pickedUpAt: minsAgo(5),
  });

  // Order 5: Completed (COD Paid and Delivered)
  const spanishLatte = prodMap.get('spanish-latte-dolce');
  const toastProd = prodMap.get('smoked-beef-mozzarella-toast');
  const [o5] = await db
    .insert(schema.orders)
    .values({
      orderNumber: 'SG-20261113-1005',
      accessTokenHash: helperHash(),
      customerName: 'Maya Safitri',
      customerPhone: '08781144556',
      customerNote: 'Sudah diterima dengan baik, terima kasih!',
      orderType: 'delivery',
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethodId: cashMethod.id,
      paymentMethodCodeSnapshot: 'cash',
      subtotal: 60000n,
      deliveryFee: 5000n,
      totalAmount: 65000n,
      deliveryAddress: 'Jl. Terusan Al-Fathu No. 10, Soreang',
      deliveryLatitude: '-7.0305000',
      deliveryLongitude: '107.5195000',
      straightLineDistanceM: 900,
      confirmedAt: minsAgo(80),
      completedAt: minsAgo(45),
      createdAt: order5Date,
      updatedAt: minsAgo(45),
    })
    .returning();

  if (spanishLatte && toastProd) {
    await db.insert(schema.orderItems).values([
      {
        orderId: o5.id,
        productId: spanishLatte.id,
        productNameSnapshot: spanishLatte.name,
        basePriceSnapshot: 28000n,
        unitPriceSnapshot: 28000n,
        quantity: 1,
        subtotal: 28000n,
      },
      {
        orderId: o5.id,
        productId: toastProd.id,
        productNameSnapshot: toastProd.name,
        basePriceSnapshot: 32000n,
        unitPriceSnapshot: 32000n,
        quantity: 1,
        subtotal: 32000n,
      },
    ]);
  }

  // Delivery record for o5
  await db.insert(schema.deliveries).values({
    orderId: o5.id,
    courierId,
    deliveryType: 'cafe_courier',
    status: 'delivered',
    estimatedFee: 5000n,
    actualFee: 5000n,
    distanceM: 900,
    pricingRuleSnapshot: { type: 'cafe_courier', fee: 5000 },
    assignedAt: minsAgo(75),
    pickedUpAt: minsAgo(60),
    deliveredAt: minsAgo(45),
    deliveryNote: 'Diterima langsung oleh pelanggan [Uang tunai COD Rp 65.000 diterima lunas]',
  });

  // Order 6: Completed (Single Origin Beans - QRIS Paid)
  const beansProd = prodMap.get('sangray-house-blend-250g');
  const [o6] = await db
    .insert(schema.orders)
    .values({
      orderNumber: 'SG-20261113-1006',
      accessTokenHash: helperHash(),
      customerName: 'Budi Santoso',
      customerPhone: '08128899001',
      customerNote: 'Tolong digiling medium untuk seduh kalita wave ya',
      orderType: 'delivery',
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethodId: qrisMethod.id,
      paymentMethodCodeSnapshot: 'gopay_qris',
      subtotal: 85000n,
      deliveryFee: 8000n,
      totalAmount: 93000n,
      deliveryAddress: 'Jl. Katapang Wetan No. 8, Katapang',
      deliveryLatitude: '-7.0180000',
      deliveryLongitude: '107.5450000',
      straightLineDistanceM: 3200,
      confirmedAt: minsAgo(170),
      completedAt: minsAgo(120),
      createdAt: order6Date,
      updatedAt: minsAgo(120),
    })
    .returning();

  if (beansProd) {
    await db.insert(schema.orderItems).values({
      orderId: o6.id,
      productId: beansProd.id,
      productNameSnapshot: beansProd.name,
      basePriceSnapshot: 85000n,
      unitPriceSnapshot: 85000n,
      quantity: 1,
      subtotal: 85000n,
      note: 'Giling medium',
    });
  }

      console.log('✅ Database clean flush & seeding successfully completed!');
      console.log('📊 Summary:');
      console.log('   - 4 Categories seeded');
      console.log('   - 16 Realistic Products (13 Available, 3 Out-of-Stock, 14 Active, 2 Draft/Inactive)');
      console.log('   - 6 Chronological Orders (4 Active in different statuses, 2 Completed)');
      console.log('   - Couriers & Deliveries synchronized');
    });
  } finally {
    await pool.end();
  }
}

seed().catch((err) => {
  const safeMessage = err instanceof Error ? err.message : String(err);
  console.error('❌ Seeding failed:', safeMessage);
  process.exit(1);
});
