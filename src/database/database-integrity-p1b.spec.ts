import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolClient } from 'pg';

const ROOT_DIR = process.cwd();

async function withRollbackTx(fn: (client: PoolClient) => Promise<void>): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia untuk uji integritas PostgreSQL');
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await fn(client);
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
    client.release();
    await pool.end();
  }
}

async function expectPgErrorCode(
  client: PoolClient,
  spName: string,
  fn: () => Promise<unknown>,
  expectedCode: string,
  message: string,
): Promise<void> {
  await client.query(`SAVEPOINT ${spName}`);
  let caughtCode: string | undefined;
  try {
    await fn();
  } catch (err: unknown) {
    caughtCode = (err as { code?: string })?.code;
  } finally {
    await client.query(`ROLLBACK TO SAVEPOINT ${spName}`);
  }
  assert.equal(caughtCode, expectedCode, message);
}

async function insertValidPickupOrder(
  client: PoolClient,
  suffix: string,
  amounts?: {
    subtotal?: number;
    productDiscount?: number;
    deliveryFee?: number;
    deliveryDiscount?: number;
    totalAmount?: number;
  },
): Promise<string> {
  const res = await client.query<{ id: string }>(
    `INSERT INTO orders (
      order_number, access_token_hash, customer_name, customer_phone,
      order_type, status, payment_status, payment_method_code_snapshot,
      subtotal, product_discount_total, delivery_fee, delivery_discount, total_amount
    ) VALUES (
      $1, $2, 'Tester P1B', '081234567890',
      'pickup', 'awaiting_payment', 'unpaid', 'gopay_qris',
      $3, $4, $5, $6, $7
    ) RETURNING id`,
    [
      `SG-P1B-${suffix}-${Date.now()}`,
      'a'.repeat(64),
      amounts?.subtotal ?? 20000,
      amounts?.productDiscount ?? 0,
      amounts?.deliveryFee ?? 0,
      amounts?.deliveryDiscount ?? 0,
      amounts?.totalAmount ?? 20000,
    ],
  );
  return res.rows[0].id;
}

describe('Batch P1-B — DB Integrity, Quota, Payments & RESTRICT (Strict Red-First TDD)', () => {
  it('[ADR-016 K4] file migrasi yatim 0007_promotions_po_courier.sql harus sudah dihapus', () => {
    const orphanPath = path.resolve(
      ROOT_DIR,
      'src/database/migrations/0007_promotions_po_courier.sql',
    );
    assert.equal(
      fs.existsSync(orphanPath),
      false,
      'File yatim 0007_promotions_po_courier.sql wajib dihapus sesuai ADR-016 K4',
    );
  });

  it('[BUG-06] / [SEC-06] DB CHECK menolak usage_count > usage_limit dan percentage > 100 pada promotions', async () => {
    await withRollbackTx(async (client) => {
      await expectPgErrorCode(
        client,
        'sp_quota_over',
        () =>
          client.query(
            `INSERT INTO promotions (name, discount_type, discount_value, usage_limit, usage_count)
             VALUES ('Promo Over Quota', 'fixed', 5000, 5, 6)`,
          ),
        '23514',
        'DB wajib menolak usage_count (6) > usage_limit (5) dengan 23514',
      );

      await expectPgErrorCode(
        client,
        'sp_pct_over',
        () =>
          client.query(
            `INSERT INTO promotions (name, discount_type, discount_value)
             VALUES ('Promo 150 Persen', 'percentage', 150)`,
          ),
        '23514',
        'DB wajib menolak percentage discount_value (150) > 100 dengan 23514',
      );

      const okRes = await client.query<{ id: string }>(
        `INSERT INTO promotions (name, discount_type, discount_value, usage_limit, usage_count)
         VALUES ('Promo Valid Batas', 'percentage', 100, 5, 5) RETURNING id`,
      );
      assert.ok(okRes.rows[0]?.id, 'Batas persis 100% dan usage_count === usage_limit wajib lolos');
    });
  });

  it('[SEC-06] / [BUG-09] promotions_code_uq bersifat case-insensitive (menolak duplikat beda huruf besar/kecil)', async () => {
    await withRollbackTx(async (client) => {
      await client.query(
        `INSERT INTO promotions (name, code, discount_type, discount_value)
         VALUES ('Promo Upper', 'P1B_CASE_TEST', 'fixed', 5000)`,
      );

      await expectPgErrorCode(
        client,
        'sp_case_dup',
        () =>
          client.query(
            `INSERT INTO promotions (name, code, discount_type, discount_value)
             VALUES ('Promo Lower', 'p1b_case_test', 'fixed', 5000)`,
          ),
        '23505',
        'DB wajib menolak kode promo duplikat beda huruf besar/kecil dengan 23505',
      );
    });
  });

  it('[SEC-05] DB-level monetary guardrails menolak diskon > subtotal/ongkir, total_amount tidak cocok, dan paid amount <= 0', async () => {
    await withRollbackTx(async (client) => {
      await expectPgErrorCode(
        client,
        'sp_disc_gt_sub',
        () =>
          insertValidPickupOrder(client, 'DISC1', {
            subtotal: 20000,
            productDiscount: 25000,
            deliveryFee: 0,
            deliveryDiscount: 0,
            totalAmount: 0,
          }),
        '23514',
        'DB wajib menolak product_discount_total > subtotal dengan 23514',
      );

      await expectPgErrorCode(
        client,
        'sp_deliv_disc',
        () =>
          client.query(
            `INSERT INTO orders (
              order_number, access_token_hash, customer_name, customer_phone,
              order_type, status, payment_status, payment_method_code_snapshot,
              subtotal, product_discount_total, delivery_fee, delivery_discount, total_amount,
              delivery_address, delivery_latitude, delivery_longitude
            ) VALUES (
              $1, $2, 'Tester Deliv', '081234567890',
              'delivery', 'awaiting_payment', 'unpaid', 'gopay_qris',
              20000, 0, 5000, 8000, 20000,
              'Jl. Sukaramai 111', -7.0278928, 107.5453638
            )`,
            [`SG-P1B-DELIV-${Date.now()}`, 'b'.repeat(64)],
          ),
        '23514',
        'DB wajib menolak delivery_discount > delivery_fee dengan 23514',
      );

      await expectPgErrorCode(
        client,
        'sp_total_mismatch',
        () =>
          insertValidPickupOrder(client, 'MISMATCH', {
            subtotal: 20000,
            productDiscount: 5000,
            deliveryFee: 0,
            deliveryDiscount: 0,
            totalAmount: 99999,
          }),
        '23514',
        'DB wajib menolak total_amount yang tidak sama dengan (subtotal - product_discount_total) + (delivery_fee - delivery_discount)',
      );

      const validOrderId = await insertValidPickupOrder(client, 'PAID0');
      await expectPgErrorCode(
        client,
        'sp_paid_zero',
        () =>
          client.query(
            `INSERT INTO payments (order_id, amount, status) VALUES ($1, 0, 'paid')`,
            [validOrderId],
          ),
        '23514',
        'DB wajib menolak payment status=paid dengan amount <= 0',
      );
    });
  });

  it('[BUG-05] partial unique index payments mencegah >1 pending/processing dan double-paid pasca partially_refunded', async () => {
    await withRollbackTx(async (client) => {
      const orderId = await insertValidPickupOrder(client, 'PAYUQ');

      const p1 = await client.query<{ id: string }>(
        `INSERT INTO payments (order_id, amount, status) VALUES ($1, 20000, 'pending') RETURNING id`,
        [orderId],
      );
      const paymentId = p1.rows[0].id;

      await expectPgErrorCode(
        client,
        'sp_multi_pending',
        () =>
          client.query(
            `INSERT INTO payments (order_id, amount, status) VALUES ($1, 20000, 'processing')`,
            [orderId],
          ),
        '23505',
        'DB wajib menolak lebih dari 1 payment aktif (pending/processing) per order_id',
      );

      await client.query(`UPDATE payments SET status = 'partially_refunded' WHERE id = $1`, [
        paymentId,
      ]);

      await expectPgErrorCode(
        client,
        'sp_double_after_refund',
        () =>
          client.query(
            `INSERT INTO payments (order_id, amount, status) VALUES ($1, 20000, 'paid')`,
            [orderId],
          ),
        '23505',
        'DB wajib menolak insert payment status=paid baru bila order sudah punya payment paid/partially_refunded/refunded',
      );
    });
  });

  it('[BUG-03] / [BUG-08] / [ADR-016 K5] 8 FK transaksi kritis & po_batches memakai ON DELETE RESTRICT', async () => {
    await withRollbackTx(async (client) => {
      const expectedFks: Array<[string, string]> = [
        ['promotions', 'po_batch_id'],
        ['orders', 'po_batch_id'],
        ['orders', 'payment_method_id'],
        ['order_discounts', 'promotion_id'],
        ['order_items', 'product_id'],
        ['order_items', 'variant_id'],
        ['payments', 'payment_method_id'],
        ['deliveries', 'shipping_method_id'],
      ];

      const res = await client.query<{
        tbl: string;
        col: string;
        confdeltype: string;
      }>(`
        SELECT
          c.conrelid::regclass::text AS tbl,
          a.attname AS col,
          c.confdeltype::text AS confdeltype
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.contype = 'f'
          AND c.conrelid::regclass::text IN (
            'promotions', 'orders', 'order_discounts', 'order_items', 'payments', 'deliveries'
          )
      `);

      const fkMap = new Map(res.rows.map((r) => [`${r.tbl}.${r.col}`, r.confdeltype]));
      for (const [tbl, col] of expectedFks) {
        assert.equal(
          fkMap.get(`${tbl}.${col}`),
          'r',
          `FK ${tbl}.${col} wajib ON DELETE RESTRICT (confdeltype='r'), aktual=${fkMap.get(`${tbl}.${col}`)}`,
        );
      }

      const batchRes = await client.query<{ id: string }>(
        `INSERT INTO po_batches (name, order_opens_at, order_closes_at, delivery_date, max_quota)
         VALUES ('PO Uji Restrict', now(), now() + interval '1 day', current_date + 2, 10)
         RETURNING id`,
      );
      const batchId = batchRes.rows[0].id;

      await client.query(
        `INSERT INTO promotions (name, discount_type, discount_value, po_batch_id)
         VALUES ('Promo Khusus PO', 'fixed', 5000, $1)`,
        [batchId],
      );

      await expectPgErrorCode(
        client,
        'sp_delete_po_batch',
        () => client.query(`DELETE FROM po_batches WHERE id = $1`, [batchId]),
        '23503',
        'Menghapus po_batches yang dirujuk promo wajib ditolak PostgreSQL dengan 23503 (RESTRICT)',
      );
    });
  });
});
