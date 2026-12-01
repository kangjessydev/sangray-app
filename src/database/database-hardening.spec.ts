import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { DatabaseModule, PG_POOL, validateEnv } from './database.module';

const STRONG_SECRET = 'k9M#pQ2xL7vN4wR8zT1yB6cF3hJ5mS0d';
const PROD_TLS_URL = 'postgresql://sangray_app:s3cr3t@db.prod.example.com:5432/cafe_ordering?sslmode=require';
const LOCAL_DEV_URL = 'postgresql://postgres:postgres@localhost:5432/cafe_ordering';

function createPoolFromModuleFactory(envMap: Record<string, string | undefined>): Pool {
  const providers = Reflect.getMetadata('providers', DatabaseModule) as Array<{
    provide: unknown;
    useFactory?: (...args: unknown[]) => unknown;
  }>;
  const pgPoolProvider = providers.find((p) => p.provide === PG_POOL);
  assert.ok(pgPoolProvider && typeof pgPoolProvider.useFactory === 'function', 'PG_POOL provider harus ada');

  const configStub = {
    get<T = unknown>(key: string): T | undefined {
      return envMap[key] as T | undefined;
    },
    getOrThrow<T = unknown>(key: string): T {
      const val = envMap[key];
      if (val === undefined) {
        throw new Error(`Missing env key: ${key}`);
      }
      return val as T;
    },
  };

  return pgPoolProvider.useFactory(configStub) as Pool;
}

describe('Batch P1-A — Database Hardening (Strict Red-First TDD, role-tester Mode A)', () => {
  describe('[SEC-13] AUTH_SECRET Production Guard', () => {
    it('menolak placeholder .env.example, changeme, dan secret berentropi rendah saat NODE_ENV=production', () => {
      const weakSecrets = [
        'replace-with-at-least-32-chars-random-secret-key',
        'changeme-super-secret-placeholder-12345',
        'a'.repeat(48),
      ];

      for (const weak of weakSecrets) {
        assert.throws(
          () =>
            validateEnv({
              NODE_ENV: 'production',
              DATABASE_URL: PROD_TLS_URL,
              CORS_ORIGIN: 'https://sangray.id',
              AUTH_SECRET: weak,
            }),
          /AUTH_SECRET|placeholder|entropi|lemah/i,
          `AUTH_SECRET lemah/placeholder "${weak}" wajib ditolak di production`,
        );
      }
    });

    it('menerima AUTH_SECRET acak kuat >= 32 karakter saat NODE_ENV=production', () => {
      const env = validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: PROD_TLS_URL,
        CORS_ORIGIN: 'https://sangray.id',
        AUTH_SECRET: STRONG_SECRET,
      });
      assert.equal(env.NODE_ENV, 'production');
      assert.equal(env.AUTH_SECRET, STRONG_SECRET);
    });
  });

  describe('[SEC-03] Validasi DATABASE_URL & Penegakan TLS/SSL Produksi', () => {
    it('menolak DATABASE_URL non-PostgreSQL atau invalid', () => {
      assert.throws(
        () =>
          validateEnv({
            NODE_ENV: 'development',
            DATABASE_URL: 'not-a-postgres-url',
          }),
        /DATABASE_URL/i,
      );
    });

    it('menolak DATABASE_URL remote tanpa sslmode=require/verify-full atau DATABASE_SSL=true saat NODE_ENV=production', () => {
      assert.throws(
        () =>
          validateEnv({
            NODE_ENV: 'production',
            DATABASE_URL: 'postgresql://u:p@db.prod.example.com:5432/cafe_ordering',
            CORS_ORIGIN: 'https://sangray.id',
            AUTH_SECRET: STRONG_SECRET,
          }),
        /TLS|SSL|sslmode|DATABASE_SSL/i,
      );

      assert.throws(
        () =>
          validateEnv({
            NODE_ENV: 'production',
            DATABASE_URL: 'postgresql://u:p@db.prod.example.com:5432/cafe_ordering?sslmode=disable',
            CORS_ORIGIN: 'https://sangray.id',
            AUTH_SECRET: STRONG_SECRET,
          }),
        /TLS|SSL|sslmode|disable/i,
      );
    });

    it('menerima DATABASE_URL dengan ?sslmode=require atau DATABASE_SSL=true di production serta localhost di development', () => {
      const prodWithParam = validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: PROD_TLS_URL,
        CORS_ORIGIN: 'https://sangray.id',
        AUTH_SECRET: STRONG_SECRET,
      });
      assert.equal(prodWithParam.NODE_ENV, 'production');

      const prodWithFlag = validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://u:p@db.prod.example.com:5432/cafe_ordering',
        DATABASE_SSL: 'true',
        CORS_ORIGIN: 'https://sangray.id',
        AUTH_SECRET: STRONG_SECRET,
      });
      assert.equal(prodWithFlag.NODE_ENV, 'production');

      const devLocal = validateEnv({
        NODE_ENV: 'development',
        DATABASE_URL: LOCAL_DEV_URL,
      });
      assert.equal(devLocal.NODE_ENV, 'development');
    });
  });

  describe('[BUG-04] / [SEC-04] / [BUG-10] PG_POOL Error Listener, Timeouts, KeepAlive & SSL', () => {
    it('PG_POOL memasang listener pool.on("error") agar error koneksi idle tidak meng-crash proses Node.js', async () => {
      const pool = createPoolFromModuleFactory({
        NODE_ENV: 'development',
        DATABASE_URL: LOCAL_DEV_URL,
      });

      try {
        assert.ok(
          pool.listenerCount('error') >= 1,
          'PG_POOL wajib memasang minimal 1 listener error',
        );
        assert.doesNotThrow(() => {
          pool.emit('error', new Error('terminating connection due to administrator command'), {} as never);
        });
      } finally {
        await pool.end();
      }
    });

    it('PG_POOL mengatur statement_timeout, query_timeout, lock_timeout, idle_in_transaction_session_timeout, keepAlive, dan application_name', async () => {
      const pool = createPoolFromModuleFactory({
        NODE_ENV: 'development',
        DATABASE_URL: LOCAL_DEV_URL,
      });

      try {
        const opts = pool.options as unknown as Record<string, unknown>;
        assert.equal(typeof opts.statement_timeout, 'number');
        assert.ok(
          (opts.statement_timeout as number) > 0 && (opts.statement_timeout as number) <= 30_000,
          'statement_timeout wajib (0, 30000] ms',
        );

        assert.equal(typeof opts.query_timeout, 'number');
        assert.ok(
          (opts.query_timeout as number) > 0 && (opts.query_timeout as number) <= 30_000,
          'query_timeout wajib (0, 30000] ms',
        );

        assert.equal(typeof opts.lock_timeout, 'number');
        assert.ok(
          (opts.lock_timeout as number) > 0 && (opts.lock_timeout as number) <= 15_000,
          'lock_timeout wajib (0, 15000] ms',
        );

        assert.equal(typeof opts.idle_in_transaction_session_timeout, 'number');
        assert.ok(
          (opts.idle_in_transaction_session_timeout as number) > 0 &&
            (opts.idle_in_transaction_session_timeout as number) <= 60_000,
          'idle_in_transaction_session_timeout wajib (0, 60000] ms',
        );

        assert.equal(opts.keepAlive, true, 'keepAlive wajib true');
        assert.equal(typeof opts.application_name, 'string');
        assert.ok(
          String(opts.application_name).trim().length > 0,
          'application_name wajib terisi',
        );
      } finally {
        await pool.end();
      }
    });

    it('PG_POOL mengaktifkan opsi ssl (rejectUnauthorized !== false) di production dan non-SSL di localhost development', async () => {
      const prodPool = createPoolFromModuleFactory({
        NODE_ENV: 'production',
        DATABASE_URL: PROD_TLS_URL,
      });
      const devPool = createPoolFromModuleFactory({
        NODE_ENV: 'development',
        DATABASE_URL: LOCAL_DEV_URL,
      });

      try {
        const prodSsl = prodPool.options.ssl as Record<string, unknown> | boolean | undefined;
        assert.ok(prodSsl && typeof prodSsl === 'object', 'PG_POOL production wajib mengatur ssl object');
        assert.notEqual(
          prodSsl.rejectUnauthorized,
          false,
          'rejectUnauthorized tidak boleh false di production',
        );

        assert.equal(Boolean(devPool.options.ssl), false, 'Localhost dev tidak memaksa SSL');
      } finally {
        await prodPool.end();
        await devPool.end();
      }
    });
  });
});
