import {
  ArgumentsHost,
  BadRequestException,
  CallHandler,
  Catch,
  ExceptionFilter,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NestInterceptor,
  PipeTransform,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ZodSchema } from 'zod';

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      const detailedSummary = details
        .map((d) => (d.field ? `${d.field}: ${d.message}` : d.message))
        .join('; ');
      throw new BadRequestException({
        message: `Validasi input gagal: ${detailedSummary}`,
        details,
      });
    }
    return result.data;
  }
}

export function serializeBigInt(value: unknown): unknown {
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(serializeBigInt);
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = serializeBigInt(v);
    }
    return out;
  }
  return value;
}

@Injectable()
export class BigIntSerializerInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((data) => serializeBigInt(data)));
  }
}

export function sanitizeUrlForLog(rawUrl?: string): string {
  if (!rawUrl) return '';
  return rawUrl.replace(
    /([?&](?:token|accessToken|access_token|password|secret)=)([^&#]*)/gi,
    '$1[REDACTED]',
  );
}

export function extractPgErrorMeta(exception: unknown): {
  code: string;
  table?: string;
  constraint?: string;
} | null {
  let current: unknown = exception;
  for (let depth = 0; depth < 3 && current && typeof current === 'object'; depth++) {
    const obj = current as Record<string, unknown>;
    if (typeof obj.code === 'string' && /^[0-9A-Z]{5}$/.test(obj.code)) {
      return {
        code: obj.code,
        table: typeof obj.table === 'string' ? obj.table : undefined,
        constraint: typeof obj.constraint === 'string' ? obj.constraint : undefined,
      };
    }
    current = obj.cause;
  }
  return null;
}

export function extractPgErrorCode(exception: unknown): string | null {
  return extractPgErrorMeta(exception)?.code ?? null;
}

export function mapPostgresError(
  exception: unknown,
): { status: number; message: string; code: string } | null {
  const code = extractPgErrorCode(exception);
  if (!code) return null;

  switch (code) {
    case '23505':
      return {
        status: HttpStatus.CONFLICT,
        message: 'Data sudah terdaftar atau melanggar aturan keunikan',
        code,
      };
    case '23503':
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Referensi data terkait tidak ditemukan atau tidak valid',
        code,
      };
    case '23514':
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Data tidak memenuhi aturan validasi database',
        code,
      };
    case '22P02':
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Format parameter atau identitas data tidak valid',
        code,
      };
    case '22008':
    case '22007':
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Format atau nilai tanggal/waktu tidak valid',
        code,
      };
    case '22003':
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Nilai angka melebihi batas yang diizinkan database',
        code,
      };
    default:
      return null;
  }
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<{ status: (code: number) => { json: (body: unknown) => void } }>();
    const request = ctx.getRequest<{ url?: string; method?: string }>();
    const safeUrl = sanitizeUrlForLog(request.url);

    const isHttp = exception instanceof HttpException;
    const pgMapped = !isHttp ? mapPostgresError(exception) : null;

    const status = isHttp
      ? exception.getStatus()
      : pgMapped
        ? pgMapped.status
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const rawResponse = isHttp ? exception.getResponse() : null;

    let message = pgMapped ? pgMapped.message : 'Terjadi kesalahan internal pada server';
    let details: unknown = undefined;

    if (typeof rawResponse === 'string') {
      message = rawResponse;
    } else if (rawResponse !== null && typeof rawResponse === 'object') {
      const obj = rawResponse as Record<string, unknown>;
      if (typeof obj.message === 'string') message = obj.message;
      else if (Array.isArray(obj.message)) message = obj.message.join(', ');
      if (obj.details !== undefined) details = obj.details;
    }

    if (pgMapped) {
      const pgMeta = extractPgErrorMeta(exception);
      const pgDetail = [
        pgMeta?.table ? `table=${pgMeta.table}` : null,
        pgMeta?.constraint ? `constraint=${pgMeta.constraint}` : null,
      ]
        .filter(Boolean)
        .join(', ');
      this.logger.warn(
        `Database error (${pgMapped.code}${pgDetail ? `, ${pgDetail}` : ''}) mapped to ${pgMapped.status} on ${request.method ?? 'UNKNOWN'} ${safeUrl}`,
      );
    } else if (!isHttp) {
      this.logger.error(
        `Unhandled error on ${request.method ?? 'UNKNOWN'} ${safeUrl}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      statusCode: status,
      error: HttpStatus[status] ?? 'ERROR',
      message,
      ...(details !== undefined ? { details } : {}),
      timestamp: new Date().toISOString(),
      path: safeUrl,
    });
  }
}
