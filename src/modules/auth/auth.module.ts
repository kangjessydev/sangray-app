import {
  Body,
  CanActivate,
  Controller,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Module,
  OnModuleInit,
  Post,
  Req,
  Res,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Throttle } from '@nestjs/throttler';
import { and, eq, sql } from 'drizzle-orm';
import type { CookieOptions, Response } from 'express';
import { createHmac, randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ZodValidationPipe } from '../../common/http.common';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import { adminUsers } from '../../database/schema';
import { LoginDto, loginSchema, StaffRole, StaffUiRole } from './auth.dto';

const scryptAsync = promisify(scrypt);

export const SANGRAY_STAFF_COOKIE = 'sangray_staff_session';
export const STAFF_SESSION_TTL_SECONDS = 7 * 24 * 3600;
export const ROLES_METADATA_KEY = 'sangray_roles';
export const DEFAULT_DEV_AUTH_SECRET = 'sangray-default-secure-auth-secret-key-2026';
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DUMMY_SALT = '00112233445566778899aabbccddeeff';
const DUMMY_PASSWORD_HASH = `${DUMMY_SALT}:${scryptSync('sangray-dummy-timing-guard-v1', DUMMY_SALT, 64).toString('hex')}`;

export function mapStaffUiRole(role: string): StaffUiRole {
  return role === 'owner' ? 'ADMIN' : 'COURIER';
}

export function buildStaffCookieOptions(isProd: boolean, maxAgeMs?: number): CookieOptions {
  const options: CookieOptions = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
  };
  if (typeof maxAgeMs === 'number') {
    options.maxAge = maxAgeMs;
  }
  return options;
}

export function safeTimingEqual(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const keyBuffer = Buffer.from(key, 'hex');
  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  return safeTimingEqual(keyBuffer, derivedKey);
}

export interface AdminTokenPayload {
  sub: string;
  email: string;
  role: string;
  tv: number;
  exp: number;
}

export function extractStaffSessionCookie(request: AuthenticatedRequest): string | undefined {
  const parsed = request.cookies?.[SANGRAY_STAFF_COOKIE]?.trim();
  if (parsed) {
    return parsed;
  }

  const rawCookieHeader = request.headers?.['cookie'];
  if (!rawCookieHeader) {
    return undefined;
  }

  for (const part of rawCookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key !== SANGRAY_STAFF_COOKIE) continue;
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!rawVal) continue;
    try {
      return decodeURIComponent(rawVal);
    } catch {
      return rawVal;
    }
  }

  return undefined;
}

export interface AdminProfile {
  id: string;
  email: string;
  fullName: string;
  name: string;
  role: string;
  uiRole: StaffUiRole;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface AuthenticatedRequest {
  url?: string;
  headers: Record<string, string | undefined>;
  cookies?: Record<string, string | undefined>;
  user?: AdminProfile;
  adminUser?: AdminProfile;
}

export const Roles = (...roles: StaffRole[]) => SetMetadata(ROLES_METADATA_KEY, roles);

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private readonly secret: string;
  private readonly prodEnv: boolean;

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    private readonly config: ConfigService,
  ) {
    const rawNodeEnv = this.config.get<string>('NODE_ENV', process.env.NODE_ENV ?? '');
    const nodeEnv = (rawNodeEnv ?? '').trim().toLowerCase();
    this.prodEnv = nodeEnv !== 'development' && nodeEnv !== 'test';

    const configuredSecret = this.config.get<string>('AUTH_SECRET')?.trim();
    const isTooShortForProd = this.prodEnv && (!configuredSecret || configuredSecret.length < 32);
    if (!configuredSecret || configuredSecret === DEFAULT_DEV_AUTH_SECRET || isTooShortForProd) {
      if (this.prodEnv) {
        throw new Error(
          'AUTH_SECRET wajib diatur dengan nilai rahasia yang kuat (minimal 32 karakter) pada mode non-development/test',
        );
      }
      this.logger.warn(
        'AUTH_SECRET tidak diatur atau masih memakai nilai default development. Wajib ganti sebelum produksi!',
      );
      this.secret = DEFAULT_DEV_AUTH_SECRET;
    } else {
      this.secret = configuredSecret;
    }
  }

  isProduction(): boolean {
    return this.prodEnv;
  }

  async onModuleInit(): Promise<void> {
    if (this.prodEnv || process.env.DISABLE_AUTO_SEED === 'true') {
      return;
    }

    const [{ total }] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(adminUsers);

    if (total === 0) {
      this.logger.log('Tabel admin_users kosong (mode non-production). Membuat akun bootstrap owner...');
      const defaultEmail = 'owner@sangray.id';
      const defaultPassword = 'AdminSangray2026!';
      const passwordHash = await hashPassword(defaultPassword);

      await this.db
        .insert(adminUsers)
        .values({
          email: defaultEmail,
          passwordHash,
          fullName: 'Owner Sangray',
          role: 'owner',
          isActive: true,
        })
        .onConflictDoNothing();

      this.logger.warn(
        `Akun bootstrap owner development dibuat (${defaultEmail}). Jangan gunakan kredensial default di produksi.`,
      );
    }
  }

  createToken(
    user: Pick<typeof adminUsers.$inferSelect, 'id' | 'email' | 'role'> & {
      tokenVersion?: number;
    },
    expiresInSeconds = STAFF_SESSION_TTL_SECONDS,
  ): string {
    const payload: AdminTokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tv: typeof user.tokenVersion === 'number' ? user.tokenVersion : 0,
      exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
    };
    const b64Payload = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = createHmac('sha256', this.secret).update(b64Payload).digest('base64url');
    return `${b64Payload}.${signature}`;
  }

  verifyToken(token: string): AdminTokenPayload | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [b64Payload, signature] = parts;
    if (!b64Payload || !signature) return null;

    const expectedSig = createHmac('sha256', this.secret).update(b64Payload).digest('base64url');
    if (!safeTimingEqual(Buffer.from(signature, 'utf8'), Buffer.from(expectedSig, 'utf8'))) {
      return null;
    }

    try {
      const payload = JSON.parse(
        Buffer.from(b64Payload, 'base64url').toString('utf8'),
      ) as AdminTokenPayload;
      if (typeof payload.sub !== 'string' || !UUID_REGEX.test(payload.sub)) {
        return null;
      }
      const nowSec = Math.floor(Date.now() / 1000);
      if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
        return null;
      }
      if (typeof payload.tv !== 'number' || !Number.isInteger(payload.tv) || payload.tv < 0) {
        return null;
      }
      return payload;
    } catch {
      return null;
    }
  }

  async login(dto: LoginDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const [user] = await this.db
      .select()
      .from(adminUsers)
      .where(sql`lower(${adminUsers.email}) = lower(${normalizedEmail})`);

    if (!user || !user.isActive) {
      await verifyPassword(dto.password, DUMMY_PASSWORD_HASH);
      this.logger.warn(`[AUDIT] auth_login_failed reason=invalid_credentials email=${normalizedEmail}`);
      throw new UnauthorizedException('Email atau password salah');
    }

    const now = new Date();
    if (user.lockedUntil instanceof Date && user.lockedUntil.getTime() > now.getTime()) {
      this.logger.warn(
        `[AUDIT] auth_login_blocked reason=account_locked userId=${user.id} email=${user.email}`,
      );
      throw new HttpException(
        'Terlalu banyak percobaan login gagal. Akun dikunci sementara selama 15 menit.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const isMatch = await verifyPassword(dto.password, user.passwordHash);
    if (!isMatch) {
      const nextLockUntil = new Date(now.getTime() + LOCKOUT_DURATION_MS);
      await this.db
        .update(adminUsers)
        .set({
          failedLoginAttempts: sql`${adminUsers.failedLoginAttempts} + 1`,
          lockedUntil: sql`CASE WHEN ${adminUsers.failedLoginAttempts} + 1 >= ${MAX_FAILED_LOGIN_ATTEMPTS} THEN ${nextLockUntil.toISOString()}::timestamptz ELSE ${adminUsers.lockedUntil} END`,
          updatedAt: now,
        })
        .where(eq(adminUsers.id, user.id));
      this.logger.warn(
        `[AUDIT] auth_login_failed reason=wrong_password userId=${user.id} email=${user.email}`,
      );
      throw new UnauthorizedException('Email atau password salah');
    }

    try {
      await this.db
        .update(adminUsers)
        .set({
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: now,
          updatedAt: now,
        })
        .where(eq(adminUsers.id, user.id));
    } catch (err) {
      this.logger.warn(
        `Gagal memperbarui metadata login userId=${user.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    this.logger.log(`[AUDIT] auth_login_success userId=${user.id} email=${user.email} role=${user.role}`);

    const token = this.createToken(user, STAFF_SESSION_TTL_SECONDS);
    return {
      token,
      expiresIn: STAFF_SESSION_TTL_SECONDS,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        name: user.fullName,
        role: user.role,
        uiRole: mapStaffUiRole(user.role),
      },
    };
  }

  async validateSessionUser(id: string, expectedTokenVersion: number): Promise<AdminProfile> {
    const [user] = await this.db
      .select({
        id: adminUsers.id,
        email: adminUsers.email,
        fullName: adminUsers.fullName,
        role: adminUsers.role,
        isActive: adminUsers.isActive,
        tokenVersion: adminUsers.tokenVersion,
        lastLoginAt: adminUsers.lastLoginAt,
        createdAt: adminUsers.createdAt,
      })
      .from(adminUsers)
      .where(eq(adminUsers.id, id));

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Akun staf tidak ditemukan atau telah dinonaktifkan');
    }

    const currentVersion = typeof user.tokenVersion === 'number' ? user.tokenVersion : 0;
    if (currentVersion !== expectedTokenVersion) {
      throw new UnauthorizedException('Sesi telah dicabut atau kedaluwarsa. Silakan login kembali.');
    }

    const { tokenVersion: _hiddenTokenVersion, ...profileFields } = user;
    return {
      ...profileFields,
      name: profileFields.fullName,
      uiRole: mapStaffUiRole(profileFields.role),
    };
  }

  async revokeSession(userId: string, expectedTokenVersion: number): Promise<void> {
    await this.db
      .update(adminUsers)
      .set({
        tokenVersion: sql`${adminUsers.tokenVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(adminUsers.id, userId), eq(adminUsers.tokenVersion, expectedTokenVersion)));
    this.logger.log(`[AUDIT] auth_logout userId=${userId} expectedTokenVersion=${expectedTokenVersion}`);
  }
}

@Injectable()
export class AdminAuthGuard implements CanActivate {
  private readonly logger = new Logger(AdminAuthGuard.name);

  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const path = request?.url ?? 'unknown';

    // Fix-14 (F-M01): Cookie-only auth (HttpOnly sangray_staff_session). Header Authorization: Bearer ditolak.
    const token = extractStaffSessionCookie(request);
    if (!token) {
      this.logger.warn(`[AUDIT] auth_guard_rejected reason=missing_cookie path=${path}`);
      throw new UnauthorizedException('Sesi autentikasi wajib disertakan');
    }

    const payload = this.authService.verifyToken(token);
    if (!payload) {
      this.logger.warn(`[AUDIT] auth_guard_rejected reason=invalid_or_expired_token path=${path}`);
      throw new UnauthorizedException('Token tidak valid atau telah kedaluwarsa');
    }

    const user = await this.authService.validateSessionUser(payload.sub, payload.tv);
    request.user = user;
    request.adminUser = user;
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<StaffRole[]>(ROLES_METADATA_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const path = request?.url ?? 'unknown';

    if (!requiredRoles || requiredRoles.length === 0) {
      this.logger.warn(`[AUDIT] rbac_denied reason=missing_roles_metadata path=${path}`);
      throw new ForbiddenException('Akses ditolak: konfigurasi role endpoint tidak ditemukan');
    }

    const user = request.adminUser ?? request.user;
    if (!user) {
      this.logger.warn(`[AUDIT] rbac_denied reason=missing_user path=${path}`);
      throw new UnauthorizedException('Sesi autentikasi tidak ditemukan');
    }

    if (!requiredRoles.includes(user.role as StaffRole)) {
      this.logger.warn(
        `[AUDIT] rbac_denied userId=${user.id} role=${user.role} required=${requiredRoles.join(',')} path=${path}`,
      );
      throw new ForbiddenException('Peran akun Anda tidak memiliki izin untuk mengakses resource ini');
    }

    return true;
  }
}

export const ExecutionContextUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return req.adminUser ?? req.user;
  },
);

@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto);
    const isProd = this.authService.isProduction();

    res.cookie(
      SANGRAY_STAFF_COOKIE,
      result.token,
      buildStaffCookieOptions(isProd, result.expiresIn * 1000),
    );

    return {
      authenticated: true,
      expiresIn: result.expiresIn,
      user: result.user,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = extractStaffSessionCookie(req);
    try {
      if (token) {
        const payload = this.authService.verifyToken(token);
        if (payload) {
          await this.authService.revokeSession(payload.sub, payload.tv);
        }
      }
    } finally {
      res.clearCookie(SANGRAY_STAFF_COOKIE, buildStaffCookieOptions(this.authService.isProduction()));
    }
    return { ok: true };
  }

  @Get('me')
  @UseGuards(AdminAuthGuard)
  me(@ExecutionContextUser() user: AdminProfile) {
    return user;
  }
}

@Module({
  controllers: [AdminAuthController],
  providers: [AuthService, AdminAuthGuard, RolesGuard],
  exports: [AuthService, AdminAuthGuard, RolesGuard],
})
export class AuthModule {}
