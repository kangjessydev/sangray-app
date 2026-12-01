import 'dotenv/config';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolClient } from 'pg';

const ROOT_DIR = process.cwd();
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

async function withRollbackTx(fn: (client: PoolClient) => Promise<void>): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia');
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

describe('Batch P1-D — Auth/Courier Schema, Least-Privilege CLI & Fresh DB Migrate (Strict Red-First TDD)', () => {
  it('[SEC-08] admin_users memiliki kolom brute-force lockout & CHECK token_version/failed_login_attempts/password_hash', async () => {
    await withRollbackTx(async (client) => {
      const colRes = await client.query<{
        column_name: string;
        data_type: string;
        is_nullable: string;
      }>(`
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'admin_users'
          AND column_name IN ('failed_login_attempts', 'locked_until', 'password_changed_at')
      `);

      const byCol = new Map(colRes.rows.map((r) => [r.column_name, r]));
      assert.equal(byCol.get('failed_login_attempts')?.data_type, 'integer');
      assert.equal(byCol.get('failed_login_attempts')?.is_nullable, 'NO');
      assert.equal(byCol.get('locked_until')?.data_type, 'timestamp with time zone');
      assert.equal(byCol.get('locked_until')?.is_nullable, 'YES');
      assert.equal(byCol.get('password_changed_at')?.data_type, 'timestamp with time zone');
      assert.equal(byCol.get('password_changed_at')?.is_nullable, 'YES');

      await expectPgErrorCode(
        client,
        'sp_tv_neg',
        () =>
          client.query(
            `INSERT INTO admin_users (email, password_hash, full_name, role, token_version)
             VALUES ('p1d-tv@sangray.id', 'hash_valid', 'Tester', 'staff', -1)`,
          ),
        '23514',
        'token_version < 0 wajib ditolak 23514',
      );

      await expectPgErrorCode(
        client,
        'sp_fla_neg',
        () =>
          client.query(
            `INSERT INTO admin_users (email, password_hash, full_name, role, failed_login_attempts)
             VALUES ('p1d-fla@sangray.id', 'hash_valid', 'Tester', 'staff', -1)`,
          ),
        '23514',
        'failed_login_attempts < 0 wajib ditolak 23514',
      );

      await expectPgErrorCode(
        client,
        'sp_pw_empty',
        () =>
          client.query(
            `INSERT INTO admin_users (email, password_hash, full_name, role)
             VALUES ('p1d-pw@sangray.id', '', 'Tester', 'staff')`,
          ),
        '23514',
        'password_hash kosong wajib ditolak 23514',
      );
    });
  });

  it('[SEC-08] couriers memiliki kolom admin_user_id FK -> admin_users(id) ON DELETE SET NULL yang unik 1:1', async () => {
    await withRollbackTx(async (client) => {
      const colRes = await client.query<{ column_name: string; data_type: string; is_nullable: string }>(`
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'couriers' AND column_name = 'admin_user_id'
      `);
      assert.equal(colRes.rows[0]?.data_type, 'uuid', 'couriers.admin_user_id wajib bertipe uuid');
      assert.equal(colRes.rows[0]?.is_nullable, 'YES');

      const fkRes = await client.query<{ confdeltype: string }>(`
        SELECT c.confdeltype::text AS confdeltype
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.contype = 'f'
          AND c.conrelid = 'public.couriers'::regclass
          AND a.attname = 'admin_user_id'
      `);
      assert.equal(fkRes.rows[0]?.confdeltype, 'n', 'couriers.admin_user_id wajib ON DELETE SET NULL');

      const [admin] = (
        await client.query<{ id: string }>(
          `INSERT INTO admin_users (email, password_hash, full_name, role)
           VALUES ('p1d-courier@sangray.id', 'hash_valid', 'Kurir Uji', 'courier') RETURNING id`,
        )
      ).rows;

      await client.query(
        `INSERT INTO couriers (name, phone, admin_user_id) VALUES ('Kurir 1', '0812000001', $1)`,
        [admin.id],
      );

      await expectPgErrorCode(
        client,
        'sp_dup_courier_admin',
        () =>
          client.query(
            `INSERT INTO couriers (name, phone, admin_user_id) VALUES ('Kurir 2', '0812000002', $1)`,
            [admin.id],
          ),
        '23505',
        '1 admin_user_id hanya boleh terhubung ke maksimal 1 baris couriers',
      );
    });
  });

  it('[SEC-07] package.json bebas password/DATABASE_URL di argumen CLI & template SQL least-privilege role tersedia', () => {
    const pkgRaw = fs.readFileSync(path.resolve(ROOT_DIR, 'package.json'), 'utf8');
    const pkg = JSON.parse(pkgRaw) as { scripts?: Record<string, string> };
    const applyInitialScript = pkg.scripts?.['db:apply-initial'] ?? '';

    assert.equal(
      applyInitialScript.includes('DATABASE_URL'),
      false,
      'db:apply-initial tidak boleh melewatkan DATABASE_URL di argumen CLI psql (CWE-214)',
    );

    const roleTemplatePath = path.resolve(ROOT_DIR, 'docs/ops/postgres-least-privilege-roles.sql');
    assert.equal(
      fs.existsSync(roleTemplatePath),
      true,
      'Template SQL least-privilege role docs/ops/postgres-least-privilege-roles.sql wajib tersedia',
    );
    const sqlContent = fs.readFileSync(roleTemplatePath, 'utf8');
    assert.match(sqlContent, /sangray_app/i);
    assert.match(sqlContent, /NOSUPERUSER/i);
    assert.match(sqlContent, /NOCREATEDB/i);
    assert.match(sqlContent, /sangray_migrator/i);
  });

  it('[ADR-016 K4] migrasi 0000 s/d 0015 sukses 100% dari nol pada fresh ephemeral database', async () => {
    const databaseUrl = process.env.DATABASE_URL;
    assert.ok(databaseUrl, 'DATABASE_URL wajib tersedia');
    const parsed = new URL(databaseUrl);
    assert.ok(
      LOCAL_HOSTS.has(parsed.hostname.toLowerCase()),
      'Uji fresh ephemeral database hanya boleh dijalankan pada PostgreSQL lokal',
    );

    const journalPath = path.resolve(ROOT_DIR, 'src/database/migrations/meta/_journal.json');
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
      entries: Array<{ idx: number; tag: string }>;
    };
    const has0015 = journal.entries.some((e) => e.tag.startsWith('0015_'));
    assert.equal(has0015, true, 'meta/_journal.json wajib mendaftarkan migrasi 0015_*');

    const ephemeralDbName = `sangray_fresh_test_${Date.now()}`;
    const adminUrl = new URL(databaseUrl);
    adminUrl.pathname = '/postgres';
    const adminPool = new Pool({ connectionString: adminUrl.toString() });

    const freshUrl = new URL(databaseUrl);
    freshUrl.pathname = `/${ephemeralDbName}`;
    let freshPool: Pool | null = null;

    try {
      await adminPool.query(`CREATE DATABASE "${ephemeralDbName}"`);
      freshPool = new Pool({ connectionString: freshUrl.toString() });

      for (const entry of journal.entries) {
        const sqlPath = path.resolve(ROOT_DIR, `src/database/migrations/${entry.tag}.sql`);
        const raw = fs.readFileSync(sqlPath, 'utf8');
        const stmts = raw
          .split('--> statement-breakpoint')
          .map((s) => s.trim())
          .filter(Boolean);
        for (const stmt of stmts) {
          await freshPool.query(stmt);
        }
      }

      const tblRes = await freshPool.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt FROM pg_tables WHERE schemaname = 'public'`,
      );
      assert.equal(tblRes.rows[0]?.cnt, 33, 'Fresh DB wajib membentuk tepat 33 tabel');

      const pmRes = await freshPool.query<{ code: string }>(
        `SELECT code FROM payment_methods ORDER BY code`,
      );
      assert.deepEqual(
        pmRes.rows.map((r) => r.code),
        ['bank_transfer', 'cash', 'cash_pickup', 'gopay_qris'],
        'Fresh DB wajib langsung memiliki 4 payment_methods standar ADR-013',
      );

      const colRes = await freshPool.query<{
        table_name: string;
        column_name: string;
        character_maximum_length: number | null;
      }>(`
        SELECT table_name, column_name, character_maximum_length
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND (
            (table_name = 'deliveries' AND column_name = 'delivery_type')
            OR (table_name = 'promotions' AND column_name = 'applicable_courier')
            OR (table_name = 'admin_users' AND column_name = 'failed_login_attempts')
            OR (table_name = 'couriers' AND column_name = 'admin_user_id')
          )
      `);
      assert.equal(colRes.rows.length, 4);

      const fkRes = await freshPool.query<{ confdeltype: string }>(`
        SELECT c.confdeltype::text AS confdeltype
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.contype = 'f'
          AND c.conrelid = 'public.promotions'::regclass
          AND a.attname = 'po_batch_id'
      `);
      assert.equal(fkRes.rows[0]?.confdeltype, 'r');
    } finally {
      if (freshPool) {
        await freshPool.end();
      }
      await adminPool.query(`DROP DATABASE IF EXISTS "${ephemeralDbName}"`).catch(() => undefined);
      await adminPool.end();
    }
  });
});
