import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Pool } from 'pg';
import { OrdersRepository } from '../modules/orders/orders.repository';
import { checkoutSchema } from '../modules/orders/orders.dto';
import {
  autoApplicablePromotionSchema,
  createPromotionSchema,
  evaluatePromotionsSchema,
  updatePromotionSchema,
  validatePromotionSchema,
} from '../modules/promotions/promotions.dto';
import { createPricingRuleSchema } from '../modules/pricing/pricing.dto';

const ROOT_DIR = process.cwd();
const VALID_PRODUCT_ID = '11111111-1111-4111-8111-111111111111';

function extractDoBlockFrom0013(): string {
  const sqlPath = path.resolve(
    ROOT_DIR,
    'src/database/migrations/0013_fix_p0_payment_bootstrap_and_varchar.sql',
  );
  const raw = fs.readFileSync(sqlPath, 'utf8');
  const firstStmt = raw.split('--> statement-breakpoint')[0]?.trim() ?? '';
  const doStart = firstStmt.indexOf('DO $$');
  assert.ok(doStart >= 0, 'Blok pertama 0013 harus memuat DO $$ ... END $$;');
  return firstStmt.slice(doStart);
}

describe('Fase 1A — Uji Adversarial & Falsifiability 4 Blocker P0 (role-tester Mode B)', () => {
  describe('P0 #1 — Bootstrap payment_methods (0013 SQL + OrdersRepository.onModuleInit)', () => {
    it('mengisi gopay_qris, bank_transfer, & cash pada DB parsial (hanya cash_pickup) + JSON kosong tanpa 22P02 dan tanpa menimpa setting admin', async () => {
      const databaseUrl = process.env.DATABASE_URL;
      assert.ok(databaseUrl, 'DATABASE_URL harus tersedia untuk uji TEMP TABLE PostgreSQL');

      const doBlockSql = extractDoBlockFrom0013();
      const pool = new Pool({ connectionString: databaseUrl });
      const client = await pool.connect();

      try {
        // Isolasi penuh via pg_temp (session-scoped, nol modifikasi pada public.*)
        await client.query(`
          CREATE TEMP TABLE payment_methods (LIKE public.payment_methods INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES);
          CREATE TEMP TABLE app_settings (LIKE public.app_settings INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES);
          SET search_path TO pg_temp, public;
        `);

        // Simulasikan JSON app_settings dengan string kosong yang dulu rawan 22P02
        await client.query(
          `INSERT INTO app_settings (id, key, value, value_type)
           VALUES (gen_random_uuid(), 'payment_settings', $1::jsonb, 'json')`,
          [
            JSON.stringify({
              qrisEnabled: '',
              qrisImageUrl: 'https://cdn.sangray.id/qris.png',
              bankTransferEnabled: '',
              bankName: 'BCA',
              bankAccountNumber: '1234567890',
              bankAccountHolder: 'Sangray',
              codEnabled: '',
            }),
          ],
        );

        // Simulasikan kondisi [BUG-01]: tabel hanya punya 1 baris cash_pickup (hasil 0010 di fresh DB)
        await client.query(`
          INSERT INTO payment_methods (
            id, code, name, type, provider, archetype, description, config,
            allowed_order_types, allowed_shipping_codes, min_order_amount,
            max_order_amount, requires_proof, sort_order, is_active
          ) VALUES (
            gen_random_uuid(), 'cash_pickup', 'Bayar di Kasir (Pickup)', 'cash', 'cash_pickup',
            'pay_on_fulfillment', 'Pickup kasir', '{}'::jsonb,
            '["pickup"]'::jsonb, '["pickup"]'::jsonb, NULL, NULL, false, 40, true
          );
        `);

        await client.query(doBlockSql);

        const res1 = await client.query<{
          code: string;
          archetype: string;
          requires_proof: boolean;
          max_order_amount: string | null;
          allowed_order_types: string[];
          is_active: boolean;
          name: string;
        }>(
          `SELECT code, archetype, requires_proof, max_order_amount::text, allowed_order_types, is_active, name
           FROM payment_methods ORDER BY sort_order, code`,
        );

        assert.equal(res1.rows.length, 4);
        const byCode = new Map(res1.rows.map((r) => [r.code, r]));

        const qris = byCode.get('gopay_qris');
        assert.ok(qris);
        assert.equal(qris.archetype, 'qr_image');
        assert.equal(qris.requires_proof, true);
        assert.deepEqual(qris.allowed_order_types, ['delivery', 'pickup']);

        const bank = byCode.get('bank_transfer');
        assert.ok(bank);
        assert.equal(bank.archetype, 'account_transfer');
        assert.equal(bank.requires_proof, true);

        const cash = byCode.get('cash');
        assert.ok(cash);
        assert.equal(cash.archetype, 'pay_on_fulfillment');
        assert.equal(cash.requires_proof, false);
        assert.equal(cash.max_order_amount, '50000');
        assert.deepEqual(cash.allowed_order_types, ['delivery']);

        // Uji anti-overwrite: ubah setting admin pada gopay_qris lalu jalankan 0013 ulang
        await client.query(
          `UPDATE payment_methods SET name = 'QRIS Khusus Admin', is_active = false WHERE code = 'gopay_qris'`,
        );
        await client.query(doBlockSql);

        const res2 = await client.query<{ name: string; is_active: boolean }>(
          `SELECT name, is_active FROM payment_methods WHERE code = 'gopay_qris'`,
        );
        assert.equal(res2.rows[0]?.name, 'QRIS Khusus Admin');
        assert.equal(res2.rows[0]?.is_active, false);
      } finally {
        client.release();
        await pool.end();
      }
    });

    it('OrdersRepository.onModuleInit() tetap memanggil insert().onConflictDoNothing() 4 kode ADR-013 tanpa guard total === 0', async () => {
      let insertedRows: Array<Record<string, unknown>> = [];
      let conflictTargetUsed = false;

      const stubDb = {
        insert() {
          return {
            values(rows: Array<Record<string, unknown>>) {
              insertedRows = rows;
              return {
                onConflictDoNothing(opts?: unknown) {
                  conflictTargetUsed = Boolean(opts);
                  return {
                    returning() {
                      return Promise.resolve([{ code: 'gopay_qris' }]);
                    },
                  };
                },
              };
            },
          };
        },
      };

      const repo = new OrdersRepository(stubDb as never, {} as never, {} as never);
      const prevDisable = process.env.DISABLE_AUTO_SEED;
      delete process.env.DISABLE_AUTO_SEED;
      try {
        await repo.onModuleInit();
      } finally {
        repo.onModuleDestroy();
        if (prevDisable !== undefined) {
          process.env.DISABLE_AUTO_SEED = prevDisable;
        }
      }

      assert.equal(conflictTargetUsed, true);
      assert.deepEqual(
        insertedRows.map((r) => r.code),
        ['gopay_qris', 'bank_transfer', 'cash', 'cash_pickup'],
      );
      const cashRow = insertedRows.find((r) => r.code === 'cash');
      assert.equal(cashRow?.archetype, 'pay_on_fulfillment');
      assert.equal(cashRow?.requiresProof, false);
      assert.equal(cashRow?.maxOrderAmount, 50000n);
    });
  });

  describe('P0 #2 — Batas Panjang varchar(40) Lintas DB & Seluruh DTO ([INS-02])', () => {
    it('DB live memiliki character_maximum_length = 40 untuk deliveries.delivery_type, promotions.applicable_courier, shipping_methods.code, & promotions.target_payment_method', async () => {
      const databaseUrl = process.env.DATABASE_URL;
      assert.ok(databaseUrl);
      const pool = new Pool({ connectionString: databaseUrl });
      try {
        const res = await pool.query<{
          table_name: string;
          column_name: string;
          character_maximum_length: number;
        }>(`
          SELECT table_name, column_name, character_maximum_length
          FROM information_schema.columns
          WHERE table_schema = 'public'
            AND (
              (table_name = 'deliveries' AND column_name = 'delivery_type')
              OR (table_name = 'promotions' AND column_name IN ('applicable_courier', 'target_payment_method'))
              OR (table_name = 'shipping_methods' AND column_name = 'code')
            )
          ORDER BY table_name, column_name
        `);

        assert.equal(res.rows.length, 4);
        for (const row of res.rows) {
          assert.equal(
            row.character_maximum_length,
            40,
            `${row.table_name}.${row.column_name} wajib varchar(40)`,
          );
        }
      } finally {
        await pool.end();
      }
    });

    it('createPromotionSchema & updatePromotionSchema menerima tepat 40 char, menolak 41 char, dan menolak whitespace-only', () => {
      const basePromo = {
        name: 'Promo Uji Batas',
        code: 'UJI40',
        discountType: 'fixed' as const,
        discountValue: '5000',
      };

      assert.equal(
        createPromotionSchema.safeParse({ ...basePromo, applicableCourier: 'a'.repeat(40) }).success,
        true,
      );
      assert.equal(
        createPromotionSchema.safeParse({ ...basePromo, applicableCourier: 'a'.repeat(41) }).success,
        false,
      );
      assert.equal(
        createPromotionSchema.safeParse({ ...basePromo, applicableCourier: '   ' }).success,
        false,
      );
      assert.equal(
        createPromotionSchema.safeParse({ ...basePromo, targetPaymentMethod: 'b'.repeat(40) }).success,
        true,
      );
      assert.equal(
        createPromotionSchema.safeParse({ ...basePromo, targetPaymentMethod: 'b'.repeat(41) }).success,
        false,
      );
      assert.equal(
        updatePromotionSchema.safeParse({ applicableCourier: 'a'.repeat(41) }).success,
        false,
      );
    });

    it('Adversarial Cross-DTO: checkoutSchema.deliveryType HARUS menolak > 40 char agar tidak memicu SQLSTATE 22001 di deliveries.delivery_type', () => {
      const parsed = checkoutSchema.safeParse({
        customerName: 'Budi Santoso',
        customerPhone: '081234567890',
        orderType: 'delivery',
        deliveryAddress: 'Jl. Sukaramai No. 111, Soreang',
        latitude: -7.0278,
        longitude: 107.5453,
        deliveryType: 'a'.repeat(41),
        paymentMethodCode: 'gopay_qris',
        items: [{ productId: VALID_PRODUCT_ID, quantity: 1, addons: [] }],
      });
      assert.equal(
        parsed.success,
        false,
        'checkoutSchema.deliveryType sepanjang 41 char wajib ditolak Zod sebelum DB 22001',
      );
    });

    it('Adversarial Cross-DTO: validate/evaluate/autoApplicable promotion & pricing DTO tidak boleh meloloskan kode > 40 char', () => {
      assert.equal(
        validatePromotionSchema.safeParse({
          code: 'PROMO',
          subtotal: '10000',
          deliveryType: 'a'.repeat(41),
        }).success,
        false,
        'validatePromotionSchema.deliveryType > 40 char wajib ditolak',
      );
      assert.equal(
        evaluatePromotionsSchema.safeParse({
          subtotal: '10000',
          deliveryType: 'a'.repeat(41),
        }).success,
        false,
        'evaluatePromotionsSchema.deliveryType > 40 char wajib ditolak',
      );
      assert.equal(
        evaluatePromotionsSchema.safeParse({
          subtotal: '10000',
          paymentMethodCode: 'b'.repeat(41),
        }).success,
        false,
        'evaluatePromotionsSchema.paymentMethodCode > 40 char wajib ditolak',
      );
      assert.equal(
        autoApplicablePromotionSchema.safeParse({
          deliveryType: 'a'.repeat(41),
        }).success,
        false,
        'autoApplicablePromotionSchema.deliveryType > 40 char wajib ditolak',
      );
      assert.equal(
        createPricingRuleSchema.safeParse({
          deliveryType: 'a'.repeat(41),
          baseFee: '5000',
          pricePerKm: '2000',
        }).success,
        false,
        'createPricingRuleSchema.deliveryType > 40 char wajib ditolak',
      );
    });
  });

  describe('P0 #3 — Guard Fail-Closed seed.ts ([SEC-01])', () => {
    const forbiddenEnvs: Array<{ label: string; env: Record<string, string | undefined> }> = [
      { label: 'NODE_ENV kosong ("")', env: { NODE_ENV: '' } },
      { label: 'NODE_ENV tidak diset', env: { DOTENV_CONFIG_PATH: '/dev/null' } },
      { label: 'NODE_ENV="production"', env: { NODE_ENV: 'production' } },
      { label: 'NODE_ENV="staging"', env: { NODE_ENV: 'staging' } },
      { label: 'NODE_ENV="prod"', env: { NODE_ENV: 'prod' } },
      {
        label: 'NODE_ENV="development" dengan host DB remote tanpa override',
        env: {
          NODE_ENV: 'development',
          DATABASE_URL: 'postgresql://user:pass@prod-vps.example.com:5432/cafe_ordering',
        },
      },
      {
        label: 'NODE_ENV="development" dengan DATABASE_URL invalid',
        env: {
          NODE_ENV: 'development',
          DATABASE_URL: 'not-a-valid-url',
        },
      },
    ];

    for (const testCase of forbiddenEnvs) {
      it(`menolak eksekusi seed.js pada kondisi berbahaya: ${testCase.label}`, () => {
        const cleanEnv: NodeJS.ProcessEnv = { PATH: process.env.PATH };
        for (const [k, v] of Object.entries(testCase.env)) {
          if (v !== undefined) cleanEnv[k] = v;
        }
        const direct = spawnSync(
          process.execPath,
          [path.resolve(ROOT_DIR, 'dist/database/seed.js')],
          { env: cleanEnv, encoding: 'utf8' },
        );
        assert.notEqual(
          direct.status,
          0,
          `seed.js wajib gagal (exit != 0) untuk ${testCase.label}, stderr: ${direct.stderr}`,
        );
      });
    }
  });

  describe('P0 #4 — Higiene .gitignore & Keutuhan Backup Lokal ([SEC-02])', () => {
    it('.gitignore memblokir backups/, *.sql, *.dump dan menaruh pengecualian !src/database/migrations/*.sql setelah *.sql', () => {
      const gitignore = fs.readFileSync(path.resolve(ROOT_DIR, '.gitignore'), 'utf8');
      const lines = gitignore.split(/\r?\n/).map((l) => l.trim());

      const idxBackups = lines.indexOf('backups/');
      const idxSql = lines.indexOf('*.sql');
      const idxDump = lines.indexOf('*.dump');
      const idxMigrationsException = lines.indexOf('!src/database/migrations/*.sql');

      assert.ok(idxBackups >= 0, '.gitignore wajib memuat backups/');
      assert.ok(idxSql >= 0, '.gitignore wajib memuat *.sql');
      assert.ok(idxDump >= 0, '.gitignore wajib memuat *.dump');
      assert.ok(
        idxMigrationsException > idxSql,
        '!src/database/migrations/*.sql wajib berada SETELAH *.sql agar aturan negasi Git aktif',
      );
      assert.equal(
        fs.existsSync(path.resolve(ROOT_DIR, 'backups/backup-full-2026-11-21.sql')),
        true,
        'File backup lokal tidak boleh dihapus sesuai instruksi user',
      );
    });
  });
});
