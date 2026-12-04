import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Reflector } from '@nestjs/core';
import {
  appSettings,
  businessExceptions,
  businessHours,
  pickupSlotRules,
  shippingMethods,
} from '../../database/schema';
import { ROLES_METADATA_KEY } from '../auth/auth.module';
import {
  AdminOperationsController,
  getLocalJakartaTime,
  OperationsService,
  PublicOperationsController,
} from './operations.module';
import { DEFAULT_STORE_OPERATIONS, StoreOperationsSettingsDto } from './operations.dto';

interface FakeDbState {
  businessHours: Array<Record<string, any>>;
  businessExceptions: Array<Record<string, any>>;
  pickupSlotRules: Array<Record<string, any>>;
  appSettings: Array<Record<string, any>>;
  shippingMethods: Array<Record<string, any>>;
}

function getTableName(table: unknown): keyof FakeDbState {
  if (table === businessHours) return 'businessHours';
  if (table === businessExceptions) return 'businessExceptions';
  if (table === pickupSlotRules) return 'pickupSlotRules';
  if (table === appSettings) return 'appSettings';
  if (table === shippingMethods) return 'shippingMethods';
  throw new Error('Unknown table in FakeDb');
}

function createFakeDb(initial?: Partial<FakeDbState>) {
  let seq = 1;
  const state: FakeDbState = {
    businessHours: initial?.businessHours ? [...initial.businessHours] : [],
    businessExceptions: initial?.businessExceptions ? [...initial.businessExceptions] : [],
    pickupSlotRules: initial?.pickupSlotRules ? [...initial.pickupSlotRules] : [],
    appSettings: initial?.appSettings ? [...initial.appSettings] : [],
    shippingMethods: initial?.shippingMethods ? [...initial.shippingMethods] : [],
  };

  // Evaluate simple Drizzle eq/inArray expressions by inspecting query chunks if present,
  // or fallback to matching rows using a lightweight predicate extractor.
  function matchWhere(rows: Array<Record<string, any>>, whereExpr: any): Array<Record<string, any>> {
    if (!whereExpr) return [...rows];
    const chunks: any[] = whereExpr.queryChunks ?? [];
    // Collect column names and param values from Drizzle SQL chunks
    const colNames: string[] = [];
    const values: any[] = [];
    const walk = (node: any) => {
      if (!node || typeof node !== 'object') return;
      if (node.name && typeof node.name === 'string' && node.table) {
        colNames.push(node.name);
        return;
      }
      if ('value' in node && node.encoder) {
        values.push(node.value);
        return;
      }
      if (Array.isArray(node.queryChunks)) {
        for (const c of node.queryChunks) walk(c);
      }
    };
    for (const c of chunks) walk(c);

    // Map snake_case DB column names to Drizzle JS property names
    const toCamel = (s: string) => s.replace(/_([a-z])/g, (_, ch) => ch.toUpperCase());
    if (colNames.length === 1 && values.length >= 1) {
      const prop = toCamel(colNames[0]);
      if (values.length === 1 && Array.isArray(values[0])) {
        const set = new Set(values[0]);
        return rows.filter((r) => set.has(r[prop]));
      }
      if (values.length === 1) {
        return rows.filter((r) => r[prop] === values[0]);
      }
      const set = new Set(values);
      return rows.filter((r) => set.has(r[prop]));
    }
    return [...rows];
  }

  const db: any = {
    select: () => ({
      from: (table: unknown) => {
        const key = getTableName(table);
        let whereExpr: any = null;
        const exec = async () => matchWhere(state[key], whereExpr);
        const builder: any = {
          where: (expr: any) => {
            whereExpr = expr;
            return builder;
          },
          orderBy: () => exec(),
          for: () => exec(),
          then: (resolve: any, reject: any) => exec().then(resolve, reject),
        };
        return builder;
      },
    }),
    insert: (table: unknown) => ({
      values: (vals: any) => {
        const key = getTableName(table);
        const items = Array.isArray(vals) ? vals : [vals];
        let conflictMode: 'none' | 'nothing' | 'update' = 'none';
        let conflictTarget: any = null;
        let conflictSet: any = null;

        const exec = async () => {
          const inserted: Array<Record<string, any>> = [];
          for (const item of items) {
            const row = { id: item.id ?? `fake-id-${seq++}`, ...item };
            const uniqueProp =
              conflictTarget?.name
                ? conflictTarget.name.replace(/_([a-z])/g, (_: string, c: string) => c.toUpperCase())
                : key === 'appSettings'
                  ? 'key'
                  : key === 'businessHours'
                    ? 'dayOfWeek'
                    : key === 'businessExceptions'
                      ? 'exceptionDate'
                      : null;

            const existingIdx = uniqueProp
              ? state[key].findIndex((r) => r[uniqueProp] === row[uniqueProp])
              : -1;

            if (existingIdx >= 0) {
              if (conflictMode === 'nothing') continue;
              if (conflictMode === 'update') {
                state[key][existingIdx] = { ...state[key][existingIdx], ...conflictSet };
                inserted.push(state[key][existingIdx]);
                continue;
              }
              const err: any = new Error('duplicate key value violates unique constraint');
              err.code = '23505';
              throw err;
            }
            state[key].push(row);
            inserted.push(row);
          }
          return inserted;
        };

        const builder: any = {
          onConflictDoNothing: (opts?: { target?: any }) => {
            conflictMode = 'nothing';
            conflictTarget = opts?.target ?? null;
            return builder;
          },
          onConflictDoUpdate: (opts: { target: any; set: any }) => {
            conflictMode = 'update';
            conflictTarget = opts.target;
            conflictSet = opts.set;
            return builder;
          },
          returning: () => exec(),
          then: (resolve: any, reject: any) => exec().then(resolve, reject),
        };
        return builder;
      },
    }),
    update: (table: unknown) => ({
      set: (patch: Record<string, any>) => {
        const key = getTableName(table);
        let whereExpr: any = null;
        const exec = async () => {
          const matched = matchWhere(state[key], whereExpr);
          for (const row of matched) {
            Object.assign(row, patch);
          }
          return matched;
        };
        const builder: any = {
          where: (expr: any) => {
            whereExpr = expr;
            return builder;
          },
          returning: () => exec(),
          then: (resolve: any, reject: any) => exec().then(resolve, reject),
        };
        return builder;
      },
    }),
    delete: (table: unknown) => {
      const key = getTableName(table);
      let whereExpr: any = null;
      const exec = async () => {
        const matched = matchWhere(state[key], whereExpr);
        const matchedSet = new Set(matched);
        state[key] = state[key].filter((r) => !matchedSet.has(r));
        return matched;
      };
      const builder: any = {
        where: (expr: any) => {
          whereExpr = expr;
          return builder;
        },
        returning: () => exec(),
        then: (resolve: any, reject: any) => exec().then(resolve, reject),
      };
      return builder;
    },
    transaction: async (fn: (tx: any) => Promise<any>) => fn(db),
  };

  return { db, state };
}

function buildStoreOps(overrides?: Partial<StoreOperationsSettingsDto>): StoreOperationsSettingsDto {
  return {
    ...DEFAULT_STORE_OPERATIONS,
    weeklySchedule: DEFAULT_STORE_OPERATIONS.weeklySchedule.map((d) => ({ ...d })),
    ...overrides,
  };
}

describe('Batch 2A-2 Adversarial & Hardening — operations.module.ts', () => {
  describe('1. Auto-slot generator & custom slot clamping ([BUG-2A-01], [BUG-2A-08])', () => {
    it('[BUG-2A-01] tetap men-generate slot otomatis ketika scheduledTimeSlots = [] (default)', async () => {
      const { db } = createFakeDb({
        appSettings: [
          {
            key: 'store_operations',
            value: buildStoreOps({
              isOpen: true,
              allowScheduledOrders: true,
              scheduledDayOffsets: [0, 1],
              scheduledTimeSlots: [],
              slotIntervalMinutes: 60,
            }),
          },
        ],
      });
      const service = new OperationsService(db);
      // Senin 2026-05-04 10:00 WIB (03:00 UTC)
      const slots = await service.getDeliverySlots(new Date('2026-05-04T03:00:00.000Z'));
      const today = slots.days.find((d) => d.isToday);
      assert.ok(today, 'Hari ini harus ada');
      assert.equal(today.isClosed, false);
      assert.ok(today.slots.length > 0, 'scheduledTimeSlots: [] harus men-generate slot otomatis, bukan []');
    });

    it('[BUG-2A-08] menyaring custom slot di luar jam buka toko (03:00-04:00 saat toko buka 09:00-22:00)', async () => {
      const { db } = createFakeDb({
        appSettings: [
          {
            key: 'store_operations',
            value: buildStoreOps({
              isOpen: true,
              scheduledDayOffsets: [0],
              scheduledTimeSlots: [
                { startTime: '03:00', endTime: '04:00' },
                { startTime: '10:00', endTime: '12:00' },
                { startTime: '22:30', endTime: '23:30' },
              ],
            }),
          },
        ],
      });
      const service = new OperationsService(db);
      const slots = await service.getDeliverySlots(new Date('2026-05-04T02:30:00.000Z')); // Senin 09:30 WIB
      const today = slots.days[0];
      assert.equal(today.slots.length, 1);
      assert.equal(today.slots[0].timeWindowLabel, '10:00 - 12:00 WIB');
    });
  });

  describe('2. Sinkronisasi closesNextDay end-to-end ([BUG-2A-02])', () => {
    it('getStoreStatus membaca closesNextDay dari store_operations pada malam hari & overnight carryover dini hari', async () => {
      const schedule = DEFAULT_STORE_OPERATIONS.weeklySchedule.map((d) =>
        d.day === 5
          ? { ...d, isOpen: true, closesNextDay: true, openTime: '18:00', closeTime: '02:00' }
          : { ...d },
      );
      const { db } = createFakeDb({
        appSettings: [{ key: 'store_operations', value: buildStoreOps({ weeklySchedule: schedule }) }],
      });
      const service = new OperationsService(db);

      // Jumat 2026-05-01 21:00 WIB (14:00 UTC)
      const fridayNight = await service.getStoreStatus(new Date('2026-05-01T14:00:00.000Z'));
      assert.equal(fridayNight.isOpen, true);
      assert.equal((fridayNight.todaySchedule as any).closesNextDay, true);

      // Sabtu 2026-05-02 01:00 WIB (2026-05-01 18:00 UTC) -> carryover dari Jumat 18:00-02:00
      const saturdayEarly = await service.getStoreStatus(new Date('2026-05-01T18:00:00.000Z'));
      assert.equal(saturdayEarly.isOpen, true);
      assert.equal((saturdayEarly.todaySchedule as any).type, 'overnight_carryover');
    });

    it('updateOperationsSettings dan upsertBusinessHours menyinkronkan closesNextDay secara dua arah', async () => {
      const { db, state } = createFakeDb();
      const service = new OperationsService(db);

      const schedule = DEFAULT_STORE_OPERATIONS.weeklySchedule.map((d) =>
        d.day === 5
          ? { ...d, isOpen: true, closesNextDay: true, openTime: '18:00', closeTime: '02:00' }
          : { ...d },
      );
      await service.updateOperationsSettings({ storeOperations: buildStoreOps({ weeklySchedule: schedule }) });

      const fridayRow = state.businessHours.find((h) => h.dayOfWeek === 5);
      assert.ok(fridayRow);
      assert.equal(fridayRow.closesNextDay, true);

      await service.upsertBusinessHours({
        dayOfWeek: 6,
        isClosed: false,
        closesNextDay: true,
        openTime: '19:00:00',
        closeTime: '01:00:00',
      });
      const storeOpsRow = state.appSettings.find((s) => s.key === 'store_operations');
      const satSchedule = storeOpsRow?.value?.weeklySchedule?.find((d: any) => d.day === 6);
      assert.equal(satSchedule?.closesNextDay, true);
    });
  });

  describe('3. Marker [EMERGENCY] & reopen cleanup ([BUG-2A-03])', () => {
    it('toggleEmergencyClose menandai [EMERGENCY], menyensor prefix di status, & updateOperationsSettings isOpen:true membersihkan darurat saja', async () => {
      const { db, state } = createFakeDb({
        appSettings: [{ key: 'store_operations', value: buildStoreOps({ isOpen: true }) }],
      });
      const service = new OperationsService(db);
      const todayDate = getLocalJakartaTime().dateStr;

      const closedStatus = await service.toggleEmergencyClose({ isClosed: true, reason: 'Mati lampu' });
      assert.equal(closedStatus.isOpen, false);
      assert.equal(closedStatus.message, 'Mati lampu');
      assert.ok(
        state.businessExceptions.some(
          (e) => e.exceptionDate === todayDate && String(e.reason).startsWith('[EMERGENCY] '),
        ),
      );

      // Reopen via updateOperationsSettings -> harus menghapus exception [EMERGENCY]
      await service.updateOperationsSettings({ storeOperations: buildStoreOps({ isOpen: true }) });
      assert.equal(state.businessExceptions.length, 0);

      // Tambahkan exception terencana non-darurat -> toggleEmergencyClose(false) TIDAK boleh menghapusnya
      state.businessExceptions.push({
        id: 'planned-1',
        exceptionDate: todayDate,
        isClosed: true,
        openTime: null,
        closeTime: null,
        closesNextDay: false,
        reason: 'Libur Nasional',
      });
      await service.toggleEmergencyClose({ isClosed: false });
      assert.equal(state.businessExceptions.length, 1);
      assert.equal(state.businessExceptions[0].reason, 'Libur Nasional');
    });
  });

  describe('4. allowAsap independen dari scheduledDayOffsets/allowScheduledOrders & overnight ([BUG-2A-04])', () => {
    it('allowAsap tetap memakai jadwal hari ini (bukan Senin) saat allowScheduledOrders:false atau scheduledDayOffsets:[1]', async () => {
      const { db } = createFakeDb({
        appSettings: [
          {
            key: 'store_operations',
            value: buildStoreOps({
              isOpen: true,
              allowScheduledOrders: false,
              scheduledDayOffsets: [1, 2],
            }),
          },
        ],
      });
      const service = new OperationsService(db);

      // Minggu 2026-05-03 14:00 WIB (07:00 UTC) -> Minggu tutup di DEFAULT_STORE_OPERATIONS!
      const sundaySlots = await service.getDeliverySlots(new Date('2026-05-03T07:00:00.000Z'));
      assert.equal(sundaySlots.allowAsap, false, 'Minggu libur harus allowAsap: false');

      // Senin 2026-05-04 14:00 WIB (07:00 UTC) -> Senin buka, allowAsap harus true walau allowScheduledOrders:false
      const mondaySlots = await service.getDeliverySlots(new Date('2026-05-04T07:00:00.000Z'));
      assert.equal(mondaySlots.allowAsap, true, 'Senin buka harus allowAsap: true walau allowScheduledOrders: false');
    });

    it('allowAsap bernilai true saat overnight_carryover sebelum cutoff 30 menit dan false setelah cutoff', async () => {
      const schedule = DEFAULT_STORE_OPERATIONS.weeklySchedule.map((d) =>
        d.day === 5
          ? { ...d, isOpen: true, closesNextDay: true, openTime: '18:00', closeTime: '02:00' }
          : { ...d },
      );
      const { db } = createFakeDb({
        appSettings: [{ key: 'store_operations', value: buildStoreOps({ weeklySchedule: schedule }) }],
      });
      const service = new OperationsService(db);

      // Sabtu 00:30 WIB (Jumat 17:30 UTC) -> masih dalam window overnight_carryover (< 01:30 cutoff)
      const earlyOpen = await service.getDeliverySlots(new Date('2026-05-01T17:30:00.000Z'));
      assert.equal(earlyOpen.allowAsap, true);

      // Sabtu 01:45 WIB (Jumat 18:45 UTC) -> melewati cutoff 01:30 WIB
      const afterCutoff = await service.getDeliverySlots(new Date('2026-05-01T18:45:00.000Z'));
      assert.equal(afterCutoff.allowAsap, false);
    });
  });

  describe('5. getLocalJakartaTime midnight hourCycle h23 ([BUG-2A-09])', () => {
    it('mengembalikan 00:00:00 (bukan 24:00:00) tepat pada tengah malam WIB', () => {
      const res = getLocalJakartaTime(new Date('2026-05-01T17:00:00.000Z'));
      assert.equal(res.dateStr, '2026-05-02');
      assert.equal(res.timeStr, '00:00:00');
    });
  });

  describe('6. RBAC @Roles & @Throttle metadata ([SEC-2A-04], [SEC-2A-07])', () => {
    it('seluruh mutasi AdminOperationsController hanya mengizinkan owner & manager (staff read-only)', () => {
      const reflector = new Reflector();
      const mutationHandlers: Array<keyof AdminOperationsController> = [
        'updateSettings',
        'toggleEmergency',
        'setHours',
        'createException',
        'deleteException',
        'updatePickupRules',
      ];

      const classRoles = reflector.get<string[]>(ROLES_METADATA_KEY, AdminOperationsController);
      assert.deepEqual(classRoles, ['owner'], 'AdminOperationsController harus membatasi akses hanya ke owner');

      for (const method of mutationHandlers) {
        const methodRoles = reflector.get<string[]>(
          ROLES_METADATA_KEY,
          AdminOperationsController.prototype[method],
        );
        const effective = methodRoles ?? classRoles;
        assert.deepEqual(
          effective,
          ['owner'],
          `${String(method)} harus membatasi akses hanya ke owner`,
        );
      }

      const readHandlers: Array<keyof AdminOperationsController> = [
        'listHours',
        'listExceptions',
        'getPickupRules',
      ];
      for (const method of readHandlers) {
        const methodRoles = reflector.get<string[]>(
          ROLES_METADATA_KEY,
          AdminOperationsController.prototype[method],
        );
        const effective = methodRoles ?? classRoles;
        assert.deepEqual(effective, ['owner'], `${String(method)} harus hanya dapat diakses oleh owner`);
      }
    });

    it('PublicOperationsController memiliki dekorator @Throttle', () => {
      const keys = Reflect.getMetadataKeys(PublicOperationsController);
      assert.ok(
        keys.some((k) => String(k).includes('THROTTLER')),
        'PublicOperationsController harus dilindungi @Throttle',
      );
    });
  });

  describe('7. Redaksi & allowlist getPublicOperationsSettings ([SEC-2A-05])', () => {
    it('menyaring key asing dari JSONB dan menyensor detail rekening/QRIS saat channel nonaktif pada endpoint publik', async () => {
      const { db } = createFakeDb({
        appSettings: [
          {
            key: 'store_operations',
            value: { ...buildStoreOps(), __extraSecretKey: 'leak-me' },
          },
          {
            key: 'payment_settings',
            value: {
              qrisEnabled: false,
              qrisImageUrl: 'https://cdn.example.com/secret-qris.png',
              bankTransferEnabled: false,
              bankName: 'BCA',
              bankAccountNumber: '1234567890',
              bankAccountHolder: 'PT Sangray',
              codEnabled: true,
              __internalToken: 'secret',
            },
          },
        ],
      });
      const service = new OperationsService(db);

      const publicSettings = await (service as any).getPublicOperationsSettings();
      assert.equal('__extraSecretKey' in publicSettings.storeOperations, false);
      assert.equal('__internalToken' in publicSettings.paymentSettings, false);
      assert.equal(publicSettings.paymentSettings.qrisImageUrl, null);
      assert.equal(publicSettings.paymentSettings.bankName, '');
      assert.equal(publicSettings.paymentSettings.bankAccountNumber, '');
      assert.equal(publicSettings.paymentSettings.bankAccountHolder, '');

      // getOperationsSettings (admin/internal) tetap mempertahankan data channel nonaktif agar bisa diedit admin
      const adminSettings = await service.getOperationsSettings();
      assert.equal('__extraSecretKey' in adminSettings.storeOperations, false);
      assert.equal(adminSettings.paymentSettings.qrisImageUrl, 'https://cdn.example.com/secret-qris.png');
      assert.equal(adminSettings.paymentSettings.bankAccountNumber, '1234567890');
    });
  });

  describe('8. [G4-T02] toggleEmergencyClose mempertahankan weeklySchedule & business_hours', () => {
    it('tetap mempertahankan jadwal Jumat 08:00-22:00 setelah toggle tutup dan buka kembali', async () => {
      const storeOps = buildStoreOps();
      storeOps.weeklySchedule = storeOps.weeklySchedule.map((d) =>
        d.day === 5 ? { ...d, isOpen: true, openTime: '08:00', closeTime: '22:00' } : d,
      );
      const { db, state } = createFakeDb({
        appSettings: [{ key: 'store_operations', value: storeOps }],
        businessHours: [
          { dayOfWeek: 5, isOpen: true, openTime: '08:00', closeTime: '22:00', closesNextDay: false },
        ],
      });
      const service = new OperationsService(db);

      await service.toggleEmergencyClose({ isClosed: true, reason: 'Listrik padam' });
      await service.toggleEmergencyClose({ isClosed: false });

      const afterStoreOps = state.appSettings.find((r) => r.key === 'store_operations')?.value;
      const fridaySchedule = afterStoreOps?.weeklySchedule?.find((d: any) => d.day === 5);
      const fridayHours = state.businessHours.find((h) => h.dayOfWeek === 5);

      assert.equal(afterStoreOps?.isOpen, true);
      assert.equal(fridaySchedule?.openTime, '08:00');
      assert.equal(fridaySchedule?.closeTime, '22:00');
      assert.equal(fridayHours?.openTime, '08:00');
      assert.equal(fridayHours?.closeTime, '22:00');
    });
  });
});
