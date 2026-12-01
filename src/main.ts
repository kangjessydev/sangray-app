import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { BigIntSerializerInterceptor, GlobalExceptionFilter } from './common/http.common';

const DEFAULT_DEV_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

export function resolveTrustProxySetting(
  raw: string | undefined,
  isProd: boolean,
): number | boolean {
  const trimmed = raw?.trim().toLowerCase();
  if (!trimmed) {
    return isProd ? 1 : false;
  }
  if (trimmed === 'false' || trimmed === '0') {
    return false;
  }
  if (trimmed === 'true') {
    return 1;
  }
  const hops = Number(trimmed);
  if (Number.isInteger(hops) && hops > 0) {
    return hops;
  }
  return isProd ? 1 : false;
}

export function resolveAllowedCorsOrigins(corsOriginRaw: string, isProd: boolean): string[] {
  const parsed = corsOriginRaw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (isProd) {
    if (parsed.length === 0 || parsed.includes('*')) {
      throw new Error(
        'CORS_ORIGIN wajib berisi whitelist origin eksplisit (tanpa *) saat NODE_ENV=production',
      );
    }
    return Array.from(new Set(parsed));
  }

  const explicitNonWildcard = parsed.filter((o) => o !== '*');
  return Array.from(new Set([...DEFAULT_DEV_CORS_ORIGINS, ...explicitNonWildcard]));
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  const config = app.get(ConfigService);
  const isProd = config.get<string>('NODE_ENV', 'development') === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', resolveTrustProxySetting(config.get<string>('TRUST_PROXY'), isProd));
  app.useBodyParser('json', { limit: '3mb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '3mb' });
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(cookieParser());

  const corsOriginRaw = config.get<string>('CORS_ORIGIN', '').trim();
  const allowedOrigins = resolveAllowedCorsOrigins(corsOriginRaw, isProd);
  const allowedOriginSet = new Set(allowedOrigins);

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.trim().replace(/\/+$/, '');
      if (allowedOriginSet.has(normalized)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  });

  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new BigIntSerializerInterceptor());
  app.enableShutdownHooks();

  const port = config.get<number>('PORT', 3000);
  await app.listen(port);
  // Jaga koneksi keep-alive lebih lama dari idle timeout Cloudflare (100 detik) untuk SSE
  const httpServer = app.getHttpServer() as { keepAliveTimeout?: number; headersTimeout?: number };
  httpServer.keepAliveTimeout = 120_000;
  httpServer.headersTimeout = 125_000;
  logger.log(`Server berjalan pada http://localhost:${port}/api/v1`);
}
if (require.main === module) {
  void bootstrap();
}
