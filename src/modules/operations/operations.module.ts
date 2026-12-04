import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  OnModuleInit,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import { ZodValidationPipe } from '../../common/http.common';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import {
  appSettings,
  businessExceptions,
  businessHours,
  pickupSlotRules,
  shippingMethods,
} from '../../database/schema';
import { AdminAuthGuard, AuthModule, Roles, RolesGuard } from '../auth/auth.module';
import { uuidParamSchema } from '../catalog/catalog.dto';
import {
  BusinessExceptionDto,
  businessExceptionSchema,
  BusinessHoursDto,
  businessHoursSchema,
  BusinessProfileSettingsDto,
  DEFAULT_BUSINESS_PROFILE,
  DEFAULT_DELIVERY_OPERATIONS,
  DEFAULT_PAYMENT_CHANNELS,
  DEFAULT_STORE_OPERATIONS,
  DeliveryOperationsSettingsDto,
  normalizePaymentChannelSettings,
  PaymentChannelSettingsDto,
  PickupSlotRulesDto,
  StoreOperationsSettingsDto,
  ToggleEmergencyDto,
  toggleEmergencySchema,
  UpdateOperationsSettingsDto,
  updateOperationsSettingsSchema,
  UpdateCourierStatusDto,
  updateCourierStatusSchema,
  updatePickupSlotRulesSchema,
} from './operations.dto';

export { normalizePaymentChannelSettings } from './operations.dto';

export const EMERGENCY_REASON_PREFIX = '[EMERGENCY] ';

export interface LocalStoreTime {
  dateStr: string;
  timeStr: string;
  isoDayOfWeek: number;
}

export function getLocalJakartaTime(date = new Date()): LocalStoreTime {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  const partMap: Record<string, string> = {};
  for (const p of parts) partMap[p.type] = p.value;

  const hour = partMap.hour === '24' ? '00' : partMap.hour;
  const dateStr = `${partMap.year}-${partMap.month}-${partMap.day}`;
  const timeStr = `${hour}:${partMap.minute}:${partMap.second}`;

  // Hitung ISO day of week (Senin = 1 s/d Minggu = 7)
  const dt = new Date(`${dateStr}T12:00:00Z`);
  const jsDay = dt.getUTCDay();
  const isoDayOfWeek = jsDay === 0 ? 7 : jsDay;

  return { dateStr, timeStr, isoDayOfWeek };
}

export function isTimeInWindow(
  current: string,
  open: string,
  close: string,
  closesNextDay: boolean,
): boolean {
  const normCurrent = current.slice(0, 5);
  const normOpen = open.slice(0, 5);
  const normClose = close.slice(0, 5);

  if (!closesNextDay) {
    return normCurrent >= normOpen && normCurrent < normClose;
  }
  // Untuk jadwal cross-midnight pada hari yang sama, jendela buka dimulai dari openTime s/d 23:59.
  // Carry-over dini hari (00:00 s/d closeTime) dievaluasi terhadap jadwal hari kemarin via isTimeInPrevDayOvernightWindow.
  return normCurrent >= normOpen;
}

export function isTimeInPrevDayOvernightWindow(current: string, prevClose: string): boolean {
  const normCurrent = current.slice(0, 5);
  const normClose = prevClose.slice(0, 5);
  return normCurrent < normClose;
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.slice(0, 5).split(':').map((v) => parseInt(v, 10));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function minutesToHHmm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function jsDayToIsoDay(jsDay: number): number {
  return jsDay === 0 ? 7 : jsDay;
}

function isoDayToJsDay(isoDay: number): number {
  return isoDay === 7 ? 0 : isoDay;
}

@Injectable()
export class OperationsService implements OnModuleInit {
  private readonly logger = new Logger(OperationsService.name);

  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async onModuleInit(): Promise<void> {
    if (process.env.DISABLE_AUTO_SEED === 'true') {
      return;
    }
    const [{ totalHours }] = await this.db
      .select({ totalHours: sql<number>`count(*)::int` })
      .from(businessHours);

    if (totalHours === 0) {
      this.logger.log(
        'Tabel business_hours kosong. Menginisialisasi jam buka default dari DEFAULT_STORE_OPERATIONS...',
      );
      await this.db
        .insert(businessHours)
        .values(
          DEFAULT_STORE_OPERATIONS.weeklySchedule.map((item) => ({
            dayOfWeek: jsDayToIsoDay(item.day),
            openTime: item.isOpen ? `${item.openTime}:00` : null,
            closeTime: item.isOpen ? `${item.closeTime}:00` : null,
            closesNextDay: Boolean(item.closesNextDay),
            isClosed: !item.isOpen,
          })),
        )
        .onConflictDoNothing({ target: businessHours.dayOfWeek });
    }

    const [{ totalPickupRules }] = await this.db
      .select({ totalPickupRules: sql<number>`count(*)::int` })
      .from(pickupSlotRules);

    if (totalPickupRules === 0) {
      this.logger.log('Tabel pickup_slot_rules kosong. Menginisialisasi aturan default pickup...');
      await this.db
        .insert(pickupSlotRules)
        .values({
          intervalMinutes: 15,
          preparationBufferMinutes: 20,
          advanceBookingDays: 3,
          isActive: true,
        })
        .onConflictDoNothing();
    }
  }

  async getStoreStatus(now = new Date()) {
    const { dateStr, timeStr, isoDayOfWeek } = getLocalJakartaTime(now);
    const yesterday = getLocalJakartaTime(new Date(now.getTime() - 24 * 60 * 60 * 1000));

    const [exceptionRows, hoursRows, activePickupRows, storeOpsRows] = await Promise.all([
      this.db
        .select()
        .from(businessExceptions)
        .where(inArray(businessExceptions.exceptionDate, [dateStr, yesterday.dateStr])),
      this.db
        .select()
        .from(businessHours)
        .where(inArray(businessHours.dayOfWeek, [isoDayOfWeek, yesterday.isoDayOfWeek])),
      this.db.select().from(pickupSlotRules).where(eq(pickupSlotRules.isActive, true)),
      this.db.select().from(appSettings).where(eq(appSettings.key, 'store_operations')),
    ]);

    const exception = exceptionRows.find((e) => e.exceptionDate === dateStr);
    const yesterdayException = exceptionRows.find((e) => e.exceptionDate === yesterday.dateStr);
    const regularHours = hoursRows.find((h) => h.dayOfWeek === isoDayOfWeek);
    const yesterdayRegularHours = hoursRows.find((h) => h.dayOfWeek === yesterday.isoDayOfWeek);
    const activePickupRule = activePickupRows[0];
    const rawStoreOps = storeOpsRows[0]?.value as Partial<StoreOperationsSettingsDto> | undefined;

    const todayJsDay = isoDayToJsDay(isoDayOfWeek);
    const yesterdayJsDay = isoDayToJsDay(yesterday.isoDayOfWeek);
    const storeOpsDaySchedule = Array.isArray(rawStoreOps?.weeklySchedule)
      ? rawStoreOps.weeklySchedule.find((d) => d.day === todayJsDay)
      : undefined;
    const yesterdayStoreOpsDay = Array.isArray(rawStoreOps?.weeklySchedule)
      ? rawStoreOps.weeklySchedule.find((d) => d.day === yesterdayJsDay)
      : undefined;

    let isOpen = false;
    let message = 'Kafe saat ini sedang tutup';
    let scheduleInfo: Record<string, unknown> = {};

    // 1. Pengecualian libur tanggal spesifik (termasuk toggle tutup darurat)
    if (exception && exception.isClosed) {
      const displayReason =
        exception.reason?.replace(EMERGENCY_REASON_PREFIX, '').trim() || 'Kafe libur khusus hari ini';
      scheduleInfo = {
        type: 'exception',
        date: exception.exceptionDate,
        isClosed: true,
        openTime: exception.openTime,
        closeTime: exception.closeTime,
        reason: displayReason,
      };
      isOpen = false;
      message = displayReason;
    } else if (rawStoreOps && rawStoreOps.isOpen === false) {
      // 2. Sumber tunggal tutup sementara dari app_settings.store_operations
      scheduleInfo = {
        type: 'store_operations_override',
        date: dateStr,
        isClosed: true,
        reason: rawStoreOps.closedNote || null,
      };
      isOpen = false;
      message = rawStoreOps.closedNote?.trim() || 'Kafe saat ini sedang tutup sementara';
    } else {
      // 3. Cek carry-over cross-midnight dari jadwal kemarin (mis. Jumat 20:00–02:00 saat Sabtu 01:00)
      const prevSchedule = yesterdayException
        ? {
            isClosed: yesterdayException.isClosed,
            openTime: yesterdayException.openTime,
            closeTime: yesterdayException.closeTime,
            closesNextDay: yesterdayException.closesNextDay,
          }
        : yesterdayStoreOpsDay
          ? {
              isClosed: !yesterdayStoreOpsDay.isOpen,
              openTime: yesterdayStoreOpsDay.isOpen ? `${yesterdayStoreOpsDay.openTime}:00` : null,
              closeTime: yesterdayStoreOpsDay.isOpen ? `${yesterdayStoreOpsDay.closeTime}:00` : null,
              closesNextDay: Boolean(yesterdayStoreOpsDay.closesNextDay),
            }
          : yesterdayRegularHours
            ? {
                isClosed: yesterdayRegularHours.isClosed,
                openTime: yesterdayRegularHours.openTime,
                closeTime: yesterdayRegularHours.closeTime,
                closesNextDay: yesterdayRegularHours.closesNextDay,
              }
            : null;

      if (
        prevSchedule &&
        !prevSchedule.isClosed &&
        prevSchedule.closesNextDay &&
        prevSchedule.closeTime &&
        isTimeInPrevDayOvernightWindow(timeStr, prevSchedule.closeTime)
      ) {
        isOpen = true;
        message = 'Kafe sedang buka (lanjutan jam operasional kemarin)';
        scheduleInfo = {
          type: 'overnight_carryover',
          fromDate: yesterday.dateStr,
          isClosed: false,
          openTime: prevSchedule.openTime,
          closeTime: prevSchedule.closeTime,
          closesNextDay: true,
        };
      } else if (exception && exception.openTime && exception.closeTime) {
        // 4. Jadwal khusus hari ini
        scheduleInfo = {
          type: 'exception',
          date: exception.exceptionDate,
          isClosed: false,
          openTime: exception.openTime,
          closeTime: exception.closeTime,
          closesNextDay: exception.closesNextDay,
          reason: exception.reason,
        };
        isOpen = isTimeInWindow(
          timeStr,
          exception.openTime,
          exception.closeTime,
          exception.closesNextDay,
        );
        message = isOpen ? 'Kafe sedang buka (Jadwal Khusus)' : 'Kafe di luar jam operasional khusus';
      } else if (storeOpsDaySchedule) {
        // 5. Sumber tunggal jadwal reguler dari app_settings.store_operations
        const dayClosesNextDay = Boolean(storeOpsDaySchedule.closesNextDay);
        scheduleInfo = {
          type: 'regular',
          dayOfWeek: isoDayOfWeek,
          isClosed: !storeOpsDaySchedule.isOpen,
          openTime: storeOpsDaySchedule.isOpen ? `${storeOpsDaySchedule.openTime}:00` : null,
          closeTime: storeOpsDaySchedule.isOpen ? `${storeOpsDaySchedule.closeTime}:00` : null,
          closesNextDay: dayClosesNextDay,
        };
        if (!storeOpsDaySchedule.isOpen) {
          isOpen = false;
          message = 'Kafe libur hari ini';
        } else {
          isOpen = isTimeInWindow(
            timeStr,
            storeOpsDaySchedule.openTime,
            storeOpsDaySchedule.closeTime,
            dayClosesNextDay,
          );
          message = isOpen ? 'Kafe sedang buka' : 'Kafe di luar jam operasional reguler';
        }
      } else if (regularHours) {
        // 6. Fallback ke tabel business_hours jika store_operations belum tersimpan
        scheduleInfo = {
          type: 'regular',
          dayOfWeek: regularHours.dayOfWeek,
          isClosed: regularHours.isClosed,
          openTime: regularHours.openTime,
          closeTime: regularHours.closeTime,
          closesNextDay: regularHours.closesNextDay,
        };

        if (regularHours.isClosed) {
          isOpen = false;
          message = 'Kafe libur hari ini';
        } else if (regularHours.openTime && regularHours.closeTime) {
          isOpen = isTimeInWindow(
            timeStr,
            regularHours.openTime,
            regularHours.closeTime,
            regularHours.closesNextDay,
          );
          message = isOpen ? 'Kafe sedang buka' : 'Kafe di luar jam operasional reguler';
        }
      }
    }

    return {
      isOpen,
      message,
      timezone: 'Asia/Jakarta',
      currentLocalTime: `${dateStr} ${timeStr}`,
      todaySchedule: scheduleInfo,
      pickupRules: activePickupRule ?? null,
    };
  }

  listBusinessHours() {
    return this.db.select().from(businessHours).orderBy(asc(businessHours.dayOfWeek));
  }

  async upsertBusinessHours(dto: BusinessHoursDto) {
    return this.db.transaction(async (tx) => {
      const [result] = await tx
        .insert(businessHours)
        .values(dto)
        .onConflictDoUpdate({
          target: businessHours.dayOfWeek,
          set: {
            openTime: dto.openTime ?? null,
            closeTime: dto.closeTime ?? null,
            closesNextDay: dto.closesNextDay,
            isClosed: dto.isClosed,
          },
        })
        .returning();

      // Sinkronkan entri hari terkait ke app_settings.store_operations agar tidak split-brain
      const [storeOpsRow] = await tx
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, 'store_operations'))
        .for('update');

      if (storeOpsRow?.value && typeof storeOpsRow.value === 'object') {
        const current = storeOpsRow.value as StoreOperationsSettingsDto;
        if (Array.isArray(current.weeklySchedule)) {
          const targetJsDay = isoDayToJsDay(dto.dayOfWeek);
          const updatedSchedule = current.weeklySchedule.map((item) =>
            item.day === targetJsDay
              ? {
                  ...item,
                  isOpen: !dto.isClosed,
                  closesNextDay: dto.closesNextDay,
                  openTime: dto.openTime ? dto.openTime.slice(0, 5) : item.openTime,
                  closeTime: dto.closeTime ? dto.closeTime.slice(0, 5) : item.closeTime,
                }
              : item,
          );
          await tx
            .update(appSettings)
            .set({
              value: { ...current, weeklySchedule: updatedSchedule },
              updatedAt: new Date(),
            })
            .where(eq(appSettings.key, 'store_operations'));
        }
      }

      return result;
    });
  }

  listBusinessExceptions() {
    return this.db.select().from(businessExceptions).orderBy(asc(businessExceptions.exceptionDate));
  }

  async createBusinessException(dto: BusinessExceptionDto) {
    try {
      const [row] = await this.db.insert(businessExceptions).values(dto).returning();
      return row;
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr?.code === '23505') {
        throw new BadRequestException(`Pengecualian tanggal '${dto.exceptionDate}' sudah ada`);
      }
      throw err;
    }
  }

  async deleteBusinessException(id: string) {
    const [deleted] = await this.db
      .delete(businessExceptions)
      .where(eq(businessExceptions.id, id))
      .returning();
    if (!deleted) throw new NotFoundException(`Pengecualian '${id}' tidak ditemukan`);
    return { deleted: true, id: deleted.id };
  }

  async getActivePickupSlotRules() {
    const [rule] = await this.db
      .select()
      .from(pickupSlotRules)
      .where(eq(pickupSlotRules.isActive, true));
    return rule ?? null;
  }

  async updatePickupSlotRules(id: string, dto: Partial<PickupSlotRulesDto>) {
    const [updated] = await this.db
      .update(pickupSlotRules)
      .set({ ...dto, updatedAt: new Date() })
      .where(eq(pickupSlotRules.id, id))
      .returning();

    if (!updated) throw new NotFoundException(`Aturan slot pickup '${id}' tidak ditemukan`);
    return updated;
  }

  async toggleEmergencyClose(dto: ToggleEmergencyDto) {
    const { dateStr } = getLocalJakartaTime();
    const reasonText = dto.reason?.trim() || 'Tutup sementara oleh pengelola';
    const storedReason = (
      reasonText.startsWith(EMERGENCY_REASON_PREFIX)
        ? reasonText
        : `${EMERGENCY_REASON_PREFIX}${reasonText}`
    ).slice(0, 200);
    const now = new Date();

    await this.db.transaction(async (tx) => {
      if (dto.isClosed) {
        await tx
          .insert(businessExceptions)
          .values({
            exceptionDate: dateStr,
            isClosed: true,
            openTime: null,
            closeTime: null,
            closesNextDay: false,
            reason: storedReason,
          })
          .onConflictDoUpdate({
            target: businessExceptions.exceptionDate,
            set: {
              isClosed: true,
              openTime: null,
              closeTime: null,
              closesNextDay: false,
              reason: storedReason,
            },
          });
      } else {
        const [existing] = await tx
          .select()
          .from(businessExceptions)
          .where(eq(businessExceptions.exceptionDate, dateStr))
          .for('update');

        if (existing && existing.reason?.startsWith(EMERGENCY_REASON_PREFIX)) {
          await tx
            .delete(businessExceptions)
            .where(eq(businessExceptions.id, existing.id));
        }
      }

      // Sinkronkan status isOpen & closedNote ke app_settings.store_operations agar tidak split-brain
      const [storeRow] = await tx
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, 'store_operations'))
        .for('update');

      const baseStoreOps: StoreOperationsSettingsDto =
        storeRow?.value && typeof storeRow.value === 'object'
          ? {
              ...DEFAULT_STORE_OPERATIONS,
              ...(storeRow.value as Partial<StoreOperationsSettingsDto>),
              weeklySchedule:
                Array.isArray((storeRow.value as Partial<StoreOperationsSettingsDto>).weeklySchedule) &&
                ((storeRow.value as Partial<StoreOperationsSettingsDto>).weeklySchedule?.length ?? 0) > 0
                  ? ((storeRow.value as Partial<StoreOperationsSettingsDto>).weeklySchedule as StoreOperationsSettingsDto['weeklySchedule'])
                  : DEFAULT_STORE_OPERATIONS.weeklySchedule,
            }
          : { ...DEFAULT_STORE_OPERATIONS };

      const syncedStoreOps: StoreOperationsSettingsDto = {
        ...baseStoreOps,
        isOpen: !dto.isClosed,
        closedNote: dto.isClosed ? reasonText : '',
      };

      await tx
        .insert(appSettings)
        .values({
          key: 'store_operations',
          value: syncedStoreOps,
          valueType: 'json',
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value: syncedStoreOps,
            valueType: 'json',
            updatedAt: now,
          },
        });
    });

    return this.getStoreStatus();
  }

  async getDeliverySlots(now = new Date()) {
    const [storeStatus, opsSettings, activeShippingRows] = await Promise.all([
      this.getStoreStatus(now),
      this.getOperationsSettings(),
      this.db.select().from(shippingMethods).where(eq(shippingMethods.isActive, true)),
    ]);
    const { storeOperations, deliveryOperations } = opsSettings;
    const { dateStr, timeStr, isoDayOfWeek } = getLocalJakartaTime(now);

    const allowScheduledOrders = storeOperations.allowScheduledOrders !== false;
    const scheduledMaxDaysAhead = Math.min(
      7,
      Math.max(0, Number(storeOperations.scheduledMaxDaysAhead ?? 1)),
    );
    const slotIntervalMinutes = storeOperations.slotIntervalMinutes === 30 ? 30 : 60;
    const customDayOffsets = Array.isArray(storeOperations.scheduledDayOffsets)
      ? Array.from(
          new Set(
            storeOperations.scheduledDayOffsets
              .map((n) => Math.trunc(Number(n)))
              .filter((n) => Number.isFinite(n) && n >= 0 && n <= 7),
          ),
        ).sort((a, b) => a - b)
      : Array.from({ length: scheduledMaxDaysAhead + 1 }, (_, i) => i);
    const hasCustomTimeSlots =
      Array.isArray(storeOperations.scheduledTimeSlots) &&
      storeOperations.scheduledTimeSlots.length > 0;
    const customTimeSlots = hasCustomTimeSlots
      ? [...(storeOperations.scheduledTimeSlots ?? [])].sort((a, b) =>
          a.startTime.localeCompare(b.startTime),
        )
      : [];

    const BUFFER_MINUTES = 45;
    const today = new Date(`${dateStr}T00:00:00+07:00`);

    const days = [];
    if (allowScheduledOrders) {
      for (const i of customDayOffsets) {
        const d = new Date(today.getTime() + i * 24 * 60 * 60 * 1000);
        const dParts = getLocalJakartaTime(d);
        let label = 'Hari Ini';
        if (i === 1) label = 'Besok';
        else if (i === 2) label = 'Lusa';
        else if (i > 2) {
          label = new Intl.DateTimeFormat('id-ID', {
            timeZone: 'Asia/Jakarta',
            weekday: 'long',
          }).format(d);
        }
        days.push({
          dateKey: dParts.dateStr,
          isoDayOfWeek: dParts.isoDayOfWeek,
          jsDay: isoDayToJsDay(dParts.isoDayOfWeek),
          label,
          formattedDate: new Intl.DateTimeFormat('id-ID', {
            timeZone: 'Asia/Jakarta',
            weekday: 'long',
            day: 'numeric',
            month: 'short',
          }).format(d),
          isToday: i === 0,
        });
      }
    }

    const exceptionDatesToQuery = Array.from(new Set([dateStr, ...days.map((d) => d.dateKey)]));
    const exceptionRows = await this.db
      .select()
      .from(businessExceptions)
      .where(inArray(businessExceptions.exceptionDate, exceptionDatesToQuery));
    const exceptionMap = new Map(exceptionRows.map((row) => [row.exceptionDate, row]));

    const scheduleMap = new Map(storeOperations.weeklySchedule.map((item) => [item.day, item]));

    // Hitung jendela jam pemenuhan dari shipping_methods aktif (ADR-013), fallback ke deliveryOperations jika kosong
    const activeDeliveryMethods = activeShippingRows.filter((m) => m.fulfillmentKind !== 'pickup');
    const hasPickupMethod = activeShippingRows.some((m) => m.fulfillmentKind === 'pickup');
    const hasAnyShippingMethods = activeShippingRows.length > 0;

    const activeStarts: number[] = [];
    const activeEnds: number[] = [];

    if (activeDeliveryMethods.length > 0) {
      for (const method of activeDeliveryMethods) {
        const op = (method.operatingHours ?? {}) as { startTime?: string; endTime?: string };
        if (op.startTime && op.endTime) {
          activeStarts.push(hhmmToMinutes(op.startTime));
          activeEnds.push(hhmmToMinutes(op.endTime));
        }
      }
    } else if (!hasAnyShippingMethods) {
      if (deliveryOperations.isCafeCourierOnline) {
        activeStarts.push(hhmmToMinutes(deliveryOperations.cafeCourierStartTime));
        activeEnds.push(hhmmToMinutes(deliveryOperations.cafeCourierEndTime));
      }
      if (deliveryOperations.isGoSendEnabled) {
        activeStarts.push(hhmmToMinutes(deliveryOperations.gosendStartTime));
        activeEnds.push(hhmmToMinutes(deliveryOperations.gosendEndTime));
      }
    }

    const deliveryActive = hasAnyShippingMethods
      ? activeDeliveryMethods.length > 0 || hasPickupMethod
      : deliveryOperations.isCafeCourierOnline || deliveryOperations.isGoSendEnabled;

    const refOpenDay = storeOperations.weeklySchedule.find((d) => d.isOpen);
    const refStoreOpenMin = refOpenDay ? hhmmToMinutes(refOpenDay.openTime) : 9 * 60;
    const refStoreCloseMin = refOpenDay ? hhmmToMinutes(refOpenDay.closeTime) : 22 * 60;

    const rawDeliveryStartMin = activeStarts.length > 0 ? Math.min(...activeStarts) : refStoreOpenMin;
    const rawDeliveryEndMin = activeEnds.length > 0 ? Math.max(...activeEnds) : refStoreCloseMin;
    const summaryStartMin = Math.max(refStoreOpenMin, rawDeliveryStartMin);
    const summaryEndMin = Math.min(refStoreCloseMin, rawDeliveryEndMin);

    const currentMinuteOfDay = hhmmToMinutes(timeStr);

    // Hitung status & jendela hari ini secara independen dari allowScheduledOrders / scheduledDayOffsets
    const todayException = exceptionMap.get(dateStr);
    const todaySchedule = scheduleMap.get(isoDayToJsDay(isoDayOfWeek));
    let todayIsClosed = false;
    if (!deliveryActive || todayException?.isClosed || !storeOperations.isOpen) {
      todayIsClosed = true;
    } else if (!todayException && todaySchedule && !todaySchedule.isOpen) {
      todayIsClosed = true;
    }

    const todayStoreOpenMin =
      todayException && todayException.openTime
        ? hhmmToMinutes(todayException.openTime)
        : todaySchedule
          ? hhmmToMinutes(todaySchedule.openTime)
          : refStoreOpenMin;
    const todayClosesNextDay =
      todayException && todayException.closeTime
        ? Boolean(todayException.closesNextDay)
        : Boolean(todaySchedule?.closesNextDay);
    const todayRawCloseMin =
      todayException && todayException.closeTime
        ? hhmmToMinutes(todayException.closeTime)
        : todaySchedule
          ? hhmmToMinutes(todaySchedule.closeTime)
          : refStoreCloseMin;
    const todayStoreCloseMin = todayClosesNextDay ? 24 * 60 : todayRawCloseMin;

    let todayWindowStartMin = Math.max(todayStoreOpenMin, rawDeliveryStartMin);
    let todayWindowEndMin = Math.min(todayStoreCloseMin, rawDeliveryEndMin);

    const resultDays = days.map((day) => {
      const exception = exceptionMap.get(day.dateKey);
      const daySchedule = scheduleMap.get(day.jsDay);

      let isClosedDay = false;
      let closedReason: string | null = null;

      if (!deliveryActive) {
        isClosedDay = true;
        closedReason = 'Layanan pengiriman sedang tidak aktif';
      } else if (exception?.isClosed) {
        isClosedDay = true;
        closedReason =
          exception.reason?.replace(EMERGENCY_REASON_PREFIX, '').trim() ||
          'Kafe libur khusus pada tanggal ini';
      } else if (day.isToday && !storeOperations.isOpen) {
        isClosedDay = true;
        closedReason = storeOperations.closedNote?.trim() || 'Kafe sedang tutup sementara';
      } else if (!exception && daySchedule && !daySchedule.isOpen) {
        isClosedDay = true;
        closedReason = 'Kafe libur reguler pada hari ini';
      }

      if (isClosedDay) {
        return {
          dateKey: day.dateKey,
          label: day.label,
          formattedDate: day.formattedDate,
          isToday: day.isToday,
          isClosed: true,
          closedReason,
          slots: [],
        };
      }

      const dayStoreOpenMin =
        exception && exception.openTime
          ? hhmmToMinutes(exception.openTime)
          : daySchedule
            ? hhmmToMinutes(daySchedule.openTime)
            : refStoreOpenMin;
      const dayClosesNextDay =
        exception && exception.closeTime
          ? Boolean(exception.closesNextDay)
          : Boolean(daySchedule?.closesNextDay);
      const dayRawCloseMin =
        exception && exception.closeTime
          ? hhmmToMinutes(exception.closeTime)
          : daySchedule
            ? hhmmToMinutes(daySchedule.closeTime)
            : refStoreCloseMin;
      const dayStoreCloseMin = dayClosesNextDay ? 24 * 60 : dayRawCloseMin;

      const effectiveStartMin = Math.max(dayStoreOpenMin, rawDeliveryStartMin);
      const effectiveEndMin = Math.min(dayStoreCloseMin, rawDeliveryEndMin);

      if (day.isToday) {
        todayWindowStartMin = effectiveStartMin;
        todayWindowEndMin = effectiveEndMin;
      }

      const slots = [];
      if (hasCustomTimeSlots) {
        for (const customSlot of customTimeSlots) {
          const slotStartMin = hhmmToMinutes(customSlot.startTime);
          const slotEndMin = hhmmToMinutes(customSlot.endTime);
          if (slotStartMin >= slotEndMin) continue;
          if (slotStartMin < effectiveStartMin || slotEndMin > effectiveEndMin) continue;

          const startHourStr = customSlot.startTime.slice(0, 5);
          const endHourStr = customSlot.endTime.slice(0, 5);
          const slotStartIso = `${day.dateKey}T${startHourStr}:00+07:00`;
          const slotEndIso = `${day.dateKey}T${endHourStr}:00+07:00`;

          let isAvailable = true;
          let unavailableReason: string | null = null;

          if (day.isToday && currentMinuteOfDay + BUFFER_MINUTES > slotEndMin) {
            isAvailable = false;
            unavailableReason = 'Waktu pemesanan untuk slot ini telah berakhir';
          }

          slots.push({
            id: `${day.dateKey}_${startHourStr}-${endHourStr}`,
            date: day.dateKey,
            startTime: slotStartIso,
            endTime: slotEndIso,
            timeWindowLabel: `${startHourStr} - ${endHourStr} WIB`,
            isAvailable,
            unavailableReason,
          });
        }
      } else {
        for (let cursor = effectiveStartMin; cursor < effectiveEndMin; cursor += slotIntervalMinutes) {
          const slotStartMin = cursor;
          const slotEndMin = Math.min(cursor + slotIntervalMinutes, effectiveEndMin);
          if (slotStartMin >= slotEndMin) continue;

          const startHourStr = minutesToHHmm(slotStartMin);
          const endHourStr = minutesToHHmm(slotEndMin);

          const slotStartIso = `${day.dateKey}T${startHourStr}:00+07:00`;
          const slotEndIso = `${day.dateKey}T${endHourStr}:00+07:00`;

          let isAvailable = true;
          let unavailableReason: string | null = null;

          if (day.isToday && currentMinuteOfDay + BUFFER_MINUTES > slotEndMin) {
            isAvailable = false;
            unavailableReason = 'Waktu pemesanan untuk slot ini telah berakhir';
          }

          slots.push({
            id: `${day.dateKey}_${startHourStr}-${endHourStr}`,
            date: day.dateKey,
            startTime: slotStartIso,
            endTime: slotEndIso,
            timeWindowLabel: `${startHourStr} - ${endHourStr} WIB`,
            isAvailable,
            unavailableReason,
          });
        }
      }

      return {
        dateKey: day.dateKey,
        label: day.label,
        formattedDate: day.formattedDate,
        isToday: day.isToday,
        isClosed: false,
        closedReason: null,
        slots,
      };
    });

    const isOvernightCarryover =
      storeStatus.isOpen &&
      (storeStatus.todaySchedule as { type?: string } | undefined)?.type === 'overnight_carryover';

    let asapCutoffMin = Math.max(todayWindowStartMin, todayWindowEndMin - 30);
    let isWithinDeliveryHours =
      !todayIsClosed &&
      deliveryActive &&
      currentMinuteOfDay >= todayWindowStartMin &&
      currentMinuteOfDay <= asapCutoffMin;

    if (isOvernightCarryover) {
      const carryoverClose = String(
        (storeStatus.todaySchedule as { closeTime?: string } | undefined)?.closeTime ?? '00:00',
      );
      const carryoverEndMin = hhmmToMinutes(carryoverClose);
      asapCutoffMin = Math.max(0, carryoverEndMin - 30);
      isWithinDeliveryHours = deliveryActive && currentMinuteOfDay <= asapCutoffMin;
    }

    const allowAsap = storeStatus.isOpen && isWithinDeliveryHours;

    let asapUnavailableReason: string | null = null;
    if (!deliveryActive) {
      asapUnavailableReason = 'Layanan pengiriman sedang tidak aktif';
    } else if (!storeStatus.isOpen) {
      asapUnavailableReason = storeStatus.message || 'Kafe saat ini sedang tutup';
    } else if (!isWithinDeliveryHours) {
      asapUnavailableReason = `Pengantaran instan hanya tersedia pukul ${minutesToHHmm(todayWindowStartMin)} - ${minutesToHHmm(asapCutoffMin)} WIB`;
    }

    return {
      storeStatus,
      currentLocalTime: `${dateStr} ${timeStr}`,
      allowAsap,
      allowScheduled: allowScheduledOrders,
      scheduledMaxDaysAhead,
      slotIntervalMinutes,
      asapEstimatedMinutes: 25,
      asapUnavailableReason,
      operatingHours: {
        deliveryStart: `${minutesToHHmm(summaryStartMin)} WIB`,
        deliveryEnd: `${minutesToHHmm(summaryEndMin)} WIB`,
      },
      days: resultDays,
    };
  }

  async getOperationsSettings() {
    const keys = [
      'store_operations',
      'delivery_operations',
      'business_profile',
      'payment_settings',
    ] as const;

    const rows = await this.db
      .select()
      .from(appSettings)
      .where(inArray(appSettings.key, [...keys]));

    const map = new Map<string, unknown>();
    for (const row of rows) {
      map.set(row.key, row.value);
    }

    const rawStore = map.get('store_operations') as Partial<StoreOperationsSettingsDto> | undefined;
    const rawDelivery = map.get('delivery_operations') as Partial<DeliveryOperationsSettingsDto> | undefined;
    const rawProfile = map.get('business_profile') as Partial<BusinessProfileSettingsDto> | undefined;
    const rawPayment = map.get('payment_settings') as Record<string, unknown> | undefined;

    const rawWeeklySchedule =
      Array.isArray(rawStore?.weeklySchedule) && rawStore.weeklySchedule.length > 0
        ? rawStore.weeklySchedule
        : DEFAULT_STORE_OPERATIONS.weeklySchedule;

    const storeOperations: StoreOperationsSettingsDto = {
      isOpen:
        typeof rawStore?.isOpen === 'boolean' ? rawStore.isOpen : DEFAULT_STORE_OPERATIONS.isOpen,
      closedNote:
        typeof rawStore?.closedNote === 'string'
          ? rawStore.closedNote
          : DEFAULT_STORE_OPERATIONS.closedNote,
      allowScheduledOrders:
        typeof rawStore?.allowScheduledOrders === 'boolean'
          ? rawStore.allowScheduledOrders
          : DEFAULT_STORE_OPERATIONS.allowScheduledOrders,
      scheduledMaxDaysAhead:
        typeof rawStore?.scheduledMaxDaysAhead === 'number'
          ? rawStore.scheduledMaxDaysAhead
          : DEFAULT_STORE_OPERATIONS.scheduledMaxDaysAhead,
      slotIntervalMinutes:
        rawStore?.slotIntervalMinutes === 30 || rawStore?.slotIntervalMinutes === 60
          ? rawStore.slotIntervalMinutes
          : DEFAULT_STORE_OPERATIONS.slotIntervalMinutes,
      scheduledDayOffsets: Array.isArray(rawStore?.scheduledDayOffsets)
        ? rawStore.scheduledDayOffsets
        : DEFAULT_STORE_OPERATIONS.scheduledDayOffsets,
      scheduledTimeSlots: Array.isArray(rawStore?.scheduledTimeSlots)
        ? rawStore.scheduledTimeSlots
        : DEFAULT_STORE_OPERATIONS.scheduledTimeSlots,
      weeklySchedule: rawWeeklySchedule.map((item) => ({
        day: item.day,
        label: item.label,
        isOpen: Boolean(item.isOpen),
        closesNextDay: Boolean(item.closesNextDay),
        openTime: item.openTime,
        closeTime: item.closeTime,
      })),
    };

    const deliveryOperations = this.normalizeDeliveryOperations(rawDelivery);

    const businessProfile: BusinessProfileSettingsDto = {
      storeName:
        typeof rawProfile?.storeName === 'string'
          ? rawProfile.storeName
          : DEFAULT_BUSINESS_PROFILE.storeName,
      branchName:
        typeof rawProfile?.branchName === 'string'
          ? rawProfile.branchName
          : DEFAULT_BUSINESS_PROFILE.branchName,
      outletAddress:
        typeof rawProfile?.outletAddress === 'string'
          ? rawProfile.outletAddress
          : DEFAULT_BUSINESS_PROFILE.outletAddress,
      cashierWhatsapp:
        typeof rawProfile?.cashierWhatsapp === 'string'
          ? rawProfile.cashierWhatsapp
          : DEFAULT_BUSINESS_PROFILE.cashierWhatsapp,
      tagline:
        typeof rawProfile?.tagline === 'string'
          ? rawProfile.tagline
          : DEFAULT_BUSINESS_PROFILE.tagline,
      mapsUrl:
        typeof rawProfile?.mapsUrl === 'string'
          ? rawProfile.mapsUrl
          : DEFAULT_BUSINESS_PROFILE.mapsUrl,
    };

    const paymentSettings: PaymentChannelSettingsDto = normalizePaymentChannelSettings(rawPayment);

    return {
      storeOperations,
      deliveryOperations,
      businessProfile,
      paymentSettings,
    };
  }

  async getPublicOperationsSettings() {
    const settings = await this.getOperationsSettings();
    const { paymentSettings } = settings;
    return {
      ...settings,
      paymentSettings: {
        ...paymentSettings,
        qrisImageUrl: paymentSettings.qrisEnabled ? paymentSettings.qrisImageUrl : null,
        bankName: paymentSettings.bankTransferEnabled ? paymentSettings.bankName : '',
        bankAccountNumber: paymentSettings.bankTransferEnabled
          ? paymentSettings.bankAccountNumber
          : '',
        bankAccountHolder: paymentSettings.bankTransferEnabled
          ? paymentSettings.bankAccountHolder
          : '',
      },
    };
  }

  async updateOperationsSettings(dto: UpdateOperationsSettingsDto) {
    const now = new Date();
    const entries: Array<{ key: string; value: unknown }> = [];

    if (dto.storeOperations !== undefined) {
      entries.push({ key: 'store_operations', value: dto.storeOperations });
    }
    if (dto.deliveryOperations !== undefined) {
      entries.push({ key: 'delivery_operations', value: dto.deliveryOperations });
    }
    if (dto.businessProfile !== undefined) {
      entries.push({ key: 'business_profile', value: dto.businessProfile });
    }
    if (dto.paymentSettings !== undefined) {
      entries.push({
        key: 'payment_settings',
        value: normalizePaymentChannelSettings(dto.paymentSettings as Record<string, unknown>),
      });
    }

    if (entries.length > 0) {
      await this.db.transaction(async (tx) => {
        for (const entry of entries) {
          await tx
            .insert(appSettings)
            .values({
              key: entry.key,
              value: entry.value,
              valueType: 'json',
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: appSettings.key,
              set: {
                value: entry.value,
                valueType: 'json',
                updatedAt: now,
              },
            });
        }

        // Sinkronkan business_hours saat storeOperations diperbarui agar sumber tunggal tetap konsisten
        if (dto.storeOperations !== undefined) {
          for (const item of dto.storeOperations.weeklySchedule) {
            const isoDay = jsDayToIsoDay(item.day);
            const payload = {
              dayOfWeek: isoDay,
              openTime: item.isOpen ? `${item.openTime}:00` : null,
              closeTime: item.isOpen ? `${item.closeTime}:00` : null,
              closesNextDay: Boolean(item.closesNextDay),
              isClosed: !item.isOpen,
            };
            await tx
              .insert(businessHours)
              .values(payload)
              .onConflictDoUpdate({
                target: businessHours.dayOfWeek,
                set: {
                  openTime: payload.openTime,
                  closeTime: payload.closeTime,
                  closesNextDay: payload.closesNextDay,
                  isClosed: payload.isClosed,
                },
              });
          }

          if (dto.storeOperations.isOpen === true) {
            const { dateStr } = getLocalJakartaTime(now);
            const [todayEmergency] = await tx
              .select()
              .from(businessExceptions)
              .where(eq(businessExceptions.exceptionDate, dateStr))
              .for('update');
            if (
              todayEmergency &&
              todayEmergency.isClosed &&
              todayEmergency.reason?.startsWith(EMERGENCY_REASON_PREFIX)
            ) {
              await tx
                .delete(businessExceptions)
                .where(eq(businessExceptions.id, todayEmergency.id));
            }
          }
        }
      });
    }

    return this.getOperationsSettings();
  }

  private normalizeDeliveryOperations(
    rawDelivery?: Partial<DeliveryOperationsSettingsDto>,
  ): DeliveryOperationsSettingsDto {
    return {
      isCafeCourierOnline:
        typeof rawDelivery?.isCafeCourierOnline === 'boolean'
          ? rawDelivery.isCafeCourierOnline
          : DEFAULT_DELIVERY_OPERATIONS.isCafeCourierOnline,
      cafeCourierOfflineReason:
        typeof rawDelivery?.cafeCourierOfflineReason === 'string'
          ? rawDelivery.cafeCourierOfflineReason.trim()
          : DEFAULT_DELIVERY_OPERATIONS.cafeCourierOfflineReason,
      courierMaxDistanceKm:
        typeof rawDelivery?.courierMaxDistanceKm === 'number'
          ? rawDelivery.courierMaxDistanceKm
          : DEFAULT_DELIVERY_OPERATIONS.courierMaxDistanceKm,
      courierActiveSlots: Array.isArray(rawDelivery?.courierActiveSlots)
        ? rawDelivery.courierActiveSlots
        : DEFAULT_DELIVERY_OPERATIONS.courierActiveSlots,
      cafeCourierStartTime:
        typeof rawDelivery?.cafeCourierStartTime === 'string'
          ? rawDelivery.cafeCourierStartTime
          : DEFAULT_DELIVERY_OPERATIONS.cafeCourierStartTime,
      cafeCourierEndTime:
        typeof rawDelivery?.cafeCourierEndTime === 'string'
          ? rawDelivery.cafeCourierEndTime
          : DEFAULT_DELIVERY_OPERATIONS.cafeCourierEndTime,
      cafeCourierFee:
        typeof rawDelivery?.cafeCourierFee === 'number'
          ? rawDelivery.cafeCourierFee
          : DEFAULT_DELIVERY_OPERATIONS.cafeCourierFee,
      isGoSendEnabled:
        typeof rawDelivery?.isGoSendEnabled === 'boolean'
          ? rawDelivery.isGoSendEnabled
          : DEFAULT_DELIVERY_OPERATIONS.isGoSendEnabled,
      gosendStartTime:
        typeof rawDelivery?.gosendStartTime === 'string'
          ? rawDelivery.gosendStartTime
          : DEFAULT_DELIVERY_OPERATIONS.gosendStartTime,
      gosendEndTime:
        typeof rawDelivery?.gosendEndTime === 'string'
          ? rawDelivery.gosendEndTime
          : DEFAULT_DELIVERY_OPERATIONS.gosendEndTime,
      gosendMaxDistanceKm:
        typeof rawDelivery?.gosendMaxDistanceKm === 'number'
          ? rawDelivery.gosendMaxDistanceKm
          : DEFAULT_DELIVERY_OPERATIONS.gosendMaxDistanceKm,
      gosendFee:
        typeof rawDelivery?.gosendFee === 'number'
          ? rawDelivery.gosendFee
          : DEFAULT_DELIVERY_OPERATIONS.gosendFee,
      gosendPeakEnabled:
        typeof rawDelivery?.gosendPeakEnabled === 'boolean'
          ? rawDelivery.gosendPeakEnabled
          : DEFAULT_DELIVERY_OPERATIONS.gosendPeakEnabled,
      gosendPeakStartTime:
        typeof rawDelivery?.gosendPeakStartTime === 'string'
          ? rawDelivery.gosendPeakStartTime
          : DEFAULT_DELIVERY_OPERATIONS.gosendPeakStartTime,
      gosendPeakEndTime:
        typeof rawDelivery?.gosendPeakEndTime === 'string'
          ? rawDelivery.gosendPeakEndTime
          : DEFAULT_DELIVERY_OPERATIONS.gosendPeakEndTime,
      gosendPeakFee:
        typeof rawDelivery?.gosendPeakFee === 'number'
          ? rawDelivery.gosendPeakFee
          : DEFAULT_DELIVERY_OPERATIONS.gosendPeakFee,
      isPickupEnabled:
        typeof rawDelivery?.isPickupEnabled === 'boolean'
          ? rawDelivery.isPickupEnabled
          : DEFAULT_DELIVERY_OPERATIONS.isPickupEnabled,
      pickupPrepMinutes:
        typeof rawDelivery?.pickupPrepMinutes === 'number'
          ? rawDelivery.pickupPrepMinutes
          : DEFAULT_DELIVERY_OPERATIONS.pickupPrepMinutes,
    };
  }

  async updateCourierOnlineStatus(dto: UpdateCourierStatusDto) {
    const now = new Date();
    const deliveryOperations = await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, 'delivery_operations'))
        .for('update');

      const currentDelivery = this.normalizeDeliveryOperations(
        existing?.value as Partial<DeliveryOperationsSettingsDto> | undefined,
      );
      const nextDelivery: DeliveryOperationsSettingsDto = {
        ...currentDelivery,
        isCafeCourierOnline: dto.isCafeCourierOnline,
        cafeCourierOfflineReason: dto.isCafeCourierOnline
          ? ''
          : dto.offlineReason !== undefined
            ? dto.offlineReason.trim()
            : currentDelivery.cafeCourierOfflineReason,
      };

      await tx
        .insert(appSettings)
        .values({
          key: 'delivery_operations',
          value: nextDelivery,
          valueType: 'json',
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value: nextDelivery,
            valueType: 'json',
            updatedAt: now,
          },
        });

      return nextDelivery;
    });

    return {
      isCafeCourierOnline: deliveryOperations.isCafeCourierOnline,
      cafeCourierOfflineReason: deliveryOperations.cafeCourierOfflineReason,
      deliveryOperations,
    };
  }
}

@Controller('operations')
@Throttle({ default: { ttl: 60000, limit: 60 } })
export class PublicOperationsController {
  constructor(private readonly service: OperationsService) {}

  @Get('status')
  getStatus() {
    return this.service.getStoreStatus();
  }

  @Get('delivery-slots')
  getDeliverySlots() {
    return this.service.getDeliverySlots();
  }

  @Get('settings')
  getSettings() {
    return this.service.getPublicOperationsSettings();
  }
}

@Controller('admin/operations')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('owner')
export class AdminOperationsController {
  private readonly logger = new Logger(AdminOperationsController.name);

  constructor(private readonly service: OperationsService) {}

  private logMutation(
    action: string,
    req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    const actor = req?.adminUser ?? req?.user;
    this.logger.log(
      `[AUDIT] ${action} by adminUserId=${actor?.id ?? 'unknown'} role=${actor?.role ?? 'unknown'}`,
    );
  }

  @Get('settings')
  getSettings() {
    return this.service.getOperationsSettings();
  }

  @Put('settings')
  updateSettings(
    @Body(new ZodValidationPipe(updateOperationsSettingsSchema)) dto: UpdateOperationsSettingsDto,
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation('PUT /admin/operations/settings', req);
    return this.service.updateOperationsSettings(dto);
  }

  @Patch('courier-status')
  @Roles('owner', 'courier')
  updateCourierStatus(
    @Body(new ZodValidationPipe(updateCourierStatusSchema)) dto: UpdateCourierStatusDto,
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation('PATCH /admin/operations/courier-status', req);
    return this.service.updateCourierOnlineStatus(dto);
  }

  @Post('toggle-emergency')
  toggleEmergency(
    @Body(new ZodValidationPipe(toggleEmergencySchema)) dto: ToggleEmergencyDto,
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation('POST /admin/operations/toggle-emergency', req);
    return this.service.toggleEmergencyClose(dto);
  }

  @Get('hours')
  listHours() {
    return this.service.listBusinessHours();
  }

  @Post('hours')
  setHours(
    @Body(new ZodValidationPipe(businessHoursSchema)) dto: BusinessHoursDto,
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation('POST /admin/operations/hours', req);
    return this.service.upsertBusinessHours(dto);
  }

  @Get('exceptions')
  listExceptions() {
    return this.service.listBusinessExceptions();
  }

  @Post('exceptions')
  createException(
    @Body(new ZodValidationPipe(businessExceptionSchema)) dto: BusinessExceptionDto,
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation('POST /admin/operations/exceptions', req);
    return this.service.createBusinessException(dto);
  }

  @Delete('exceptions/:id')
  deleteException(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation(`DELETE /admin/operations/exceptions/${params.id}`, req);
    return this.service.deleteBusinessException(params.id);
  }

  @Get('pickup-rules')
  getPickupRules() {
    return this.service.getActivePickupSlotRules();
  }

  @Patch('pickup-rules/:id')
  updatePickupRules(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updatePickupSlotRulesSchema)) dto: Partial<PickupSlotRulesDto>,
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation(`PATCH /admin/operations/pickup-rules/${params.id}`, req);
    return this.service.updatePickupSlotRules(params.id, dto);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [PublicOperationsController, AdminOperationsController],
  providers: [OperationsService],
  exports: [OperationsService],
})
export class OperationsModule {}
