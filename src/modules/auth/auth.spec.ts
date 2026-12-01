import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Controller, Get, INestApplication, Module, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { GlobalExceptionFilter } from '../../common/http.common';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import {
  AdminAuthController,
  AdminAuthGuard,
  AdminProfile,
  AuthService,
  DEFAULT_DEV_AUTH_SECRET,
  ExecutionContextUser,
  hashPassword,
  mapStaffUiRole,
  Roles,
  RolesGuard,
  safeTimingEqual,
  SANGRAY_STAFF_COOKIE,
  verifyPassword,
} from './auth.module';

interface MockAdminRow {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: 'owner' | 'manager' | 'staff' | 'courier';
  isActive: boolean;
  tokenVersion: number;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function createMockDb(users: MockAdminRow[]): DrizzleDb {
  const mockDb = {
    select(fields?: Record<string, unknown>) {
      return {
        from() {
          const hasTotal = Boolean(fields && 'total' in fields);
          if (hasTotal) {
            return Promise.resolve([{ total: users.length }]);
          }
          return {
            where() {
              // Filter dijalankan berdasarkan konteks pemanggilan di bawah via closure sederhana
              return Promise.resolve(users);
            },
          };
        },
      };
    },
    update() {
      return {
        set() {
          return {
            where() {
              return Promise.resolve([]);
            },
          };
        },
      };
    },
    insert() {
      return {
        values() {
          return Promise.resolve([]);
        },
      };
    },
  };
  return mockDb as unknown as DrizzleDb;
}

/**
 * Mock DB yang membedakan lookup email (login) vs id (getAdminProfile)
 * berdasarkan parameter SQL/eq Drizzle secara deterministik untuk test HTTP.
 */
function createStatefulMockDb(users: MockAdminRow[]): DrizzleDb {
  const extractParam = (condition: unknown): string | null => {
    const queue: unknown[] = [condition];
    const visited = new Set<unknown>();
    while (queue.length > 0) {
      const current = queue.shift();
      if (typeof current === 'string') {
        return current;
      }
      if (!current || typeof current !== 'object' || visited.has(current)) continue;
      visited.add(current);
      if ('value' in current && typeof (current as { value: unknown }).value === 'string') {
        return (current as { value: string }).value;
      }
      if ('queryChunks' in current && Array.isArray((current as { queryChunks: unknown[] }).queryChunks)) {
        for (const chunk of (current as { queryChunks: unknown[] }).queryChunks) {
          queue.push(chunk);
        }
      }
    }
    return null;
  };

  const mockDb = {
    select(fields?: Record<string, unknown>) {
      return {
        from() {
          if (fields && 'total' in fields) {
            return Promise.resolve([{ total: users.length }]);
          }
          return {
            where(condition: unknown) {
              const target = extractParam(condition)?.toLowerCase();
              if (!target) return Promise.resolve([]);
              const matched = users.filter(
                (u) => u.email.toLowerCase() === target || u.id.toLowerCase() === target,
              );
              return Promise.resolve(matched);
            },
          };
        },
      };
    },
    update() {
      return {
        set(values?: Record<string, unknown>) {
          return {
            where(condition: unknown) {
              const target = extractParam(condition)?.toLowerCase();
              if (target && values && 'tokenVersion' in values) {
                for (const u of users) {
                  if (u.id.toLowerCase() === target) {
                    u.tokenVersion += 1;
                  }
                }
              }
              return Promise.resolve([]);
            },
          };
        },
      };
    },
    insert() {
      return {
        values() {
          return Promise.resolve([]);
        },
      };
    },
  };

  return mockDb as unknown as DrizzleDb;
}

@Controller('admin/rbac-test')
class RbacTestController {
  @Get('admin-only')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner', 'manager', 'staff')
  adminOnly(@ExecutionContextUser() user: AdminProfile) {
    return { area: 'admin', role: user.role, uiRole: user.uiRole };
  }

  @Get('courier-only')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('courier')
  courierOnly(@ExecutionContextUser() user: AdminProfile) {
    return { area: 'courier', role: user.role, uiRole: user.uiRole };
  }
}

function createFakeConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    get<T = string>(key: string, defaultValue?: T): T | undefined {
      const val = values[key];
      return (val !== undefined ? val : defaultValue) as T | undefined;
    },
  } as unknown as ConfigService;
}

function extractCookieHeader(setCookieHeaders: string[], cookieName: string): string | null {
  const matched = setCookieHeaders.find((c) => c.startsWith(`${cookieName}=`));
  if (!matched) return null;
  return matched.split(';')[0] ?? null;
}

describe('Auth Module — HttpOnly Cookie, RolesGuard, & Security Hardening (Tahap E3A)', () => {
  describe('Security Hardening: timingSafeEqual & AUTH_SECRET', () => {
    it('safeTimingEqual tidak melempar RangeError saat panjang buffer berbeda', () => {
      assert.equal(safeTimingEqual(Buffer.from('short'), Buffer.from('much-longer-buffer')), false);
      assert.equal(safeTimingEqual(Buffer.from('same-val'), Buffer.from('same-val')), true);
      assert.equal(safeTimingEqual(Buffer.from('same-val'), Buffer.from('same-vbl')), false);
    });

    it('verifyPassword aman terhadap hash korup dengan panjang berbeda', async () => {
      const validHash = await hashPassword('RahasiaKuat2026!');
      assert.equal(await verifyPassword('RahasiaKuat2026!', validHash), true);
      assert.equal(await verifyPassword('SalahPassword', validHash), false);
      assert.equal(await verifyPassword('RahasiaKuat2026!', 'salt123:abcd'), false);
      assert.equal(await verifyPassword('RahasiaKuat2026!', 'tanpa-pemisah'), false);
    });

    it('verifyToken aman terhadap signature dengan panjang berbeda (tidak melempar RangeError)', () => {
      const config = createFakeConfig({
        NODE_ENV: 'test',
        AUTH_SECRET: 'test-super-secret-key-2026',
      });
      const service = new AuthService(createMockDb([]), config);
      const token = service.createToken({
        id: '11111111-1111-4111-8111-111111111111',
        email: 'owner@sangray.id',
        role: 'owner',
      });
      const [payloadPart] = token.split('.');

      assert.notEqual(service.verifyToken(token), null);
      assert.equal(service.verifyToken(`${payloadPart}.short`), null);
      assert.equal(service.verifyToken(`${payloadPart}.${'x'.repeat(200)}`), null);
      assert.equal(service.verifyToken('invalid-token-without-dot'), null);
    });

    it('menolak start di NODE_ENV=production bila AUTH_SECRET kosong atau memakai default dev', () => {
      const prodEmptyConfig = createFakeConfig({ NODE_ENV: 'production' });
      assert.throws(
        () => new AuthService(createMockDb([]), prodEmptyConfig),
        /AUTH_SECRET wajib diatur/i,
      );

      const prodDefaultConfig = createFakeConfig({
        NODE_ENV: 'production',
        AUTH_SECRET: DEFAULT_DEV_AUTH_SECRET,
      });
      assert.throws(
        () => new AuthService(createMockDb([]), prodDefaultConfig),
        /AUTH_SECRET wajib diatur/i,
      );

      const prodValidConfig = createFakeConfig({
        NODE_ENV: 'production',
        AUTH_SECRET: 'prod-very-strong-random-secret-key-987654',
      });
      const prodService = new AuthService(createMockDb([]), prodValidConfig);
      assert.equal(prodService.isProduction(), true);
    });

    it('mapStaffUiRole memetakan courier -> COURIER dan role lain -> ADMIN', () => {
      assert.equal(mapStaffUiRole('courier'), 'COURIER');
      assert.equal(mapStaffUiRole('owner'), 'ADMIN');
      assert.equal(mapStaffUiRole('manager'), 'ADMIN');
      assert.equal(mapStaffUiRole('staff'), 'ADMIN');
    });
  });

  describe('HTTP Flow: HttpOnly Cookie Login, Guard, Logout, & RolesGuard', () => {
    let app: INestApplication;
    let baseUrl: string;
    let ownerCookie: string;
    let ownerRawToken: string;
    let courierCookie: string;

    before(async () => {
      const ownerPasswordHash = await hashPassword('AdminSangray2026!');
      const courierPasswordHash = await hashPassword('KurirSangray2026!');
      const now = new Date();

      const mockUsers: MockAdminRow[] = [
        {
          id: '11111111-1111-4111-8111-111111111111',
          email: 'owner@sangray.id',
          passwordHash: ownerPasswordHash,
          fullName: 'Owner Sangray',
          role: 'owner',
          isActive: true,
          tokenVersion: 0,
          lastLoginAt: null,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: '22222222-2222-4222-8222-222222222222',
          email: 'kurir@sangray.id',
          passwordHash: courierPasswordHash,
          fullName: 'Asep Kurir',
          role: 'courier',
          isActive: true,
          tokenVersion: 0,
          lastLoginAt: null,
          createdAt: now,
          updatedAt: now,
        },
      ];

      const mockDb = createStatefulMockDb(mockUsers);
      const mockConfig = createFakeConfig({
        NODE_ENV: 'test',
        AUTH_SECRET: 'unit-test-strong-secret-2026',
      });

      @Module({
        controllers: [AdminAuthController, RbacTestController],
        providers: [
          { provide: DRIZZLE_DB, useValue: mockDb },
          { provide: ConfigService, useValue: mockConfig },
          AuthService,
          AdminAuthGuard,
          RolesGuard,
        ],
      })
      class AuthTestAppModule {}

      app = await NestFactory.create(AuthTestAppModule, { logger: false });
      app.use(cookieParser());
      app.setGlobalPrefix('api/v1');
      app.useGlobalFilters(new GlobalExceptionFilter());
      await app.listen(0);

      const address = app.getHttpServer().address();
      baseUrl = `http://127.0.0.1:${address.port}/api/v1`;
    });

    after(async () => {
      if (app) {
        await app.close();
      }
    });

    it('POST /admin/auth/login menyetel cookie HttpOnly & mengembalikan profil owner', async () => {
      const res = await fetch(`${baseUrl}/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'owner@sangray.id',
          password: 'AdminSangray2026!',
        }),
      });

      assert.equal(res.status, 200);
      const setCookies = res.headers.getSetCookie();
      const sessionSetCookie = setCookies.find((c) => c.startsWith(`${SANGRAY_STAFF_COOKIE}=`));
      assert.ok(sessionSetCookie, 'Header Set-Cookie sesi staf wajib ada');
      assert.match(sessionSetCookie, /HttpOnly/i);
      assert.match(sessionSetCookie, /SameSite=Lax/i);
      assert.match(sessionSetCookie, /Path=\//i);

      const extracted = extractCookieHeader(setCookies, SANGRAY_STAFF_COOKIE);
      assert.ok(extracted);
      ownerCookie = extracted;
      ownerRawToken = decodeURIComponent(extracted.split('=').slice(1).join('='));

      const body = (await res.json()) as {
        authenticated: boolean;
        accessToken?: string;
        user: { email: string; name: string; fullName: string; role: string; uiRole: string };
      };
      assert.equal(body.authenticated, true);
      assert.equal(body.accessToken, undefined, 'Cookie-only auth tidak mengekspos accessToken di response body');
      assert.equal(body.user.email, 'owner@sangray.id');
      assert.equal(body.user.name, 'Owner Sangray');
      assert.equal(body.user.role, 'owner');
      assert.equal(body.user.uiRole, 'ADMIN');
    });

    it('POST /admin/auth/login mendukung akun role courier dengan uiRole COURIER', async () => {
      const res = await fetch(`${baseUrl}/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'kurir@sangray.id',
          password: 'KurirSangray2026!',
        }),
      });

      assert.equal(res.status, 200);
      const extracted = extractCookieHeader(res.headers.getSetCookie(), SANGRAY_STAFF_COOKIE);
      assert.ok(extracted);
      courierCookie = extracted;

      const body = (await res.json()) as {
        authenticated: boolean;
        user: { role: string; uiRole: string };
      };
      assert.equal(body.authenticated, true);
      assert.equal(body.user.role, 'courier');
      assert.equal(body.user.uiRole, 'COURIER');
    });

    it('AdminAuthGuard membaca cookie HttpOnly di GET /admin/auth/me', async () => {
      const res = await fetch(`${baseUrl}/admin/auth/me`, {
        headers: { Cookie: ownerCookie },
      });

      assert.equal(res.status, 200);
      const body = (await res.json()) as { email: string; role: string; uiRole: string };
      assert.equal(body.email, 'owner@sangray.id');
      assert.equal(body.role, 'owner');
      assert.equal(body.uiRole, 'ADMIN');
    });

    it('AdminAuthGuard menolak header Authorization: Bearer (F-M01: murni cookie-only -> 401)', async () => {
      const res = await fetch(`${baseUrl}/admin/auth/me`, {
        headers: { Authorization: `Bearer ${ownerRawToken}` },
      });

      assert.equal(res.status, 401);
    });

    it('AdminAuthGuard menolak request tanpa cookie (401)', async () => {
      const res = await fetch(`${baseUrl}/admin/auth/me`);
      assert.equal(res.status, 401);
    });

    it('RolesGuard mengizinkan owner dan memblokir courier (403) pada endpoint khusus admin', async () => {
      const ownerRes = await fetch(`${baseUrl}/admin/rbac-test/admin-only`, {
        headers: { Cookie: ownerCookie },
      });
      assert.equal(ownerRes.status, 200);
      const ownerBody = (await ownerRes.json()) as { area: string; role: string };
      assert.equal(ownerBody.area, 'admin');
      assert.equal(ownerBody.role, 'owner');

      const courierRes = await fetch(`${baseUrl}/admin/rbac-test/admin-only`, {
        headers: { Cookie: courierCookie },
      });
      assert.equal(courierRes.status, 403);
    });

    it('RolesGuard mengizinkan courier dan memblokir owner (403) pada endpoint khusus courier', async () => {
      const courierRes = await fetch(`${baseUrl}/admin/rbac-test/courier-only`, {
        headers: { Cookie: courierCookie },
      });
      assert.equal(courierRes.status, 200);

      const ownerRes = await fetch(`${baseUrl}/admin/rbac-test/courier-only`, {
        headers: { Cookie: ownerCookie },
      });
      assert.equal(ownerRes.status, 403);
    });

    it('POST /admin/auth/logout menghapus cookie sesi HttpOnly, merevokasi tokenVersion di server, dan menolak cookie lama (401)', async () => {
      const copiedCookieBeforeLogout = ownerCookie;

      const res = await fetch(`${baseUrl}/admin/auth/logout`, {
        method: 'POST',
        headers: { Cookie: ownerCookie },
      });

      assert.equal(res.status, 200);
      const body = (await res.json()) as { ok: boolean };
      assert.equal(body.ok, true);

      const setCookies = res.headers.getSetCookie();
      const clearedCookie = setCookies.find((c) => c.startsWith(`${SANGRAY_STAFF_COOKIE}=;`));
      assert.ok(clearedCookie, 'Cookie sesi harus dikosongkan saat logout');
      assert.match(clearedCookie, /HttpOnly/i);
      assert.match(clearedCookie, /Expires=Thu, 01 Jan 1970 00:00:00 GMT/i);

      // Replay cookie lama yang disalin sebelum logout wajib ditolak 401 (tokenVersion mismatch)
      const replayRes = await fetch(`${baseUrl}/admin/auth/me`, {
        headers: { Cookie: copiedCookieBeforeLogout },
      });
      assert.equal(replayRes.status, 401);

      // Login ulang menerbitkan cookie baru dengan tokenVersion terbaru -> 200 OK
      const reLoginRes = await fetch(`${baseUrl}/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'owner@sangray.id',
          password: 'AdminSangray2026!',
        }),
      });
      assert.equal(reLoginRes.status, 200);
      const newCookie = extractCookieHeader(reLoginRes.headers.getSetCookie(), SANGRAY_STAFF_COOKIE);
      assert.ok(newCookie);

      const freshMeRes = await fetch(`${baseUrl}/admin/auth/me`, {
        headers: { Cookie: newCookie },
      });
      assert.equal(freshMeRes.status, 200);
    });
  });
});
