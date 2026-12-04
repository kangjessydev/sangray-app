import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ExecutionContext, ForbiddenException, HttpException, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { DrizzleDb } from '../../database/database.module';
import * as authDtoModule from './auth.dto';
import {
  AdminAuthController,
  AdminAuthGuard,
  AuthenticatedRequest,
  AuthService,
  DEFAULT_DEV_AUTH_SECRET,
  extractStaffSessionCookie,
  hashPassword,
  mapStaffUiRole,
  RolesGuard,
  SANGRAY_STAFF_COOKIE,
} from './auth.module';

interface MockAdminRow {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: 'owner' | 'courier';
  isActive: boolean;
  tokenVersion: number;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function createFakeConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    get<T = string>(key: string, defaultValue?: T): T | undefined {
      const val = values[key];
      return (val !== undefined ? val : defaultValue) as T | undefined;
    },
  } as unknown as ConfigService;
}

function extractSqlParams(node: unknown): unknown[] {
  const params: unknown[] = [];
  const queue: unknown[] = [node];
  const visited = new Set<unknown>();
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === null || current === undefined) continue;
    if (typeof current === 'string' || typeof current === 'number' || typeof current === 'boolean') {
      params.push(current);
      continue;
    }
    if (typeof current !== 'object' || visited.has(current)) continue;
    visited.add(current);
    if ('value' in current) {
      const val = (current as { value: unknown }).value;
      if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
        params.push(val);
      }
    }
    if ('queryChunks' in current && Array.isArray((current as { queryChunks: unknown[] }).queryChunks)) {
      for (const chunk of (current as { queryChunks: unknown[] }).queryChunks) {
        queue.push(chunk);
      }
    }
  }
  return params;
}

function extractSqlText(node: unknown): string {
  const parts: string[] = [];
  const queue: unknown[] = [node];
  const visited = new Set<unknown>();
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== 'object' || visited.has(current)) continue;
    visited.add(current);
    if ('value' in current && Array.isArray((current as { value: unknown }).value)) {
      for (const v of (current as { value: unknown[] }).value) {
        if (typeof v === 'string') parts.push(v);
      }
    }
    if ('name' in current && typeof (current as { name: unknown }).name === 'string') {
      parts.push((current as { name: string }).name);
    }
    if ('queryChunks' in current && Array.isArray((current as { queryChunks: unknown[] }).queryChunks)) {
      for (const chunk of (current as { queryChunks: unknown[] }).queryChunks) {
        queue.push(chunk);
      }
    }
  }
  return parts.join(' ');
}

interface UpdateCallRecord {
  values: Record<string, unknown>;
  whereParams: unknown[];
}

function createTrackingMockDb(users: MockAdminRow[]) {
  const updateCalls: UpdateCallRecord[] = [];
  let onConflictDoNothingCalled = false;
  let insertCalled = false;

  const db = {
    select(fields?: Record<string, unknown>) {
      return {
        from() {
          if (fields && 'total' in fields) {
            return Promise.resolve([{ total: users.length }]);
          }
          return {
            where(condition: unknown) {
              const params = extractSqlParams(condition).map((p) =>
                typeof p === 'string' ? p.toLowerCase() : p,
              );
              const matched = users.filter(
                (u) => params.includes(u.email.toLowerCase()) || params.includes(u.id.toLowerCase()),
              );
              return Promise.resolve(matched);
            },
          };
        },
      };
    },
    update() {
      return {
        set(values: Record<string, unknown>) {
          return {
            where(condition: unknown) {
              const whereParams = extractSqlParams(condition);
              updateCalls.push({ values, whereParams });

              if ('tokenVersion' in values) {
                const lowerParams = whereParams.map((p) => (typeof p === 'string' ? p.toLowerCase() : p));
                for (const u of users) {
                  if (lowerParams.includes(u.id.toLowerCase())) {
                    // Jika query menyertakan filter tokenVersion, cek kecocokannya; jika tidak, bug lama akan tetap increment
                    const numericParams = whereParams.filter((p): p is number => typeof p === 'number');
                    if (numericParams.length === 0 || numericParams.includes(u.tokenVersion)) {
                      u.tokenVersion += 1;
                    }
                  }
                }
              }

              if ('failedLoginAttempts' in values) {
                const lowerParams = whereParams.map((p) => (typeof p === 'string' ? p.toLowerCase() : p));
                for (const u of users) {
                  if (!lowerParams.includes(u.id.toLowerCase())) continue;

                  if (typeof values.failedLoginAttempts === 'number') {
                    u.failedLoginAttempts = values.failedLoginAttempts;
                  } else {
                    const attemptSql = extractSqlText(values.failedLoginAttempts);
                    if (attemptSql.includes('+ 1') || attemptSql.includes('+1')) {
                      u.failedLoginAttempts += 1;
                    }
                  }

                  if (values.lockedUntil === null || values.lockedUntil instanceof Date) {
                    u.lockedUntil = values.lockedUntil;
                  } else if (values.lockedUntil !== undefined) {
                    const lockSql = extractSqlText(values.lockedUntil);
                    const lockParams = extractSqlParams(values.lockedUntil);
                    const tsParam = lockParams.find(
                      (p): p is string => typeof p === 'string' && !Number.isNaN(Date.parse(p)),
                    );
                    const thresholdMatch = lockSql.match(/>=\s*(\d+)/);
                    const threshold = thresholdMatch ? Number(thresholdMatch[1]) : 5;
                    if (tsParam && u.failedLoginAttempts >= threshold) {
                      u.lockedUntil = new Date(tsParam);
                    }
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
      insertCalled = true;
      return {
        values() {
          return Object.assign(Promise.resolve([] as unknown[]), {
            onConflictDoNothing: () => {
              onConflictDoNothingCalled = true;
              return Promise.resolve([] as unknown[]);
            },
          });
        },
      };
    },
  };

  return {
    db: db as unknown as DrizzleDb,
    updateCalls,
    getInsertState: () => ({ insertCalled, onConflictDoNothingCalled }),
  };
}

function createMockExecutionContext(request: AuthenticatedRequest, handler?: () => void): ExecutionContext {
  class DummyClass {}
  const targetHandler = handler ?? (() => undefined);
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => targetHandler,
    getClass: () => DummyClass,
  } as unknown as ExecutionContext;
}

describe('Auth Hardening Batch 3A-1 (Adversarial Red-First Suite)', () => {
  describe('1. [SEC-3A-01] / [BUG-3A-03] Account Lockout', () => {
    it('menolak login dengan HTTP 429 saat user.lockedUntil masih di masa depan bahkan dengan password benar', async () => {
      const passwordHash = await hashPassword('RahasiaBenar2026!');
      const user: MockAdminRow = {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'locked@sangray.id',
        passwordHash,
        fullName: 'Locked Admin',
        role: 'owner',
        isActive: true,
        tokenVersion: 0,
        failedLoginAttempts: 5,
        lockedUntil: new Date(Date.now() + 10 * 60_000),
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const { db } = createTrackingMockDb([user]);
      const service = new AuthService(
        db,
        createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
      );

      await assert.rejects(
        () => service.login({ email: 'locked@sangray.id', password: 'RahasiaBenar2026!' }),
        (err: unknown) => err instanceof HttpException && err.getStatus() === 429,
      );
    });

    it('mengizinkan login jika user.lockedUntil sudah lewat di masa lalu dan password benar', async () => {
      const passwordHash = await hashPassword('RahasiaBenar2026!');
      const user: MockAdminRow = {
        id: '11111111-1111-4111-8111-111111111112',
        email: 'unlocked@sangray.id',
        passwordHash,
        fullName: 'Unlocked Admin',
        role: 'owner',
        isActive: true,
        tokenVersion: 0,
        failedLoginAttempts: 5,
        lockedUntil: new Date(Date.now() - 60_000),
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const { db } = createTrackingMockDb([user]);
      const service = new AuthService(
        db,
        createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
      );

      const res = await service.login({ email: 'unlocked@sangray.id', password: 'RahasiaBenar2026!' });
      assert.ok(res.token);
    });

    it('login dengan password salah mengupdate failedLoginAttempts dan mengunci 15 menit setelah 5 kali gagal', async () => {
      const passwordHash = await hashPassword('RahasiaBenar2026!');
      const user: MockAdminRow = {
        id: '11111111-1111-4111-8111-111111111113',
        email: 'brute@sangray.id',
        passwordHash,
        fullName: 'Brute Target',
        role: 'owner',
        isActive: true,
        tokenVersion: 0,
        failedLoginAttempts: 4, // kegagalan ke-5 harus memicu lock 15 menit
        lockedUntil: null,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const { db, updateCalls } = createTrackingMockDb([user]);
      const service = new AuthService(
        db,
        createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
      );

      const beforeMs = Date.now();
      await assert.rejects(
        () => service.login({ email: 'brute@sangray.id', password: 'SalahPassword!' }),
        (err: unknown) => err instanceof UnauthorizedException,
      );

      assert.equal(updateCalls.length, 1, 'Harus memanggil db.update saat password salah');
      assert.equal(user.failedLoginAttempts, 5);
      assert.ok(user.lockedUntil instanceof Date, 'lockedUntil harus berupa Date saat gagal ke-5');
      const lockDiffMs = user.lockedUntil.getTime() - beforeMs;
      assert.ok(
        lockDiffMs >= 14 * 60_000 && lockDiffMs <= 16 * 60_000,
        `lockedUntil harus sekitar 15 menit dari sekarang, didapat ${lockDiffMs}ms`,
      );
    });

    it('login berhasil mereset failedLoginAttempts=0, lockedUntil=null, dan mengisi lastLoginAt', async () => {
      const passwordHash = await hashPassword('RahasiaBenar2026!');
      const user: MockAdminRow = {
        id: '11111111-1111-4111-8111-111111111114',
        email: 'reset@sangray.id',
        passwordHash,
        fullName: 'Reset Target',
        role: 'owner',
        isActive: true,
        tokenVersion: 0,
        failedLoginAttempts: 3,
        lockedUntil: null,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const { db, updateCalls } = createTrackingMockDb([user]);
      const service = new AuthService(
        db,
        createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
      );

      await service.login({ email: 'reset@sangray.id', password: 'RahasiaBenar2026!' });

      assert.equal(updateCalls.length, 1);
      const setPayload = updateCalls[0].values;
      assert.equal(setPayload.failedLoginAttempts, 0);
      assert.equal(setPayload.lockedUntil, null);
      assert.ok(setPayload.lastLoginAt instanceof Date);
    });
  });

  describe('2. [BUG-3A-02] / [SEC-3A-05] / [INS-3A-03] Logout Replay DoS & Cookie Cleanup', () => {
    it('AdminAuthController.logout meneruskan payload.tv ke authService.revokeSession(payload.sub, payload.tv)', async () => {
      const { db } = createTrackingMockDb([]);
      const service = new AuthService(
        db,
        createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
      );
      const controller = new AdminAuthController(service);

      const userId = '11111111-1111-4111-8111-111111111115';
      const token = service.createToken({
        id: userId,
        email: 'owner@sangray.id',
        role: 'owner',
        tokenVersion: 3,
      });

      let capturedArgs: unknown[] = [];
      service.revokeSession = (async (...args: unknown[]) => {
        capturedArgs = args;
      }) as typeof service.revokeSession;

      const clearedCookies: string[] = [];
      const mockRes = {
        clearCookie(name: string) {
          clearedCookies.push(name);
        },
      } as unknown as Response;

      const req: AuthenticatedRequest = {
        headers: {},
        cookies: { [SANGRAY_STAFF_COOKIE]: token },
      };

      await controller.logout(req, mockRes);
      assert.deepEqual(capturedArgs, [userId, 3]);
      assert.ok(clearedCookies.includes(SANGRAY_STAFF_COOKIE));
    });

    it('AuthService.revokeSession menyertakan expectedTokenVersion di WHERE sehingga replay token usang tidak menaikkan tokenVersion sesi aktif', async () => {
      const userId = '11111111-1111-4111-8111-111111111116';
      const user: MockAdminRow = {
        id: userId,
        email: 'owner@sangray.id',
        passwordHash: 'salt:hash',
        fullName: 'Owner',
        role: 'owner',
        isActive: true,
        tokenVersion: 2,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const { db, updateCalls } = createTrackingMockDb([user]);
      const service = new AuthService(
        db,
        createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
      );

      // Replay token usang dengan tv=1 saat sesi aktif sudah tv=2
      await (service.revokeSession as (id: string, expectedTokenVersion: number) => Promise<void>)(userId, 1);

      assert.equal(updateCalls.length, 1);
      assert.ok(
        updateCalls[0].whereParams.includes(1),
        'Klausa WHERE revokeSession harus menyertakan expectedTokenVersion',
      );
      assert.equal(user.tokenVersion, 2, 'Replay token usang tidak boleh menaikkan tokenVersion sesi aktif');
    });

    it('AdminAuthController.logout tetap memanggil res.clearCookie dalam blok finally meskipun revokeSession melempar error DB', async () => {
      const { db } = createTrackingMockDb([]);
      const service = new AuthService(
        db,
        createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
      );
      const controller = new AdminAuthController(service);

      const token = service.createToken({
        id: '11111111-1111-4111-8111-111111111117',
        email: 'owner@sangray.id',
        role: 'owner',
        tokenVersion: 0,
      });

      service.revokeSession = async () => {
        throw new Error('DB connection lost');
      };

      const clearedCookies: string[] = [];
      const mockRes = {
        clearCookie(name: string) {
          clearedCookies.push(name);
        },
      } as unknown as Response;

      const req: AuthenticatedRequest = {
        headers: {},
        cookies: { [SANGRAY_STAFF_COOKIE]: token },
      };

      await assert.rejects(() => controller.logout(req, mockRes), /DB connection lost/);
      assert.ok(
        clearedCookies.includes(SANGRAY_STAFF_COOKIE),
        'clearCookie wajib dipanggil di blok finally walau revokeSession gagal',
      );
    });
  });

  describe('3. [SEC-3A-03] Fail-Closed Environment Check', () => {
    it('menolak start pada NODE_ENV=staging dan NODE_ENV=preview jika AUTH_SECRET kosong atau default', () => {
      for (const env of ['staging', 'preview']) {
        const { db } = createTrackingMockDb([]);
        assert.throws(
          () => new AuthService(db, createFakeConfig({ NODE_ENV: env })),
          /AUTH_SECRET/i,
          `NODE_ENV=${env} tanpa AUTH_SECRET harus fail-closed`,
        );

        assert.throws(
          () =>
            new AuthService(
              db,
              createFakeConfig({ NODE_ENV: env, AUTH_SECRET: DEFAULT_DEV_AUTH_SECRET }),
            ),
          /AUTH_SECRET/i,
          `NODE_ENV=${env} dengan DEFAULT_DEV_AUTH_SECRET harus fail-closed`,
        );

        const validService = new AuthService(
          db,
          createFakeConfig({
            NODE_ENV: env,
            AUTH_SECRET: 'strong-staging-preview-secret-key-32-chars!!',
          }),
        );
        assert.equal(validService.isProduction(), true, `isProduction() harus true untuk NODE_ENV=${env}`);
      }
    });

    it('NODE_ENV=development dan NODE_ENV=test tetap memiliki isProduction() === false', () => {
      const { db } = createTrackingMockDb([]);
      const devService = new AuthService(db, createFakeConfig({ NODE_ENV: 'development' }));
      const testService = new AuthService(db, createFakeConfig({ NODE_ENV: 'test' }));
      assert.equal(devService.isProduction(), false);
      assert.equal(testService.isProduction(), false);
    });
  });

  describe('4. [BUG-3A-01] Seed Idempotency', () => {
    it('onModuleInit memanggil .insert(...).values(...).onConflictDoNothing() saat tabel admin_users kosong', async () => {
      const prevDisable = process.env.DISABLE_AUTO_SEED;
      delete process.env.DISABLE_AUTO_SEED;
      try {
        const { db, getInsertState } = createTrackingMockDb([]);
        const service = new AuthService(
          db,
          createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
        );

        await service.onModuleInit();

        const state = getInsertState();
        assert.equal(state.insertCalled, true);
        assert.equal(
          state.onConflictDoNothingCalled,
          true,
          'Seed bootstrap wajib memakai onConflictDoNothing() agar idempoten terhadap race condition',
        );
      } finally {
        if (prevDisable !== undefined) {
          process.env.DISABLE_AUTO_SEED = prevDisable;
        }
      }
    });
  });

  describe('5. [BUG-3A-04] Allowlist mapStaffUiRole & Fail-Closed RolesGuard', () => {
    it('mapStaffUiRole tidak memetakan unknown_role menjadi ADMIN', () => {
      assert.equal(mapStaffUiRole('owner'), 'ADMIN');
      assert.equal(mapStaffUiRole('manager'), 'COURIER');
      assert.equal(mapStaffUiRole('staff'), 'COURIER');
      assert.equal(mapStaffUiRole('courier'), 'COURIER');

      let result: unknown;
      let threw = false;
      try {
        result = mapStaffUiRole('unknown_role' as never);
      } catch {
        threw = true;
      }
      assert.ok(threw || result !== 'ADMIN', 'unknown_role tidak boleh mengembalikan ADMIN');
    });

    it('RolesGuard.canActivate melempar ForbiddenException (fail-closed) saat metadata @Roles kosong atau undefined', () => {
      const reflectorUndefined = {
        getAllAndOverride: () => undefined,
      } as unknown as Reflector;
      const guardUndefined = new RolesGuard(reflectorUndefined);
      const ctx = createMockExecutionContext({
        headers: {},
        adminUser: {
          id: '11111111-1111-4111-8111-111111111118',
          email: 'owner@sangray.id',
          fullName: 'Owner',
          name: 'Owner',
          role: 'owner',
          uiRole: 'ADMIN',
          isActive: true,
          lastLoginAt: null,
          createdAt: new Date(),
        },
      });

      assert.throws(() => guardUndefined.canActivate(ctx), ForbiddenException);

      const reflectorEmpty = {
        getAllAndOverride: () => [],
      } as unknown as Reflector;
      const guardEmpty = new RolesGuard(reflectorEmpty);
      assert.throws(() => guardEmpty.canActivate(ctx), ForbiddenException);
    });
  });

  describe('6. [BUG-3A-05] Token Expiry Boundary, UUID Sub, & Duplicate Cookie', () => {
    it('verifyToken menolak token saat exp === nowSec (boundary exp <= nowSec)', () => {
      const { db } = createTrackingMockDb([]);
      const service = new AuthService(
        db,
        createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
      );

      const realDateNow = Date.now;
      Date.now = () => 1_700_000_000_000;
      try {
        const boundaryToken = service.createToken(
          {
            id: '11111111-1111-4111-8111-111111111119',
            email: 'owner@sangray.id',
            role: 'owner',
          },
          0,
        );
        assert.equal(service.verifyToken(boundaryToken), null, 'Token dengan exp === nowSec harus ditolak');
      } finally {
        Date.now = realDateNow;
      }
    });

    it('verifyToken menolak token bertanda tangan valid yang sub-nya bukan UUID valid', () => {
      const { db } = createTrackingMockDb([]);
      const service = new AuthService(
        db,
        createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
      );

      const nonUuidToken = service.createToken({
        id: 'not-a-uuid',
        email: 'owner@sangray.id',
        role: 'owner',
      });
      assert.equal(service.verifyToken(nonUuidToken), null, 'Token dengan sub non-UUID harus ditolak');
    });

    it('extractStaffSessionCookie dan AdminAuthGuard melewati duplikat cookie kosong dan mengambil nilai valid berikutnya', async () => {
      const userId = '11111111-1111-4111-8111-111111111120';
      const user: MockAdminRow = {
        id: userId,
        email: 'owner@sangray.id',
        passwordHash: 'salt:hash',
        fullName: 'Owner',
        role: 'owner',
        isActive: true,
        tokenVersion: 0,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const { db } = createTrackingMockDb([user]);
      const service = new AuthService(
        db,
        createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
      );
      const validToken = service.createToken({
        id: userId,
        email: 'owner@sangray.id',
        role: 'owner',
        tokenVersion: 0,
      });

      const req: AuthenticatedRequest = {
        headers: {
          cookie: `${SANGRAY_STAFF_COOKIE}=; ${SANGRAY_STAFF_COOKIE}=${validToken}`,
        },
      };

      assert.equal(extractStaffSessionCookie(req), validToken);

      const guard = new AdminAuthGuard(service);
      const allowed = await guard.canActivate(createMockExecutionContext(req));
      assert.equal(allowed, true);
    });
  });

  describe('7. [SEC-3A-02] Structured [AUDIT] Logging (tanpa kebocoran rahasia)', () => {
    it('mencetak log [AUDIT] pada login gagal, login sukses, logout, AdminAuthGuard 401, dan RolesGuard 403 tanpa membocorkan password/token', async () => {
      const secretPassword = 'SuperSecretPassword2026!';
      const passwordHash = await hashPassword(secretPassword);
      const userId = '11111111-1111-4111-8111-111111111121';
      const user: MockAdminRow = {
        id: userId,
        email: 'audit@sangray.id',
        passwordHash,
        fullName: 'Audit Admin',
        role: 'courier',
        isActive: true,
        tokenVersion: 0,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const { db } = createTrackingMockDb([user]);
      const service = new AuthService(
        db,
        createFakeConfig({ NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-at-least-32-chars!!' }),
      );
      const controller = new AdminAuthController(service);
      const authGuard = new AdminAuthGuard(service);
      const rolesGuard = new RolesGuard({
        getAllAndOverride: () => ['owner'],
      } as unknown as Reflector);

      const auditMessages: string[] = [];
      const origLog = Logger.prototype.log;
      const origWarn = Logger.prototype.warn;
      const capture = (msg: unknown) => {
        const text = typeof msg === 'string' ? msg : JSON.stringify(msg);
        if (text.includes('[AUDIT]')) {
          auditMessages.push(text);
        }
      };

      Logger.prototype.log = function (message: unknown, ...rest: unknown[]) {
        capture(message);
        return origLog.apply(this, [message, ...rest] as Parameters<typeof origLog>);
      };
      Logger.prototype.warn = function (message: unknown, ...rest: unknown[]) {
        capture(message);
        return origWarn.apply(this, [message, ...rest] as Parameters<typeof origWarn>);
      };

      let issuedToken = '';
      try {
        // 1. Login gagal
        const beforeFail = auditMessages.length;
        await assert.rejects(() =>
          service.login({ email: 'audit@sangray.id', password: 'WrongPassword999!' }),
        );
        assert.ok(
          auditMessages.length > beforeFail,
          'Login gagal harus mencetak log [AUDIT]',
        );

        // 2. Login sukses
        const beforeSuccess = auditMessages.length;
        const loginRes = await service.login({ email: 'audit@sangray.id', password: secretPassword });
        issuedToken = loginRes.token;
        assert.ok(
          auditMessages.length > beforeSuccess,
          'Login sukses harus mencetak log [AUDIT]',
        );

        // 3. Logout
        const beforeLogout = auditMessages.length;
        await controller.logout(
          { headers: {}, cookies: { [SANGRAY_STAFF_COOKIE]: issuedToken } },
          { clearCookie: () => undefined } as unknown as Response,
        );
        assert.ok(
          auditMessages.length > beforeLogout,
          'Logout harus mencetak log [AUDIT]',
        );

        // 4. AdminAuthGuard 401
        const before401 = auditMessages.length;
        await assert.rejects(
          () => authGuard.canActivate(createMockExecutionContext({ headers: {} })),
          UnauthorizedException,
        );
        assert.ok(
          auditMessages.length > before401,
          'AdminAuthGuard 401 harus mencetak log [AUDIT]',
        );

        // 5. RolesGuard 403
        const before403 = auditMessages.length;
        assert.throws(
          () =>
            rolesGuard.canActivate(
              createMockExecutionContext({
                headers: {},
                adminUser: {
                  id: userId,
                  email: 'audit@sangray.id',
                  fullName: 'Audit Admin',
                  name: 'Audit Admin',
                  role: 'courier',
                  uiRole: 'COURIER',
                  isActive: true,
                  lastLoginAt: null,
                  createdAt: new Date(),
                },
              }),
            ),
          ForbiddenException,
        );
        assert.ok(
          auditMessages.length > before403,
          'RolesGuard 403 harus mencetak log [AUDIT]',
        );

        for (const msg of auditMessages) {
          assert.equal(msg.includes(secretPassword), false, 'Log [AUDIT] tidak boleh membocorkan password');
          assert.equal(msg.includes('WrongPassword999!'), false, 'Log [AUDIT] tidak boleh membocorkan password salah');
          if (issuedToken) {
            assert.equal(msg.includes(issuedToken), false, 'Log [AUDIT] tidak boleh membocorkan token cookie');
          }
        }
      } finally {
        Logger.prototype.log = origLog;
        Logger.prototype.warn = origWarn;
      }
    });
  });

  describe('8. [INS-3A-06] Dead Code Removal', () => {
    it('getAdminProfile telah dihapus dari AuthService.prototype', () => {
      assert.equal('getAdminProfile' in AuthService.prototype, false);
    });

    it('createAdminSchema telah dihapus dari auth.dto', () => {
      assert.equal('createAdminSchema' in authDtoModule, false);
    });
  });
});
