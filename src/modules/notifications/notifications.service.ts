import { createHash } from 'crypto';
import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, gte, inArray, isNull, or, sql } from 'drizzle-orm';
import * as webpush from 'web-push';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import { notifications, orders, pushSubscriptions } from '../../database/schema';
import { safeTimingEqual } from '../auth/auth.module';
import {
  BroadcastNotificationDto,
  GuestOrderNotificationsDto,
  NotificationCategory,
  PushSubscribeDto,
} from './notifications.dto';

export interface PushDispatchSummary {
  enabled: boolean;
  attempted: number;
  sent: number;
  deactivated: number;
}

const PUSH_BATCH_SIZE = 50;
const PUSH_TIMEOUT_MS = 5000;

export function sanitizeNotificationLimit(raw: unknown, fallback = 50): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const truncated = Math.trunc(n);
  if (truncated < 1) return fallback;
  return Math.min(truncated, 100);
}

function toPublicNotification(row: typeof notifications.$inferSelect) {
  return {
    id: row.id,
    audience: row.audience,
    category: row.category,
    title: row.title,
    body: row.body,
    imageUrl: row.imageUrl,
    targetPath: row.targetPath,
    isPinned: row.isPinned,
    orderId: row.orderId,
    promotionId: row.promotionId,
    bannerId: row.bannerId,
    isRead: row.isRead,
    readAt: row.readAt,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
  };
}

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  image?: string | null;
  tag?: string;
  category?: NotificationCategory;
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private vapidConfigured = false;
  private vapidPublicKey: string | null = null;

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    const publicKey = this.config.get<string>('VAPID_PUBLIC_KEY')?.trim() ?? '';
    const privateKey = this.config.get<string>('VAPID_PRIVATE_KEY')?.trim() ?? '';
    const subject =
      this.config.get<string>('VAPID_SUBJECT')?.trim() || 'mailto:admin@sangray.id';

    if (publicKey && privateKey) {
      try {
        webpush.setVapidDetails(subject, publicKey, privateKey);
        this.vapidConfigured = true;
        this.vapidPublicKey = publicKey;
        this.logger.log('Web Push VAPID mandiri aktif.');
      } catch (err) {
        this.vapidConfigured = false;
        this.vapidPublicKey = null;
        this.logger.warn(
          `Konfigurasi VAPID tidak valid, Web Push dinonaktifkan sementara: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    } else {
      this.logger.log(
        'VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY belum disetel; notifikasi In-App tetap aktif, pengiriman Web Push dilewati.',
      );
    }
  }

  getVapidPublicKey(): { enabled: boolean; publicKey: string | null } {
    return {
      enabled: this.vapidConfigured,
      publicKey: this.vapidPublicKey,
    };
  }

  async listPublicNotifications(params?: {
    since?: string;
    category?: string;
    limit?: number;
  }) {
    const now = new Date();
    const limit = sanitizeNotificationLimit(params?.limit, 50);
    const conditions = [
      eq(notifications.audience, 'guest_broadcast'),
      or(isNull(notifications.expiresAt), gte(notifications.expiresAt, now)),
    ];

    if (params?.category === 'promo' || params?.category === 'info') {
      conditions.push(eq(notifications.category, params.category));
    }

    if (params?.since) {
      const parsedSince = new Date(params.since);
      if (!Number.isNaN(parsedSince.getTime())) {
        // ADR-014: tampilkan broadcast sejak firstSeenAt, KECUALI yang di-Pin oleh Admin
        conditions.push(
          or(
            eq(notifications.isPinned, true),
            gte(notifications.createdAt, parsedSince),
          ),
        );
      }
    }

    const rows = await this.db
      .select({
        id: notifications.id,
        audience: notifications.audience,
        category: notifications.category,
        title: notifications.title,
        body: notifications.body,
        imageUrl: notifications.imageUrl,
        targetPath: notifications.targetPath,
        isPinned: notifications.isPinned,
        orderId: notifications.orderId,
        promotionId: notifications.promotionId,
        bannerId: notifications.bannerId,
        isRead: notifications.isRead,
        readAt: notifications.readAt,
        expiresAt: notifications.expiresAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(and(...conditions))
      .orderBy(desc(notifications.isPinned), desc(notifications.createdAt))
      .limit(limit);

    return rows.map((r) => toPublicNotification(r as typeof notifications.$inferSelect));
  }

  async listGuestOrderNotifications(dto: GuestOrderNotificationsDto) {
    if (dto.orders.length === 0) {
      return [];
    }

    const orderNumbers = Array.from(new Set(dto.orders.map((o) => o.orderNumber)));
    const foundOrders = await this.db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        accessTokenHash: orders.accessTokenHash,
      })
      .from(orders)
      .where(inArray(orders.orderNumber, orderNumbers));

    const orderByNumber = new Map(foundOrders.map((o) => [o.orderNumber, o]));
    const verifiedOrderIds: string[] = [];

    for (const reqOrder of dto.orders) {
      const dbOrder = orderByNumber.get(reqOrder.orderNumber);
      if (!dbOrder) continue;
      const incomingHash = createHash('sha256')
        .update(reqOrder.accessToken)
        .digest('hex');
      if (
        safeTimingEqual(
          Buffer.from(incomingHash, 'utf8'),
          Buffer.from(dbOrder.accessTokenHash, 'utf8'),
        )
      ) {
        verifiedOrderIds.push(dbOrder.id);
      }
    }

    if (verifiedOrderIds.length === 0) {
      return [];
    }

    const rows = await this.db
      .select({
        id: notifications.id,
        audience: notifications.audience,
        category: notifications.category,
        title: notifications.title,
        body: notifications.body,
        imageUrl: notifications.imageUrl,
        targetPath: notifications.targetPath,
        isPinned: notifications.isPinned,
        orderId: notifications.orderId,
        promotionId: notifications.promotionId,
        bannerId: notifications.bannerId,
        isRead: notifications.isRead,
        readAt: notifications.readAt,
        expiresAt: notifications.expiresAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(
        and(
          eq(notifications.audience, 'guest_order'),
          inArray(notifications.orderId, verifiedOrderIds),
        ),
      )
      .orderBy(desc(notifications.createdAt))
      .limit(50);

    return rows.map((r) => toPublicNotification(r as typeof notifications.$inferSelect));
  }

  async subscribePush(params: {
    subscriberType: 'guest' | 'admin' | 'courier';
    adminUserId?: string | null;
    dto: PushSubscribeDto;
  }) {
    const now = new Date();
    const adminId =
      params.subscriberType === 'guest' ? null : (params.adminUserId ?? null);

    const [row] = await this.db
      .insert(pushSubscriptions)
      .values({
        subscriberType: params.subscriberType,
        adminUserId: adminId,
        guestDeviceId:
          params.subscriberType === 'guest'
            ? (params.dto.guestDeviceId ?? null)
            : null,
        endpoint: params.dto.endpoint,
        p256dh: params.dto.keys.p256dh,
        auth: params.dto.keys.auth,
        userAgent: params.dto.userAgent ?? null,
        isActive: true,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: {
          subscriberType: params.subscriberType,
          adminUserId: adminId,
          guestDeviceId:
            params.subscriberType === 'guest'
              ? (params.dto.guestDeviceId ?? null)
              : null,
          p256dh: params.dto.keys.p256dh,
          auth: params.dto.keys.auth,
          userAgent: params.dto.userAgent ?? null,
          isActive: true,
          updatedAt: now,
        },
        ...(params.subscriberType === 'guest'
          ? { setWhere: eq(pushSubscriptions.subscriberType, 'guest') }
          : {}),
      })
      .returning();

    if (!row) {
      return {
        subscribed: false,
        id: null,
        subscriberType: params.subscriberType,
      };
    }

    return {
      subscribed: true,
      id: row.id,
      subscriberType: row.subscriberType,
    };
  }

  async unsubscribePush(params: {
    endpoint: string;
    subscriberType: 'guest' | 'admin' | 'courier';
    adminUserId?: string | null;
  }) {
    const conditions = [
      eq(pushSubscriptions.endpoint, params.endpoint),
      eq(pushSubscriptions.subscriberType, params.subscriberType),
    ];
    if (params.subscriberType !== 'guest' && params.adminUserId) {
      conditions.push(eq(pushSubscriptions.adminUserId, params.adminUserId));
    }

    const updated = await this.db
      .update(pushSubscriptions)
      .set({ isActive: false, updatedAt: new Date() })
      .where(and(...conditions))
      .returning({ id: pushSubscriptions.id });

    return {
      unsubscribed: true,
      affected: updated.length,
    };
  }

  private resolveStaffAudience(role: string): 'admin' | 'courier' {
    return role === 'courier' ? 'courier' : 'admin';
  }

  async listStaffNotifications(role: string, limit = 50) {
    const audience = this.resolveStaffAudience(role);
    const safeLimit = sanitizeNotificationLimit(limit, 50);

    const items = await this.db
      .select()
      .from(notifications)
      .where(eq(notifications.audience, audience))
      .orderBy(desc(notifications.createdAt))
      .limit(safeLimit);

    const [unreadRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(
        and(
          eq(notifications.audience, audience),
          eq(notifications.isRead, false),
        ),
      );

    return {
      audience,
      unreadCount: unreadRow?.count ?? 0,
      items,
    };
  }

  async markStaffNotificationRead(id: string, role: string) {
    const audience = this.resolveStaffAudience(role);
    const now = new Date();
    const [updated] = await this.db
      .update(notifications)
      .set({ isRead: true, readAt: now, updatedAt: now })
      .where(
        and(eq(notifications.id, id), eq(notifications.audience, audience)),
      )
      .returning();

    if (!updated) {
      throw new NotFoundException('Notifikasi tidak ditemukan');
    }
    return updated;
  }

  async markAllStaffNotificationsRead(role: string) {
    const audience = this.resolveStaffAudience(role);
    const now = new Date();
    const updated = await this.db
      .update(notifications)
      .set({ isRead: true, readAt: now, updatedAt: now })
      .where(
        and(
          eq(notifications.audience, audience),
          eq(notifications.isRead, false),
        ),
      )
      .returning({ id: notifications.id });

    return {
      audience,
      markedCount: updated.length,
    };
  }

  async createAdminBroadcast(
    dto: BroadcastNotificationDto,
    adminUserId?: string,
    extra?: { promotionId?: string | null; bannerId?: string | null },
  ) {
    const [created] = await this.db
      .insert(notifications)
      .values({
        audience: 'guest_broadcast',
        category: dto.category,
        title: dto.title,
        body: dto.body,
        imageUrl: dto.imageUrl ?? null,
        targetPath: dto.targetPath ?? null,
        isPinned: dto.isPinned ?? false,
        promotionId: extra?.promotionId ?? null,
        bannerId: extra?.bannerId ?? null,
        createdByAdminId: adminUserId ?? null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      })
      .returning();

    const shouldDispatchPush = dto.sendPush !== false && this.vapidConfigured;
    if (shouldDispatchPush) {
      void this.dispatchWebPushToSubscribers('guest', {
        title: created.title,
        body: created.body,
        url: created.targetPath ?? '/notifikasi',
        image: created.imageUrl,
        tag: `broadcast-${created.id}`,
        category: created.category as NotificationCategory,
      })
        .then((stats) => {
          this.logger.log(
            `Background Web Push broadcast selesai id=${created.id} attempted=${stats.attempted} sent=${stats.sent} deactivated=${stats.deactivated}`,
          );
        })
        .catch((err) => {
          this.logger.warn(
            `Background Web Push broadcast gagal untuk ${created.id}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        });
    }

    const push = {
      enabled: this.vapidConfigured,
      queued: shouldDispatchPush,
      attempted: 0,
      sent: 0,
      deactivated: 0,
    };

    return {
      notification: created,
      push,
    };
  }

  async updateAdminBroadcast(
    id: string,
    dto: { isPinned?: boolean; expiresAt?: string | null },
  ) {
    const patch: Record<string, unknown> = {};
    if (dto.isPinned !== undefined) {
      patch.isPinned = dto.isPinned;
    }
    if (dto.expiresAt !== undefined) {
      patch.expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    }
    const [updated] = await this.db
      .update(notifications)
      .set(patch)
      .where(and(eq(notifications.id, id), eq(notifications.audience, 'guest_broadcast')))
      .returning();

    if (!updated) {
      throw new NotFoundException('Broadcast tidak ditemukan');
    }
    return updated;
  }

  async deleteAdminBroadcast(id: string) {
    const [deleted] = await this.db
      .delete(notifications)
      .where(and(eq(notifications.id, id), eq(notifications.audience, 'guest_broadcast')))
      .returning({ id: notifications.id });

    if (!deleted) {
      throw new NotFoundException('Broadcast tidak ditemukan');
    }
    return { deleted: true, id: deleted.id };
  }

  async listAdminBroadcasts(limit = 30) {
    const safeLimit = sanitizeNotificationLimit(limit, 30);
    return this.db
      .select()
      .from(notifications)
      .where(eq(notifications.audience, 'guest_broadcast'))
      .orderBy(desc(notifications.isPinned), desc(notifications.createdAt))
      .limit(safeLimit);
  }

  async createTransactionNotification(params: {
    audience: 'admin' | 'courier' | 'guest_order';
    title: string;
    body: string;
    orderId: string;
    targetPath?: string | null;
    sendPush?: boolean;
  }) {
    const [created] = await this.db
      .insert(notifications)
      .values({
        audience: params.audience,
        category: 'info',
        title: params.title.slice(0, 140),
        body: params.body,
        targetPath: params.targetPath ?? null,
        orderId: params.orderId,
      })
      .returning();

    if (
      params.sendPush !== false &&
      (params.audience === 'admin' || params.audience === 'courier')
    ) {
      void this.dispatchWebPushToSubscribers(params.audience, {
        title: created.title,
        body: created.body,
        url: created.targetPath ?? (params.audience === 'courier' ? '/kurir' : '/admin/orders'),
        tag: `order-${params.orderId}-${params.audience}`,
        category: 'info',
      }).catch((err) => {
        this.logger.warn(
          `Background Web Push transaksi gagal untuk order ${params.orderId}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      });
    }

    return created;
  }

  async dispatchWebPushToSubscribers(
    subscriberType: 'guest' | 'admin' | 'courier',
    payload: WebPushPayload,
  ): Promise<PushDispatchSummary> {
    if (!this.vapidConfigured) {
      return { enabled: false, attempted: 0, sent: 0, deactivated: 0 };
    }

    const subs = await this.db
      .select()
      .from(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.subscriberType, subscriberType),
          eq(pushSubscriptions.isActive, true),
        ),
      );

    if (subs.length === 0) {
      return { enabled: true, attempted: 0, sent: 0, deactivated: 0 };
    }

    const serialized = JSON.stringify(payload);
    const now = new Date();
    const expiredIds: string[] = [];
    const sentIds: string[] = [];

    for (let i = 0; i < subs.length; i += PUSH_BATCH_SIZE) {
      const batch = subs.slice(i, i + PUSH_BATCH_SIZE);
      await Promise.all(
        batch.map(async (sub) => {
          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              serialized,
              { TTL: 3600, timeout: PUSH_TIMEOUT_MS },
            );
            sentIds.push(sub.id);
          } catch (err: unknown) {
            const statusCode = (err as { statusCode?: number })?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
              expiredIds.push(sub.id);
            } else {
              this.logger.warn(
                `Gagal mengirim Web Push ke subscriber ${sub.id}: ${
                  err instanceof Error ? err.message : String(err)
                }`,
              );
            }
          }
        }),
      );
    }

    if (sentIds.length > 0) {
      await this.db
        .update(pushSubscriptions)
        .set({ lastPushedAt: now, updatedAt: now })
        .where(inArray(pushSubscriptions.id, sentIds));
    }

    if (expiredIds.length > 0) {
      await this.db
        .update(pushSubscriptions)
        .set({ isActive: false, updatedAt: now })
        .where(inArray(pushSubscriptions.id, expiredIds));
    }

    return {
      enabled: true,
      attempted: subs.length,
      sent: sentIds.length,
      deactivated: expiredIds.length,
    };
  }
}
