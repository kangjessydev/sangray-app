import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Logger } from '@nestjs/common';
import * as webpush from 'web-push';
import {
  pushSubscribeSchema,
  pushUnsubscribeSchema,
} from './notifications.dto';
import {
  AdminNotificationsController,
  PublicNotificationsController,
} from './notifications.module';
import { NotificationsService } from './notifications.service';

function createMockConfigService(overrides?: Record<string, string | undefined>) {
  const map: Record<string, string | undefined> = {
    VAPID_PUBLIC_KEY: undefined,
    VAPID_PRIVATE_KEY: undefined,
    VAPID_SUBJECT: 'mailto:admin@sangray.id',
    ...overrides,
  };
  return {
    get: <T = string>(key: string): T | undefined => map[key] as T | undefined,
  };
}

interface MockDbOptions {
  selectRows?: unknown[];
  orderRows?: unknown[];
  insertReturningRows?: unknown[];
  onLimit?: (limitVal: number) => void;
  onConflictArg?: (arg: unknown) => void;
  onSelectFields?: (fields: unknown) => void;
}

function createMockDb(opts: MockDbOptions = {}) {
  const db = {
    select: (fields?: unknown) => {
      opts.onSelectFields?.(fields);
      const projectRow = (row: unknown) => {
        if (!fields || typeof fields !== 'object' || !row || typeof row !== 'object') {
          return row;
        }
        const projected: Record<string, unknown> = {};
        for (const key of Object.keys(fields as Record<string, unknown>)) {
          projected[key] = (row as Record<string, unknown>)[key];
        }
        return projected;
      };

      const makeResult = (rows: unknown[]) => rows.map(projectRow);

      const chain = {
        from: (table: unknown) => {
          const isOrdersTable =
            Boolean(table) &&
            typeof table === 'object' &&
            'orderNumber' in (table as Record<string, unknown>);
          const rows = isOrdersTable
            ? (opts.orderRows ?? [])
            : (opts.selectRows ?? []);

          const queryObj = {
            where: () => queryObj,
            orderBy: () => queryObj,
            limit: (val: number) => {
              opts.onLimit?.(val);
              return Promise.resolve(makeResult(rows));
            },
            then: (
              resolve: (val: unknown[]) => unknown,
              reject?: (err: unknown) => unknown,
            ) => Promise.resolve(makeResult(rows)).then(resolve, reject),
          };
          return queryObj;
        },
      };
      return chain;
    },
    insert: () => ({
      values: (vals: unknown) => {
        const defaultRow =
          opts.insertReturningRows !== undefined
            ? opts.insertReturningRows
            : [{ id: 'notif-1', ...(vals as Record<string, unknown>) }];

        return {
          onConflictDoUpdate: (arg: unknown) => {
            opts.onConflictArg?.(arg);
            return {
              returning: async () => defaultRow,
            };
          },
          returning: async () => defaultRow,
        };
      },
    }),
    update: () => ({
      set: () => ({
        where: () => ({
          returning: async () => [],
          then: (
            resolve: (val: unknown[]) => unknown,
            reject?: (err: unknown) => unknown,
          ) => Promise.resolve([]).then(resolve, reject),
        }),
      }),
    }),
  };

  return db;
}

describe('Fase 3C Batch 3C-2 — Notifications Hardening (Strict Red-First TDD)', () => {
  it('[SEC-3C-01] pushSubscribeSchema dan pushUnsubscribeSchema menolak endpoint SSRF/non-HTTPS dan menerima endpoint Web Push valid', () => {
    const validKeys = {
      p256dh: 'BOr7fakeKeyForTestingP256dhValue1234567890',
      auth: 'fakeAuth123',
    };

    const invalidEndpoints = [
      'https://127.0.0.1/push',
      'https://169.254.169.254/latest/meta-data',
      'https://10.0.0.5/p',
      'https://192.168.1.1/p',
      'https://localhost/p',
      'https://[::1]/p',
      'https://user:pass@fcm.googleapis.com/p',
      'https://fcm.googleapis.com:8443/p',
      'http://fcm.googleapis.com/p',
    ];

    for (const endpoint of invalidEndpoints) {
      const subRes = pushSubscribeSchema.safeParse({ endpoint, keys: validKeys });
      assert.equal(
        subRes.success,
        false,
        `pushSubscribeSchema wajib menolak endpoint tidak aman: ${endpoint}`,
      );

      const unsubRes = pushUnsubscribeSchema.safeParse({ endpoint });
      assert.equal(
        unsubRes.success,
        false,
        `pushUnsubscribeSchema wajib menolak endpoint tidak aman: ${endpoint}`,
      );
    }

    const validEndpoints = [
      'https://fcm.googleapis.com/fcm/send/abc123',
      'https://updates.push.services.mozilla.com/wpush/v2/xyz',
    ];

    for (const endpoint of validEndpoints) {
      const subRes = pushSubscribeSchema.safeParse({ endpoint, keys: validKeys });
      assert.equal(
        subRes.success,
        true,
        `pushSubscribeSchema harus menerima endpoint valid: ${endpoint}`,
      );

      const unsubRes = pushUnsubscribeSchema.safeParse({ endpoint });
      assert.equal(
        unsubRes.success,
        true,
        `pushUnsubscribeSchema harus menerima endpoint valid: ${endpoint}`,
      );
    }
  });

  it('[BUG-3C-01][SEC-3C-07] sanitasi integer limit pada listPublicNotifications, listStaffNotifications, dan listAdminBroadcasts', async () => {
    const recordedLimits: number[] = [];
    const mockDb = createMockDb({
      selectRows: [],
      onLimit: (val) => recordedLimits.push(val),
    });
    const service = new NotificationsService(
      mockDb as never,
      createMockConfigService() as never,
    );

    // listPublicNotifications (default 50)
    await service.listPublicNotifications({ limit: 10.5 });
    await service.listPublicNotifications({ limit: Number.NaN });
    await service.listPublicNotifications({ limit: -5 });
    await service.listPublicNotifications({ limit: 0 });
    await service.listPublicNotifications({ limit: 999 });
    assert.deepEqual(
      recordedLimits.slice(0, 5),
      [10, 50, 50, 50, 100],
      'listPublicNotifications harus membulatkan 10.5->10, NaN/-5/0->50, 999->100',
    );

    // listStaffNotifications (default 50)
    recordedLimits.length = 0;
    await service.listStaffNotifications('owner', 10.5);
    await service.listStaffNotifications('owner', Number.NaN);
    await service.listStaffNotifications('owner', -5);
    await service.listStaffNotifications('owner', 0);
    await service.listStaffNotifications('owner', 999);
    assert.deepEqual(
      recordedLimits.slice(0, 5),
      [10, 50, 50, 50, 100],
      'listStaffNotifications harus membulatkan 10.5->10, NaN/-5/0->50, 999->100',
    );

    // listAdminBroadcasts (default 30)
    recordedLimits.length = 0;
    await service.listAdminBroadcasts(10.5);
    await service.listAdminBroadcasts(Number.NaN);
    await service.listAdminBroadcasts(-5);
    await service.listAdminBroadcasts(0);
    await service.listAdminBroadcasts(999);
    assert.deepEqual(
      recordedLimits.slice(0, 5),
      [10, 30, 30, 30, 100],
      'listAdminBroadcasts harus membulatkan 10.5->10, NaN/-5/0->30, 999->100',
    );
  });

  it('[BUG-3C-02] subscribePush guest menyertakan setWhere pada onConflictDoUpdate dan mengembalikan subscribed:false saat returning() kosong', async () => {
    let capturedConflictArg: Record<string, unknown> | undefined;
    const mockDb = createMockDb({
      insertReturningRows: [],
      onConflictArg: (arg) => {
        capturedConflictArg = arg as Record<string, unknown>;
      },
    });
    const service = new NotificationsService(
      mockDb as never,
      createMockConfigService() as never,
    );

    const result = await service.subscribePush({
      subscriberType: 'guest',
      dto: {
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
        keys: {
          p256dh: 'BOr7fakeKeyForTestingP256dhValue1234567890',
          auth: 'fakeAuth123',
        },
        guestDeviceId: 'guest-dev-1',
      },
    });

    assert.ok(
      capturedConflictArg && 'setWhere' in capturedConflictArg && capturedConflictArg.setWhere !== undefined,
      'onConflictDoUpdate untuk guest wajib menyertakan setWhere agar tidak menimpa row admin/courier',
    );
    assert.deepEqual(result, {
      subscribed: false,
      id: null,
      subscriberType: 'guest',
    });
  });

  it('[SEC-3C-02] PublicNotificationsController memiliki metadata @Throttle ketat dan moderat sesuai endpoint', () => {
    const strictMethods = ['listGuestOrders', 'subscribeGuest', 'unsubscribeGuest'] as const;
    for (const methodName of strictMethods) {
      const handler = PublicNotificationsController.prototype[methodName];
      const limit = Reflect.getMetadata('THROTTLER:LIMITdefault', handler);
      const ttl = Reflect.getMetadata('THROTTLER:TTLdefault', handler);
      assert.equal(
        limit,
        10,
        `${methodName} harus memiliki THROTTLER:LIMITdefault === 10`,
      );
      assert.equal(
        ttl,
        60000,
        `${methodName} harus memiliki THROTTLER:TTLdefault === 60000`,
      );
    }

    const listPublicHandler = PublicNotificationsController.prototype.listPublic;
    assert.equal(
      Reflect.getMetadata('THROTTLER:LIMITdefault', listPublicHandler),
      30,
      'listPublic harus memiliki THROTTLER:LIMITdefault === 30',
    );
    assert.equal(
      Reflect.getMetadata('THROTTLER:TTLdefault', listPublicHandler),
      60000,
      'listPublic harus memiliki THROTTLER:TTLdefault === 60000',
    );
  });

  it('[SEC-3C-03] AdminNotificationsController.createBroadcast mencatat structured [AUDIT] log dengan adminUserId dan role', async () => {
    const mockDb = createMockDb({
      insertReturningRows: [
        {
          id: 'notif-audit-1',
          category: 'promo',
          title: 'Promo Akhir Pekan',
          body: 'Diskon 20% untuk semua varian sangray',
          targetPath: '/notifikasi',
          imageUrl: null,
        },
      ],
    });
    const service = new NotificationsService(
      mockDb as never,
      createMockConfigService() as never,
    );
    const controller = new AdminNotificationsController(service);

    const loggedMessages: string[] = [];
    const originalLog = Logger.prototype.log;
    Logger.prototype.log = function patchedLog(message: unknown, ...rest: unknown[]) {
      loggedMessages.push(String(message));
      return originalLog.call(this, message, ...rest);
    };

    try {
      await controller.createBroadcast(
        {
          category: 'promo',
          title: 'Promo Akhir Pekan',
          body: 'Diskon 20% untuk semua varian sangray',
          imageUrl: null,
          targetPath: null,
          isPinned: false,
          sendPush: false,
        },
        { user: { id: 'owner-1', role: 'owner' } } as never,
      );
    } finally {
      Logger.prototype.log = originalLog;
    }

    const auditLog = loggedMessages.find(
      (msg) =>
        msg.includes('[AUDIT]') &&
        msg.includes('adminUserId=owner-1') &&
        msg.includes('role=owner'),
    );
    assert.ok(
      auditLog,
      `Log [AUDIT] dengan adminUserId=owner-1 dan role=owner harus tercetak. Tercatat: ${JSON.stringify(loggedMessages)}`,
    );
  });

  it('[SEC-3C-06] listPublicNotifications dan listGuestOrderNotifications meredaksi createdByAdminId dari output publik', async () => {
    const { createHash } = await import('crypto');
    const rawAccessToken = 'guest-secret-access-token-123456';
    const accessTokenHash = createHash('sha256')
      .update(rawAccessToken)
      .digest('hex');

    const sensitiveBroadcastRow = {
      id: 'pub-notif-1',
      audience: 'guest_broadcast',
      category: 'promo',
      title: 'Promo Spesial',
      body: 'Isi promo',
      imageUrl: null,
      targetPath: '/promo',
      isPinned: false,
      promotionId: null,
      bannerId: null,
      orderId: null,
      isRead: false,
      readAt: null,
      createdByAdminId: 'admin-secret-uuid-999',
      expiresAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const sensitiveOrderRow = {
      ...sensitiveBroadcastRow,
      id: 'order-notif-1',
      audience: 'guest_order',
      orderId: 'order-uuid-1',
      createdByAdminId: 'admin-secret-uuid-999',
    };

    const mockDbPublic = createMockDb({
      selectRows: [sensitiveBroadcastRow],
    });
    const servicePublic = new NotificationsService(
      mockDbPublic as never,
      createMockConfigService() as never,
    );

    const publicItems = await servicePublic.listPublicNotifications({});
    assert.equal(publicItems.length, 1);
    assert.equal(
      'createdByAdminId' in (publicItems[0] as Record<string, unknown>),
      false,
      'listPublicNotifications tidak boleh menyertakan createdByAdminId pada output publik',
    );

    const mockDbGuest = createMockDb({
      orderRows: [
        {
          id: 'order-uuid-1',
          orderNumber: 'ORD-001',
          accessTokenHash,
        },
      ],
      selectRows: [sensitiveOrderRow],
    });
    const serviceGuest = new NotificationsService(
      mockDbGuest as never,
      createMockConfigService() as never,
    );

    const guestItems = await serviceGuest.listGuestOrderNotifications({
      orders: [{ orderNumber: 'ORD-001', accessToken: rawAccessToken }],
    });
    assert.equal(guestItems.length, 1);
    assert.equal(
      'createdByAdminId' in (guestItems[0] as Record<string, unknown>),
      false,
      'listGuestOrderNotifications tidak boleh menyertakan createdByAdminId pada output publik',
    );
  });

  it('[BUG-3C-07] dispatchWebPushToSubscribers mengirim TTL:3600 & timeout:5000 dengan chunk <= 50, dan createAdminBroadcast non-blocking', async () => {
    const vapidKeys = webpush.generateVAPIDKeys();
    const subscribers = Array.from({ length: 75 }, (_, i) => ({
      id: `sub-${i + 1}`,
      subscriberType: 'guest',
      endpoint: `https://fcm.googleapis.com/fcm/send/token-${i + 1}`,
      p256dh: 'BOr7fakeKeyForTestingP256dhValue1234567890',
      auth: 'fakeAuth123',
      isActive: true,
    }));

    const seenOptions: Array<Record<string, unknown>> = [];
    let inFlight = 0;
    let maxInFlight = 0;

    const webpushModulePath = require.resolve('web-push');
    const webpushCacheEntry = require.cache[webpushModulePath];
    const originalWebpushExports = webpushCacheEntry?.exports;
    const serviceModulePath = require.resolve('./notifications.service');
    const originalCachedServiceModule = require.cache[serviceModulePath];

    try {
      const stubbedSendNotification = (async (
        _sub: unknown,
        _payload: unknown,
        options?: Record<string, unknown>,
      ) => {
        inFlight += 1;
        if (inFlight > maxInFlight) maxInFlight = inFlight;
        seenOptions.push(options ?? {});
        await new Promise((resolve) => setTimeout(resolve, 10));
        inFlight -= 1;
        return { statusCode: 201, body: '', headers: {} };
      }) as unknown as typeof webpush.sendNotification;

      if (webpushCacheEntry) {
        webpushCacheEntry.exports = {
          ...(originalWebpushExports as Record<string, unknown>),
          sendNotification: stubbedSendNotification,
        };
      }

      delete require.cache[serviceModulePath];
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { NotificationsService: FreshNotificationsService } = require('./notifications.service') as {
        NotificationsService: typeof NotificationsService;
      };

      const mockDb = createMockDb({
        selectRows: subscribers,
      });
      const service = new FreshNotificationsService(
        mockDb as never,
        createMockConfigService({
          VAPID_PUBLIC_KEY: vapidKeys.publicKey,
          VAPID_PRIVATE_KEY: vapidKeys.privateKey,
        }) as never,
      );
      service.onModuleInit();

      const summary = await service.dispatchWebPushToSubscribers('guest', {
        title: 'Uji Chunk',
        body: 'Uji 75 subscriber',
      });

      assert.equal(summary.attempted, 75);
      assert.equal(summary.sent, 75);
      assert.ok(
        maxInFlight <= 50,
        `Concurrency Web Push harus dibatasi <= 50 per chunk, aktual maxInFlight=${maxInFlight}`,
      );
      assert.ok(seenOptions.length === 75);
      for (const opt of seenOptions) {
        assert.equal(opt.TTL, 3600, 'Opsi Web Push wajib memiliki TTL: 3600');
        assert.equal(opt.timeout, 5000, 'Opsi Web Push wajib memiliki timeout: 5000');
      }

      // Uji createAdminBroadcast non-blocking terhadap dispatchWebPushToSubscribers yang lambat (5 detik)
      let pendingTimer: NodeJS.Timeout | undefined;
      service.dispatchWebPushToSubscribers = () =>
        new Promise((resolve) => {
          pendingTimer = setTimeout(() => {
            resolve({ enabled: true, attempted: 75, sent: 75, deactivated: 0 });
          }, 5000);
          pendingTimer.unref();
        });

      const start = Date.now();
      const broadcastRes = await service.createAdminBroadcast(
        {
          category: 'promo',
          title: 'Broadcast Non-Blocking',
          body: 'Harus segera merespons tanpa menunggu 5 detik',
          imageUrl: null,
          targetPath: null,
          isPinned: false,
          sendPush: true,
        },
        'owner-1',
      );
      const elapsedMs = Date.now() - start;
      if (pendingTimer) clearTimeout(pendingTimer);

      assert.ok(
        elapsedMs < 500,
        `createAdminBroadcast harus non-blocking (< 500ms), aktual=${elapsedMs}ms`,
      );
      assert.ok(broadcastRes.notification);
      assert.ok(
        broadcastRes.push &&
          typeof broadcastRes.push.enabled === 'boolean' &&
          typeof broadcastRes.push.attempted === 'number' &&
          typeof broadcastRes.push.sent === 'number' &&
          typeof broadcastRes.push.deactivated === 'number',
        'createAdminBroadcast harus tetap mengembalikan { notification, push: { enabled, attempted, sent, deactivated } }',
      );
    } finally {
      if (webpushCacheEntry && originalWebpushExports) {
        webpushCacheEntry.exports = originalWebpushExports;
      }
      if (originalCachedServiceModule) {
        require.cache[serviceModulePath] = originalCachedServiceModule;
      } else {
        delete require.cache[serviceModulePath];
      }
    }
  });
});
