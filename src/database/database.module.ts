import { Global, Inject, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { z } from 'zod';
import * as schema from './schema';

export const PG_POOL = Symbol('PG_POOL');
export const DRIZZLE_DB = Symbol('DRIZZLE_DB');
export type DrizzleDb = NodePgDatabase<typeof schema>;

const LOCAL_DB_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const WEAK_SECRET_PATTERNS = [
  'replace-with',
  'changeme',
  'secret-key',
  'default-secret',
  'your-secret',
  'example',
];
const STRICT_SSL_MODES = new Set(['require', 'verify-ca', 'verify-full']);

function parsePostgresUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function resolvePoolSslOption(
  connectionString: string,
  nodeEnv: string | undefined,
  databaseSsl: string | undefined,
): { rejectUnauthorized: boolean } | undefined {
  if (databaseSsl === 'true') {
    return { rejectUnauthorized: true };
  }
  if (databaseSsl === 'false') {
    return undefined;
  }
  const parsed = parsePostgresUrl(connectionString);
  const sslMode = parsed?.searchParams.get('sslmode')?.toLowerCase() ?? '';
  if (STRICT_SSL_MODES.has(sslMode)) {
    return { rejectUnauthorized: true };
  }
  const isProd = (nodeEnv ?? '').toLowerCase() === 'production';
  if (isProd && parsed && !LOCAL_DB_HOSTS.has(parsed.hostname.toLowerCase())) {
    return { rejectUnauthorized: true };
  }
  return undefined;
}

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL wajib diisi'),
    DATABASE_SSL: z.enum(['true', 'false']).optional(),
    APP_TIMEZONE: z.string().min(1).default('Asia/Jakarta'),
    CORS_ORIGIN: z.string().default(''),
    AUTH_SECRET: z.string().optional(),
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    VAPID_SUBJECT: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const parsedDbUrl = parsePostgresUrl(data.DATABASE_URL);
    if (!parsedDbUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL harus berupa URL PostgreSQL yang valid (postgres:// atau postgresql://)',
      });
    }

    if (data.NODE_ENV === 'production') {
      const secret = data.AUTH_SECRET?.trim() ?? '';
      const lowerSecret = secret.toLowerCase();
      const hasPlaceholder = WEAK_SECRET_PATTERNS.some((pattern) => lowerSecret.includes(pattern));
      const uniqueChars = new Set(secret).size;

      if (secret.length < 32 || hasPlaceholder || uniqueChars < 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['AUTH_SECRET'],
          message:
            'AUTH_SECRET wajib diisi minimal 32 karakter acak kuat (bukan placeholder dan minimal 10 karakter unik) saat NODE_ENV=production',
        });
      }

      if (parsedDbUrl && !LOCAL_DB_HOSTS.has(parsedDbUrl.hostname.toLowerCase())) {
        const sslMode = parsedDbUrl.searchParams.get('sslmode')?.toLowerCase() ?? '';
        const sslDisabled = data.DATABASE_SSL === 'false' || sslMode === 'disable';
        const sslEnforced = data.DATABASE_SSL === 'true' || STRICT_SSL_MODES.has(sslMode);
        if (sslDisabled || !sslEnforced) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['DATABASE_URL'],
            message:
              'Koneksi PostgreSQL remote di production wajib mengaktifkan TLS/SSL (sslmode=require/verify-full atau DATABASE_SSL=true)',
          });
        }
      }

      const corsOrigins = data.CORS_ORIGIN.split(',')
        .map((o) => o.trim())
        .filter(Boolean);
      if (corsOrigins.length === 0 || corsOrigins.includes('*')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ORIGIN'],
          message:
            'CORS_ORIGIN wajib berisi whitelist origin eksplisit (tidak boleh kosong atau *) saat NODE_ENV=production',
        });
      }
    }
  });

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Konfigurasi environment (.env) tidak valid: ${formatted}`);
  }
  return parsed.data;
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Pool => {
        const connectionString = config.getOrThrow<string>('DATABASE_URL');
        const nodeEnv = config.get<string>('NODE_ENV');
        const databaseSsl = config.get<string>('DATABASE_SSL');
        const ssl = resolvePoolSslOption(connectionString, nodeEnv, databaseSsl);
        const poolLogger = new Logger('PG_POOL');

        const pool = new Pool({
          connectionString,
          max: 10,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 5_000,
          statement_timeout: 15_000,
          query_timeout: 15_000,
          lock_timeout: 5_000,
          idle_in_transaction_session_timeout: 30_000,
          keepAlive: true,
          keepAliveInitialDelayMillis: 10_000,
          application_name: 'sangray-api',
          ...(ssl ? { ssl } : {}),
        });

        pool.on('error', (err: Error & { code?: string }) => {
          poolLogger.error(
            `PostgreSQL idle client error${err.code ? ` [${err.code}]` : ''}: ${err.message}`,
          );
        });

        return pool;
      },
    },
    {
      provide: DRIZZLE_DB,
      inject: [PG_POOL],
      useFactory: (pool: Pool): DrizzleDb => {
        return drizzle(pool, { schema });
      },
    },
  ],
  exports: [PG_POOL, DRIZZLE_DB],
})
export class DatabaseModule implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseModule.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onModuleDestroy(): Promise<void> {
    this.logger.log('Menutup pool koneksi PostgreSQL...');
    await this.pool.end();
  }
}
