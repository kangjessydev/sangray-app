import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, desc, eq, inArray, isNotNull, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import {
  couriers,
  deliveries,
  deliveryStatusHistories,
  idempotencyKeys,
  orderDiscounts,
  orderItemAddons,
  orderItems,
  orderReviews,
  orders,
  orderStatusHistories,
  paymentMethods,
  payments,
  productAddonGroups,
  productAddonOptions,
  products,
  productVariants,
  poBatches,
  promotions,
} from '../../database/schema';
import { safeTimingEqual } from '../auth/auth.module';
import { PricingService } from '../pricing/pricing.service';
import { getLocalJakartaTime, OperationsService } from '../operations/operations.module';
import { NotificationsService } from '../notifications/notifications.service';
import {
  evaluatePromotionsStacking,
  normalizePromoCode,
} from '../promotions/promotions.helper';
import { ColdStartRatingSummary, computeColdStartRating } from './order-rating.helper';
import { OrderEventsService } from './orders.events';
import {
  CheckoutDto,
  CreateOrderReviewDto,
  ListAdminReviewsQueryDto,
  OrderStatus,
  SubmitPaymentProofDto,
  UpdateOrderStatusDto,
  validateOrderStatusTransition,
} from './orders.dto';

export type DrizzleTransaction = Parameters<Parameters<DrizzleDb['transaction']>[0]>[0];

const PAYMENT_EXPIRY_MINUTES = 30;
const PAYMENT_EXPIRY_SWEEP_INTERVAL_MS = 60_000;
const ORDER_NUMBER_MAX_RETRIES = 5;
const GUEST_TOKEN_TERMINAL_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const REPLAY_TOKEN_CACHE_TTL_MS = 15 * 60 * 1000;
const REPLAY_TOKEN_CACHE_MAX_ENTRIES = 1000;

function generateOrderNumber(now = new Date()): string {
  const { dateStr } = getLocalJakartaTime(now);
  const compactDate = dateStr.replace(/-/g, '');
  const randSuffix = randomBytes(3).toString('hex').toUpperCase();
  return `SG-${compactDate}-${randSuffix}`;
}

function buildCustomerPhoneVariants(phone: string): string[] {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  const variants = new Set<string>([trimmed]);
  if (digits.startsWith('62') && digits.length > 2) {
    const rest = digits.slice(2);
    variants.add(`0${rest}`);
    variants.add(`62${rest}`);
    variants.add(`+62${rest}`);
  } else if (digits.startsWith('0') && digits.length > 1) {
    const rest = digits.slice(1);
    variants.add(`0${rest}`);
    variants.add(`62${rest}`);
    variants.add(`+62${rest}`);
  }
  return Array.from(variants);
}

function extractPgError(err: unknown): { code?: string; constraint?: string } | null {
  if (!err || typeof err !== 'object') return null;
  const direct = err as { code?: unknown; constraint?: unknown; cause?: unknown };
  if (typeof direct.code === 'string') {
    return {
      code: direct.code,
      constraint: typeof direct.constraint === 'string' ? direct.constraint : undefined,
    };
  }
  if (direct.cause && typeof direct.cause === 'object') {
    const cause = direct.cause as { code?: unknown; constraint?: unknown };
    if (typeof cause.code === 'string') {
      return {
        code: cause.code,
        constraint: typeof cause.constraint === 'string' ? cause.constraint : undefined,
      };
    }
  }
  return null;
}

@Injectable()
export class OrdersRepository implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrdersRepository.name);
  private expirySweeperTimer: ReturnType<typeof setInterval> | null = null;
  private isSweeping = false;
  private readonly recentCheckoutTokens = new Map<string, { token: string; expiresAt: number }>();

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    private readonly pricingService: PricingService,
    private readonly operationsService: OperationsService,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional() private readonly orderEvents?: OrderEventsService,
  ) {}

  private async safeNotifyOrder(params: {
    audience: 'admin' | 'courier' | 'guest_order';
    title: string;
    body: string;
    orderId: string;
    targetPath?: string | null;
  }): Promise<void> {
    if (!this.notificationsService) return;
    try {
      await this.notificationsService.createTransactionNotification(params);
    } catch (err) {
      this.logger.warn(
        `Gagal mengirim notifikasi transaksi (${params.audience}, order=${params.orderId}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  async onModuleInit(): Promise<void> {
    if (process.env.DISABLE_AUTO_SEED !== 'true') {
      const inserted = await this.db
        .insert(paymentMethods)
        .values([
          {
            code: 'gopay_qris',
            name: 'GoPay / QRIS Merchant',
            type: 'online',
            provider: 'gopay_merchant',
            archetype: 'qr_image',
            description: 'Scan kode QRIS lalu unggah bukti pembayaran.',
            config: {
              qrImageUrl: '',
              merchantName: 'Sangray Kopi & Culture',
              instruction: 'Scan kode QRIS lalu unggah bukti pembayaran.',
            },
            allowedOrderTypes: ['delivery', 'pickup'],
            allowedShippingCodes: null,
            minOrderAmount: null,
            maxOrderAmount: null,
            requiresProof: true,
            sortOrder: 10,
            isActive: true,
          },
          {
            code: 'bank_transfer',
            name: 'Transfer Bank (Rekening Pribadi)',
            type: 'online',
            provider: 'manual_bank',
            archetype: 'account_transfer',
            description: 'Transfer sesuai total tagihan lalu unggah bukti transfer.',
            config: {
              providerName: '',
              accountNumber: '',
              accountHolder: '',
              instruction: 'Transfer sesuai total tagihan lalu unggah bukti transfer.',
            },
            allowedOrderTypes: ['delivery', 'pickup'],
            allowedShippingCodes: null,
            minOrderAmount: null,
            maxOrderAmount: null,
            requiresProof: true,
            sortOrder: 20,
            isActive: true,
          },
          {
            code: 'cash',
            name: 'Tunai / COD (Maks. Rp 50.000)',
            type: 'cash',
            provider: 'cash',
            archetype: 'pay_on_fulfillment',
            description: 'Bayar tunai langsung ke kurir kafe saat pesanan tiba.',
            config: {
              instruction: 'Bayar tunai langsung ke kurir kafe saat pesanan tiba.',
              requireCashConfirmationOnComplete: true,
            },
            allowedOrderTypes: ['delivery'],
            allowedShippingCodes: ['cafe_courier'],
            minOrderAmount: null,
            maxOrderAmount: 50000n,
            requiresProof: false,
            sortOrder: 30,
            isActive: true,
          },
          {
            code: 'cash_pickup',
            name: 'Bayar di Kasir (Pickup)',
            type: 'cash',
            provider: 'cash_pickup',
            archetype: 'pay_on_fulfillment',
            description:
              'Bayar langsung di kasir saat mengambil pesanan di outlet (tanpa batas maksimal COD).',
            config: {
              instruction: 'Lakukan pembayaran langsung di kasir saat pengambilan pesanan.',
              requireCashConfirmationOnComplete: true,
            },
            allowedOrderTypes: ['pickup'],
            allowedShippingCodes: ['pickup'],
            minOrderAmount: null,
            maxOrderAmount: null,
            requiresProof: false,
            sortOrder: 40,
            isActive: true,
          },
        ])
        .onConflictDoNothing({ target: paymentMethods.code })
        .returning({ code: paymentMethods.code });

      if (inserted.length > 0) {
        this.logger.log(
          `Default payment methods diinisialisasi: ${inserted.map((r) => r.code).join(', ')}`,
        );
      }
    }

    // Periodic sweeper ringan untuk membatalkan pesanan awaiting_payment yang melewati payment_expires_at (F-H12)
    if (this.expirySweeperTimer) {
      clearInterval(this.expirySweeperTimer);
    }
    this.expirySweeperTimer = setInterval(() => {
      void this.sweepExpiredOrders();
    }, PAYMENT_EXPIRY_SWEEP_INTERVAL_MS);
    this.expirySweeperTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.expirySweeperTimer) {
      clearInterval(this.expirySweeperTimer);
      this.expirySweeperTimer = null;
    }
    this.recentCheckoutTokens.clear();
  }

  private cacheCheckoutToken(idempotencyKey: string, token: string): void {
    const nowMs = Date.now();
    if (this.recentCheckoutTokens.size >= REPLAY_TOKEN_CACHE_MAX_ENTRIES) {
      for (const [k, entry] of this.recentCheckoutTokens.entries()) {
        if (entry.expiresAt <= nowMs) {
          this.recentCheckoutTokens.delete(k);
        }
      }
      if (this.recentCheckoutTokens.size >= REPLAY_TOKEN_CACHE_MAX_ENTRIES) {
        const oldestKey = this.recentCheckoutTokens.keys().next().value;
        if (oldestKey) this.recentCheckoutTokens.delete(oldestKey);
      }
    }
    this.recentCheckoutTokens.set(idempotencyKey, {
      token,
      expiresAt: nowMs + REPLAY_TOKEN_CACHE_TTL_MS,
    });
  }

  private getCachedCheckoutToken(idempotencyKey: string): string | null {
    const entry = this.recentCheckoutTokens.get(idempotencyKey);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.recentCheckoutTokens.delete(idempotencyKey);
      return null;
    }
    return entry.token;
  }

  private isOrderPaymentExpired(
    order: Pick<
      typeof orders.$inferSelect,
      'status' | 'paymentStatus' | 'paymentExpiresAt' | 'paymentSubmittedAt' | 'paymentProofUrl'
    >,
    now = new Date(),
  ): boolean {
    return (
      order.status === 'awaiting_payment' &&
      order.paymentStatus !== 'paid' &&
      order.paymentSubmittedAt === null &&
      !order.paymentProofUrl &&
      order.paymentExpiresAt !== null &&
      order.paymentExpiresAt.getTime() < now.getTime()
    );
  }

  private async restoreOrderPromoQuotasInTx(
    tx: DrizzleTransaction,
    orderId: string,
    now: Date,
  ): Promise<void> {
    const discountRows = await tx
      .select({ promotionId: orderDiscounts.promotionId })
      .from(orderDiscounts)
      .where(and(eq(orderDiscounts.orderId, orderId), isNotNull(orderDiscounts.promotionId)));

    const promoIds = Array.from(
      new Set(
        discountRows
          .map((r) => r.promotionId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0),
      ),
    ).sort((a, b) => a.localeCompare(b));

    for (const promoId of promoIds) {
      await tx
        .update(promotions)
        .set({
          usageCount: sql`GREATEST(0, ${promotions.usageCount} - 1)`,
          updatedAt: now,
        })
        .where(eq(promotions.id, promoId));
    }
  }

  async expireOrderInTx(
    tx: DrizzleTransaction,
    order: typeof orders.$inferSelect,
    now = new Date(),
  ): Promise<typeof orders.$inferSelect> {
    const [updated] = await tx
      .update(orders)
      .set({
        status: 'cancelled',
        cancelledAt: order.cancelledAt ?? now,
        cancellationReason: 'payment_expired',
        updatedAt: now,
      })
      .where(and(eq(orders.id, order.id), ne(orders.status, 'cancelled')))
      .returning();

    if (updated) {
      await this.restoreOrderPromoQuotasInTx(tx, order.id, now);
    }

    await tx.insert(orderStatusHistories).values({
      orderId: order.id,
      adminUserId: null,
      actorType: 'system',
      oldStatus: order.status,
      newStatus: 'cancelled',
      note: 'payment_expired: Batas waktu pembayaran telah berakhir',
    });

    await tx
      .update(payments)
      .set({
        status: 'expired',
        updatedAt: now,
      })
      .where(and(eq(payments.orderId, order.id), eq(payments.status, 'pending')));

    const [delivery] = await tx
      .select()
      .from(deliveries)
      .where(eq(deliveries.orderId, order.id));

    if (delivery && delivery.status !== 'cancelled') {
      await tx
        .update(deliveries)
        .set({
          status: 'cancelled',
          updatedAt: now,
        })
        .where(eq(deliveries.id, delivery.id));

      await tx.insert(deliveryStatusHistories).values({
        deliveryId: delivery.id,
        actorType: 'system',
        oldStatus: delivery.status,
        newStatus: 'cancelled',
        note: 'payment_expired: Pengantaran dibatalkan otomatis karena pembayaran kedaluwarsa',
      });
    }

    return updated ?? order;
  }

  async expireOrderIfOverdueById(orderId: string): Promise<typeof orders.$inferSelect | null> {
    const result = await this.db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, orderId))
        .for('update');

      if (!locked) return null;
      const now = new Date();
      if (!this.isOrderPaymentExpired(locked, now)) {
        return { expired: false as const, order: locked };
      }
      const updated = await this.expireOrderInTx(tx, locked, now);
      return { expired: true as const, order: updated };
    });

    if (!result) return null;
    if (result.expired) {
      this.orderEvents?.emitOrderUpdated(result.order.orderNumber, {
        status: result.order.status,
        paymentStatus: result.order.paymentStatus,
      });
    }
    return result.order;
  }

  async sweepExpiredOrders(): Promise<number> {
    if (this.isSweeping) return 0;
    this.isSweeping = true;
    try {
      const now = new Date();
      const nowMs = now.getTime();
      for (const [k, entry] of this.recentCheckoutTokens.entries()) {
        if (entry.expiresAt <= nowMs) {
          this.recentCheckoutTokens.delete(k);
        }
      }

      await this.db.delete(idempotencyKeys).where(lt(idempotencyKeys.expiresAt, now));

      const candidates = await this.db
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            eq(orders.status, 'awaiting_payment'),
            ne(orders.paymentStatus, 'paid'),
            isNull(orders.paymentSubmittedAt),
            isNull(orders.paymentProofUrl),
            isNotNull(orders.paymentExpiresAt),
            lt(orders.paymentExpiresAt, now),
          ),
        )
        .limit(50);

      let expiredCount = 0;
      for (const candidate of candidates) {
        try {
          const res = await this.expireOrderIfOverdueById(candidate.id);
          if (res?.status === 'cancelled' && res.cancellationReason === 'payment_expired') {
            expiredCount += 1;
          }
        } catch (itemErr) {
          this.logger.warn(
            `Gagal memproses sweeper untuk order '${candidate.id}': ${
              itemErr instanceof Error ? itemErr.message : String(itemErr)
            }`,
          );
        }
      }

      if (expiredCount > 0) {
        this.logger.log(`Sweeper payment_expired membatalkan ${expiredCount} pesanan kedaluwarsa.`);
      }
      return expiredCount;
    } catch (err) {
      this.logger.error(
        `Gagal menjalankan sweeper payment_expired: ${err instanceof Error ? err.message : String(err)}`,
      );
      return 0;
    } finally {
      this.isSweeping = false;
    }
  }

  private async resolveCourierIdForActor(
    actorUserId?: string,
    dbOrTx: Pick<DrizzleDb, 'select'> = this.db,
  ): Promise<string | null> {
    if (!actorUserId) return null;
    const [courier] = await dbOrTx
      .select({ id: couriers.id })
      .from(couriers)
      .where(and(eq(couriers.adminUserId, actorUserId), eq(couriers.isActive, true)))
      .limit(1);
    return courier?.id ?? null;
  }

  private isInternalCourierDelivery(
    orderType: string,
    delivery?: { deliveryType?: string | null; pricingRuleSnapshot?: unknown } | null,
  ): boolean {
    if (orderType !== 'delivery' || !delivery) return false;
    const fulfillmentKind =
      (delivery.pricingRuleSnapshot as { fulfillmentKind?: string } | null)?.fulfillmentKind ?? null;
    return fulfillmentKind ? fulfillmentKind === 'internal_courier' : delivery.deliveryType === 'cafe_courier';
  }

  private canCourierAccessOrder(
    order: { status: string; orderType: string },
    delivery: { courierId?: string | null; deliveryType?: string | null; pricingRuleSnapshot?: unknown } | null | undefined,
    actorCourierId: string | null,
  ): boolean {
    if (!this.isInternalCourierDelivery(order.orderType, delivery)) {
      return false;
    }
    if (order.status === 'ready') {
      return !delivery?.courierId || (Boolean(actorCourierId) && delivery.courierId === actorCourierId);
    }
    if (order.status === 'delivering' || order.status === 'completed' || order.status === 'cancelled') {
      return Boolean(actorCourierId) && delivery?.courierId === actorCourierId;
    }
    return false;
  }

  async findOrderById(id: string, actor?: { id?: string; role?: string }) {
    const [order] = await this.db.select().from(orders).where(eq(orders.id, id));
    if (!order) return null;
    const effective = this.isOrderPaymentExpired(order)
      ? ((await this.expireOrderIfOverdueById(order.id)) ?? order)
      : order;
    const enriched = await this.enrichOrderDetails(effective);
    if (actor?.role === 'courier') {
      const actorCourierId = await this.resolveCourierIdForActor(actor.id);
      if (!this.canCourierAccessOrder(enriched, enriched.delivery, actorCourierId)) {
        throw new ForbiddenException('Kurir tidak memiliki akses ke pesanan ini');
      }
      return {
        ...enriched,
        paymentProofUrl: null,
        customerEmail: null,
        delivery: enriched.delivery
          ? {
              ...enriched.delivery,
              gosendDriverNote: null,
            }
          : null,
      };
    }
    return enriched;
  }

  async findOrderByNumber(orderNumber: string) {
    const [order] = await this.db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
    if (!order) return null;
    const effective = this.isOrderPaymentExpired(order)
      ? ((await this.expireOrderIfOverdueById(order.id)) ?? order)
      : order;
    return this.enrichOrderDetails(effective);
  }

  private toGuestOrderDto<
    T extends {
      paymentProofUrl: string | null;
      hasPaymentProof: boolean;
      delivery: (Record<string, unknown> & { pricingRuleSnapshot?: unknown }) | null;
      statusHistories: Array<Record<string, unknown>>;
    },
  >(enriched: T) {
    const isBase64Proof =
      typeof enriched.paymentProofUrl === 'string' &&
      /^data:image\//i.test(enriched.paymentProofUrl.trim());
    const safeDelivery = enriched.delivery
      ? (() => {
          const {
            courierId: _hiddenCourierId,
            gosendDriverNote: _hiddenDriverNote,
            pricingRuleSnapshot,
            ...restDelivery
          } = enriched.delivery as Record<string, unknown>;
          const fulfillmentKind =
            (pricingRuleSnapshot as { fulfillmentKind?: string } | null)?.fulfillmentKind ?? null;
          return {
            ...restDelivery,
            pricingRuleSnapshot: fulfillmentKind ? { fulfillmentKind } : {},
          };
        })()
      : null;

    const safeHistories = enriched.statusHistories.map((h) => {
      const { adminUserId: _hiddenAdminUserId, ...restHistory } = h;
      return restHistory;
    });

    return {
      ...enriched,
      paymentProofUrl: isBase64Proof ? null : enriched.paymentProofUrl,
      delivery: safeDelivery,
      statusHistories: safeHistories,
    };
  }

  async findOrderByNumberWithToken(orderNumber: string, rawToken?: string) {
    const [order] = await this.db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
    if (!order) {
      throw new NotFoundException(`Pesanan dengan nomor '${orderNumber}' tidak ditemukan`);
    }

    this.verifyRequiredAccessToken(order.accessTokenHash, rawToken);

    const effective = this.isOrderPaymentExpired(order)
      ? ((await this.expireOrderIfOverdueById(order.id)) ?? order)
      : order;

    if (effective.status === 'completed' || effective.status === 'cancelled') {
      const terminalAt = effective.completedAt ?? effective.cancelledAt ?? effective.updatedAt;
      if (Date.now() - terminalAt.getTime() > GUEST_TOKEN_TERMINAL_TTL_MS) {
        throw new UnauthorizedException('Token pelacakan pesanan telah kedaluwarsa');
      }
    }

    const enriched = await this.enrichOrderDetails(effective);
    return this.toGuestOrderDto(enriched);
  }

  async checkIdempotencyReplay(key: string, requestHash: string) {
    const existingOrder = await this.checkIdempotency(key, requestHash);
    if (!existingOrder) return null;
    const rawAccessToken = this.getCachedCheckoutToken(key);
    return {
      message: 'Pesanan telah diproses sebelumnya (Idempotent replay)',
      idempotentReplay: true,
      order: existingOrder,
      rawAccessToken,
      trackingUrl: rawAccessToken
        ? `/orders/${existingOrder.orderNumber}?token=${rawAccessToken}`
        : `/orders/${existingOrder.orderNumber}`,
    };
  }

  async checkIdempotency(key: string, requestHash: string) {
    const [existing] = await this.db
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.scope, 'checkout'), eq(idempotencyKeys.key, key)));

    if (!existing) return null;

    if (existing.expiresAt < new Date()) {
      return null;
    }

    if (existing.requestHash !== requestHash) {
      throw new ConflictException(
        'Header Idempotency-Key telah digunakan untuk muatan data permintaan yang berbeda.',
      );
    }

    if (existing.responseOrderId) {
      const existingOrder = await this.findOrderById(existing.responseOrderId);
      if (existingOrder) {
        return existingOrder;
      }
    }

    return null;
  }

  private async resolveConcurrentIdempotentReplay(key: string, requestHash: string) {
    const [existing] = await this.db
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.scope, 'checkout'), eq(idempotencyKeys.key, key)));

    if (!existing) {
      throw new ConflictException(
        'Permintaan dengan Idempotency-Key ini sedang diproses. Silakan coba kembali.',
      );
    }

    if (existing.requestHash !== requestHash) {
      throw new ConflictException(
        'Header Idempotency-Key telah digunakan untuk muatan data permintaan yang berbeda.',
      );
    }

    if (existing.responseOrderId) {
      const existingOrder = await this.findOrderById(existing.responseOrderId);
      if (existingOrder) {
        const rawAccessToken = this.getCachedCheckoutToken(key);
        return {
          message: 'Pesanan telah diproses sebelumnya (Idempotent replay)',
          idempotentReplay: true,
          order: existingOrder,
          rawAccessToken,
          trackingUrl: rawAccessToken
            ? `/orders/${existingOrder.orderNumber}?token=${rawAccessToken}`
            : `/orders/${existingOrder.orderNumber}`,
        };
      }
    }

    throw new ConflictException(
      'Permintaan dengan Idempotency-Key ini sedang diproses. Silakan tunggu sebentar.',
    );
  }

  private isPayOnFulfillmentOrder(order: {
    paymentMethodCodeSnapshot: string;
    paymentMethodSnapshot?: unknown;
  }): boolean {
    const snap = order.paymentMethodSnapshot as { archetype?: string } | null | undefined;
    if (snap && typeof snap.archetype === 'string') {
      return snap.archetype === 'pay_on_fulfillment';
    }
    return (
      order.paymentMethodCodeSnapshot === 'cash' ||
      order.paymentMethodCodeSnapshot === 'cash_pickup'
    );
  }

  async createGuestOrder(dto: CheckoutDto, idempotencyKey: string, requestHash: string) {
    const now = new Date();

    // 1. Ambil Status Toko & Metode Pembayaran Aktif (ADR-013)
    const [storeStatus, methodRows] = await Promise.all([
      this.operationsService.getStoreStatus(now),
      this.db
        .select()
        .from(paymentMethods)
        .where(and(eq(paymentMethods.code, dto.paymentMethodCode), eq(paymentMethods.isActive, true))),
    ]);

    const method = methodRows[0];
    if (!method) {
      throw new BadRequestException(
        `Metode pembayaran '${dto.paymentMethodCode}' tidak valid atau sedang nonaktif`,
      );
    }

    // Validasi aturan kelayakan orderType & shippingCode dari payment_methods (ADR-013)
    const allowedOrderTypes = Array.isArray(method.allowedOrderTypes)
      ? method.allowedOrderTypes
      : ['delivery', 'pickup'];
    if (!allowedOrderTypes.includes(dto.orderType)) {
      throw new BadRequestException(
        `Metode pembayaran '${method.name}' tidak tersedia untuk jenis pesanan '${dto.orderType}'.`,
      );
    }

    const effectiveShippingCode =
      dto.orderType === 'pickup' ? 'pickup' : (dto.deliveryType ?? 'cafe_courier');
    const allowedShippingCodes = Array.isArray(method.allowedShippingCodes)
      ? method.allowedShippingCodes
      : null;
    if (
      allowedShippingCodes &&
      allowedShippingCodes.length > 0 &&
      !allowedShippingCodes.includes(effectiveShippingCode)
    ) {
      throw new BadRequestException(
        `Metode pembayaran '${method.name}' tidak tersedia untuk metode pengiriman '${effectiveShippingCode}'.`,
      );
    }

    // Validasi layanan pickup aktif lewat PricingService/shipping_methods (F-C17, ADR-013)
    if (dto.orderType === 'pickup') {
      await this.pricingService.calculateQuote({ orderType: 'pickup' }, now);
    }

    // 2. Ambil seluruh data produk, varian aktif, dan add-on grup/opsi aktif secara batch (anti N+1)
    const productIds = Array.from(new Set(dto.items.map((i) => i.productId)));
    const dbProducts = await this.db
      .select()
      .from(products)
      .where(and(inArray(products.id, productIds), eq(products.isActive, true)));

    if (dbProducts.length !== productIds.length) {
      throw new BadRequestException('Satu atau lebih produk tidak ditemukan atau sudah tidak aktif');
    }

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    // Validasi Pemisahan Keranjang (Cart Segregation: PO vs Reguler)
    const preorderProducts = dbProducts.filter((p) => p.isPreorder);
    const regularProducts = dbProducts.filter((p) => !p.isPreorder);
    if (preorderProducts.length > 0 && regularProducts.length > 0) {
      throw new BadRequestException(
        'Pesanan Pre-Order (PO) memiliki jadwal persiapan khusus dan tidak dapat digabungkan dengan menu siap saji reguler. Silakan pisahkan pesanan Anda.',
      );
    }

    // Validasi toko sedang buka (WIB - F-C17):
    // - ASAP: wajib buka saat ini
    // - Scheduled: boleh dipesan saat tutup, asalkan waktu slot yang dipilih jatuh pada jam buka kafe
    if (preorderProducts.length === 0) {
      if (dto.deliveryTimingType === 'preorder') {
        throw new BadRequestException(
          'Tipe jadwal Pre-Order hanya dapat digunakan untuk pesanan produk Pre-Order (PO).',
        );
      }
      if (dto.deliveryTimingType === 'scheduled') {
        const opsSettings = await this.operationsService.getOperationsSettings();
        if (!opsSettings.storeOperations.allowScheduledOrders) {
          throw new BadRequestException(
            'Pesanan terjadwal saat ini sedang tidak tersedia. Silakan pesan langsung saat kafe buka.',
          );
        }
        if (!dto.deliverySlotStart) {
          throw new BadRequestException(
            'Slot waktu pemenuhan wajib dipilih untuk pesanan terjadwal.',
          );
        }
        const slotStartDate = new Date(dto.deliverySlotStart);
        const slotStoreStatus = await this.operationsService.getStoreStatus(slotStartDate);
        if (!slotStoreStatus.isOpen) {
          throw new BadRequestException(
            slotStoreStatus.message ||
              'Slot waktu yang dipilih berada di luar jam operasional kafe.',
          );
        }
      } else if (!storeStatus.isOpen) {
        throw new ConflictException(
          storeStatus.message || 'Kafe saat ini sedang tutup dan belum dapat menerima pesanan.',
        );
      }
    }

    const [allVariants, dbAddonGroups] = await Promise.all([
      this.db
        .select()
        .from(productVariants)
        .where(inArray(productVariants.productId, productIds)),
      this.db
        .select()
        .from(productAddonGroups)
        .where(and(inArray(productAddonGroups.productId, productIds), eq(productAddonGroups.isActive, true))),
    ]);

    const totalVariantsByProduct = new Map<string, number>();
    const activeVariantsByProduct = new Map<string, (typeof productVariants.$inferSelect)[]>();
    const variantMap = new Map<string, typeof productVariants.$inferSelect>();
    for (const v of allVariants) {
      totalVariantsByProduct.set(v.productId, (totalVariantsByProduct.get(v.productId) ?? 0) + 1);
      if (!v.isAvailable) continue;
      variantMap.set(v.id, v);
      const list = activeVariantsByProduct.get(v.productId) ?? [];
      list.push(v);
      activeVariantsByProduct.set(v.productId, list);
    }

    const activeGroupIds = dbAddonGroups.map((g) => g.id);
    const dbAddonOptions =
      activeGroupIds.length > 0
        ? await this.db
            .select()
            .from(productAddonOptions)
            .where(
              and(
                inArray(productAddonOptions.groupId, activeGroupIds),
                eq(productAddonOptions.isAvailable, true),
              ),
            )
        : [];

    const groupsByProduct = new Map<string, (typeof productAddonGroups.$inferSelect)[]>();
    const groupById = new Map<string, typeof productAddonGroups.$inferSelect>();
    for (const g of dbAddonGroups) {
      groupById.set(g.id, g);
      const list = groupsByProduct.get(g.productId) ?? [];
      list.push(g);
      groupsByProduct.set(g.productId, list);
    }

    const optionById = new Map(dbAddonOptions.map((o) => [o.id, o]));

    // 3. Validasi Varian Wajib, Kepemilikan Add-on, visibleVariantIds, Min/Max Selections & Hitung Subtotal (F-C07)
    let subtotal = 0n;
    const itemsToInsert: Array<{
      item: Omit<typeof orderItems.$inferInsert, 'orderId'>;
      addons: Array<Omit<typeof orderItemAddons.$inferInsert, 'orderItemId'>>;
    }> = [];

    for (const itemDto of dto.items) {
      const prod = productMap.get(itemDto.productId);
      if (!prod || !prod.isAvailable) {
        throw new BadRequestException(`Produk '${prod?.name ?? itemDto.productId}' sedang tidak tersedia`);
      }

      const totalProductVariants = totalVariantsByProduct.get(prod.id) ?? 0;
      const productActiveVariants = activeVariantsByProduct.get(prod.id) ?? [];
      let variantNameSnapshot: string | null = null;
      let variantAdjustment = 0n;

      if (totalProductVariants > 0 && productActiveVariants.length === 0) {
        throw new BadRequestException(
          `Semua varian untuk produk '${prod.name}' sedang habis atau tidak tersedia`,
        );
      }

      if (productActiveVariants.length > 0 && !itemDto.variantId) {
        throw new BadRequestException(`Produk '${prod.name}' mewajibkan pemilihan varian`);
      }

      if (itemDto.variantId) {
        const variant = variantMap.get(itemDto.variantId);
        if (!variant || variant.productId !== prod.id) {
          throw new BadRequestException(`Varian tidak valid untuk produk '${prod.name}'`);
        }
        variantNameSnapshot = variant.name;
        variantAdjustment = variant.priceAdjustment;
      }

      let addonsPrice = 0n;
      const itemAddonInserts: Array<Omit<typeof orderItemAddons.$inferInsert, 'orderItemId'>> = [];
      const seenAddonIds = new Set<string>();
      const selectedCountByGroup = new Map<string, number>();

      for (const addonDto of itemDto.addons || []) {
        if (seenAddonIds.has(addonDto.addonOptionId)) {
          throw new BadRequestException(
            `Opsi add-on tidak boleh dipilih lebih dari sekali pada item '${prod.name}'`,
          );
        }
        seenAddonIds.add(addonDto.addonOptionId);

        const addonOpt = optionById.get(addonDto.addonOptionId);
        const group = addonOpt ? groupById.get(addonOpt.groupId) : undefined;
        if (!addonOpt || !group || group.productId !== prod.id) {
          throw new BadRequestException(
            `Opsi add-on tidak valid, tidak aktif, atau bukan milik produk '${prod.name}'`,
          );
        }

        if (Array.isArray(group.visibleVariantIds) && group.visibleVariantIds.length > 0) {
          if (!itemDto.variantId || !group.visibleVariantIds.includes(itemDto.variantId)) {
            throw new BadRequestException(
              `Grup add-on '${group.name}' tidak tersedia untuk varian yang dipilih pada produk '${prod.name}'`,
            );
          }
        }

        selectedCountByGroup.set(group.id, (selectedCountByGroup.get(group.id) ?? 0) + 1);
        addonsPrice += addonOpt.price;
        itemAddonInserts.push({
          addonOptionId: addonOpt.id,
          addonGroupNameSnapshot: group.name,
          addonNameSnapshot: addonOpt.name,
          addonPriceSnapshot: addonOpt.price,
          quantity: 1,
        });
      }

      // Validasi minSelections & maxSelections untuk semua grup aktif yang berlaku bagi varian ini
      const productGroups = groupsByProduct.get(prod.id) ?? [];
      for (const group of productGroups) {
        const isVisibleForVariant =
          !Array.isArray(group.visibleVariantIds) ||
          group.visibleVariantIds.length === 0 ||
          (Boolean(itemDto.variantId) && group.visibleVariantIds.includes(itemDto.variantId!));

        if (!isVisibleForVariant) continue;

        const selectedCount = selectedCountByGroup.get(group.id) ?? 0;
        if (selectedCount < group.minSelections) {
          throw new BadRequestException(
            `Produk '${prod.name}' mewajibkan minimal ${group.minSelections} pilihan pada grup '${group.name}'`,
          );
        }
        if (selectedCount > group.maxSelections) {
          throw new BadRequestException(
            `Produk '${prod.name}' hanya memperbolehkan maksimal ${group.maxSelections} pilihan pada grup '${group.name}'`,
          );
        }
      }

      const basePrice = prod.price;
      const unitPrice = basePrice + variantAdjustment + addonsPrice;
      if (unitPrice < 0n) {
        throw new BadRequestException(
          `Konfigurasi harga untuk produk '${prod.name}' tidak valid (harga satuan negatif).`,
        );
      }

      const itemSubtotal = unitPrice * BigInt(itemDto.quantity);
      subtotal += itemSubtotal;

      itemsToInsert.push({
        item: {
          productId: prod.id,
          variantId: itemDto.variantId ?? null,
          productNameSnapshot: prod.name,
          variantNameSnapshot,
          basePriceSnapshot: basePrice,
          variantAdjustmentSnapshot: variantAdjustment,
          unitPriceSnapshot: unitPrice,
          quantity: itemDto.quantity,
          subtotal: itemSubtotal,
          note: itemDto.note ?? null,
        },
        addons: itemAddonInserts,
      });
    }

    // 3.5. Validasi Pre-Order (PO) Batch & Isolasi Lintas-Batch (F-C06, F-H16)
    let matchedPoBatch: typeof poBatches.$inferSelect | undefined;
    if (preorderProducts.length > 0) {
      if (dto.deliveryTimingType === 'asap') {
        const poNames = preorderProducts.map((p) => p.name).join(', ');
        throw new BadRequestException(
          `Pesanan mengandung produk Pre-Order (${poNames}). Pesanan Pre-Order wajib dijadwalkan sesuai tanggal batch pengantaran, tidak bisa instan (sekarang).`,
        );
      }

      const uniqueBatchIds = Array.from(
        new Set(
          preorderProducts
            .map((p) => p.poBatchId)
            .filter((id): id is string => Boolean(id)),
        ),
      );

      if (uniqueBatchIds.length > 1) {
        throw new BadRequestException(
          'Keranjang tidak dapat menggabungkan produk Pre-Order dari batch yang berbeda. Silakan pisahkan pesanan per batch.',
        );
      }

      if (uniqueBatchIds.length === 1 && preorderProducts.some((p) => !p.poBatchId)) {
        throw new BadRequestException(
          'Keranjang tidak dapat menggabungkan produk Pre-Order ber-batch dengan produk Pre-Order reguler tanpa batch.',
        );
      }

      if (uniqueBatchIds.length === 1) {
        const [foundBatch] = await this.db
          .select()
          .from(poBatches)
          .where(eq(poBatches.id, uniqueBatchIds[0]));

        if (!foundBatch || !foundBatch.isActive) {
          throw new BadRequestException(
            'Batch Pre-Order untuk produk yang dipilih tidak ditemukan atau sedang nonaktif.',
          );
        }

        if (now < foundBatch.orderOpensAt) {
          throw new BadRequestException(
            `Pemesanan Pre-Order untuk batch '${foundBatch.name}' belum dibuka.`,
          );
        }

        if (now > foundBatch.orderClosesAt) {
          const closedFormatted = new Intl.DateTimeFormat('id-ID', {
            timeZone: 'Asia/Jakarta',
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(foundBatch.orderClosesAt);
          throw new BadRequestException(
            `Pemesanan Pre-Order untuk batch '${foundBatch.name}' telah ditutup pada ${closedFormatted} WIB.`,
          );
        }

        if (dto.deliveryTimingType !== 'preorder') {
          throw new BadRequestException(
            'Pesanan produk Pre-Order ber-batch wajib menggunakan tipe jadwal Pre-Order.',
          );
        }

        if (dto.deliverySlotStart) {
          const { dateStr: slotDateStr } = getLocalJakartaTime(new Date(dto.deliverySlotStart));
          if (slotDateStr !== foundBatch.deliveryDate) {
            throw new BadRequestException(
              `Tanggal slot pengiriman (${slotDateStr}) harus sesuai dengan tanggal pengiriman batch Pre-Order (${foundBatch.deliveryDate}).`,
            );
          }
        }

        matchedPoBatch = foundBatch;
      } else {
        // Fallback untuk PO tanpa batch spesifik (legacy rolling H-X)
        if (!dto.deliverySlotStart) {
          throw new BadRequestException(
            'Pesanan yang mengandung produk Pre-Order (PO) wajib memilih jadwal slot pengantaran.',
          );
        }

        const maxLeadDays = Math.max(...preorderProducts.map((p) => p.preorderLeadDays));
        const { dateStr: todayDateStr } = getLocalJakartaTime(now);
        const todayDate = new Date(`${todayDateStr}T00:00:00+07:00`);

        const slotStart = new Date(dto.deliverySlotStart);
        const { dateStr: slotDateStr } = getLocalJakartaTime(slotStart);
        const slotDate = new Date(`${slotDateStr}T00:00:00+07:00`);

        const diffDays = Math.round((slotDate.getTime() - todayDate.getTime()) / (24 * 60 * 60 * 1000));

        if (diffDays < maxLeadDays) {
          const minDate = new Date(todayDate.getTime() + maxLeadDays * 24 * 60 * 60 * 1000);
          const minDateFormatted = new Intl.DateTimeFormat('id-ID', {
            timeZone: 'Asia/Jakarta',
            weekday: 'long',
            day: 'numeric',
            month: 'short',
          }).format(minDate);
          throw new BadRequestException(
            `Produk Pre-Order membutuhkan waktu persiapan minimal H-${maxLeadDays}. Jadwal paling awal yang dapat dipilih adalah ${minDateFormatted}.`,
          );
        }
      }
    }

    // 4. Kalkulasi Biaya Pengantaran & Validasi Radius Dinamis dari shipping_methods (ADR-013)
    let deliveryFee = 0n;
    let straightLineDistanceM: number | null = null;
    let estimatedRoadDistanceM: number | null = null;
    let pricingSnapshot: Record<string, unknown> | null = null;
    let shippingMethodId: string | null = null;
    let resolvedDeliveryType: string | null = dto.deliveryType ?? null;

    if (dto.orderType === 'delivery') {
      const quote = await this.pricingService.calculateQuote(
        {
          orderType: 'delivery',
          latitude: dto.latitude,
          longitude: dto.longitude,
          preferredDeliveryType: dto.deliveryType,
          scheduledSlotStart:
            dto.deliveryTimingType === 'scheduled' || dto.deliveryTimingType === 'preorder'
              ? (dto.deliverySlotStart ??
                (matchedPoBatch ? `${matchedPoBatch.deliveryDate}T10:00:00+07:00` : undefined))
              : undefined,
          subtotal: subtotal.toString(),
        },
        now,
      );

      deliveryFee = quote.deliveryFee;
      straightLineDistanceM = quote.straightLineDistanceM;
      estimatedRoadDistanceM = quote.estimatedRoadDistanceM;
      pricingSnapshot = quote.pricingRuleSnapshot as Record<string, unknown>;
      shippingMethodId = quote.shippingMethodId ?? null;
      resolvedDeliveryType = quote.deliveryType ?? dto.deliveryType ?? null;
    }

    // 5. Evaluasi Promosi Terpusat via evaluatePromotionsStacking (F-C05, F-C06, F-L04)
    const phoneVariants = buildCustomerPhoneVariants(dto.customerPhone);
    const allPromos = await this.db.select().from(promotions);
    const promoById = new Map(allPromos.map((p) => [p.id, p]));

    const hasPerCustomerLimitPromo = allPromos.some(
      (p) => p.maxUsesPerCustomer !== null && p.maxUsesPerCustomer !== undefined,
    );
    const customerUsageByPromoId = new Map<string, number>();
    if (hasPerCustomerLimitPromo && phoneVariants.length > 0) {
      const usageRows = await this.db
        .select({
          promotionId: orderDiscounts.promotionId,
          usedByCustomer: sql<number>`count(distinct ${orders.id})::int`,
        })
        .from(orderDiscounts)
        .innerJoin(orders, eq(orderDiscounts.orderId, orders.id))
        .where(
          and(
            inArray(orders.customerPhone, phoneVariants),
            ne(orders.status, 'cancelled'),
          ),
        )
        .groupBy(orderDiscounts.promotionId);

      for (const row of usageRows) {
        if (row.promotionId) {
          customerUsageByPromoId.set(row.promotionId, Number(row.usedByCustomer ?? 0));
        }
      }
    }

    const normalizedVoucherCode = dto.promoCode ? normalizePromoCode(dto.promoCode) : undefined;
    const promoResult = evaluatePromotionsStacking(
      {
        subtotal,
        deliveryFee,
        orderType: dto.orderType,
        deliveryType: resolvedDeliveryType ?? dto.deliveryType ?? 'cafe_courier',
        paymentMethodCode: dto.paymentMethodCode,
        voucherCode: normalizedVoucherCode || undefined,
        poBatchId: matchedPoBatch?.id ?? null,
        exitIntentClaimed: Boolean(dto.exitIntentClaimed),
        customerUsageByPromoId,
      },
      allPromos,
      now,
    );

    if (normalizedVoucherCode && promoResult.voucherError) {
      const lowerErr = promoResult.voucherError.toLowerCase();
      if (lowerErr.includes('kuota') || lowerErr.includes('batas penggunaan')) {
        throw new ConflictException(promoResult.voucherError);
      }
      throw new BadRequestException(promoResult.voucherError);
    }

    const productDiscountTotal = promoResult.productDiscountTotal;
    const deliveryDiscount = promoResult.deliveryDiscount;
    const rawTotalAmount = subtotal + deliveryFee - productDiscountTotal - deliveryDiscount;
    const totalAmount = rawTotalAmount < 0n ? 0n : rawTotalAmount;

    // 6. Validasi Batas Nominal Min/Maks Metode Pembayaran (ADR-013, termasuk batas COD)
    if (method.minOrderAmount !== null && totalAmount < method.minOrderAmount) {
      throw new BadRequestException(
        `Metode pembayaran '${method.name}' memerlukan total pesanan minimal Rp ${method.minOrderAmount.toLocaleString('id-ID')}.`,
      );
    }
    if (method.maxOrderAmount !== null && totalAmount > method.maxOrderAmount) {
      throw new BadRequestException(
        `Metode pembayaran '${method.name}' hanya berlaku untuk pesanan dengan total maksimal Rp ${method.maxOrderAmount.toLocaleString('id-ID')}. Silakan pilih metode pembayaran non-tunai lainnya.`,
      );
    }

    // 7. Generate Secure Access Token & Status Awal berbasis Archetype (ADR-013)
    const rawAccessToken = randomBytes(32).toString('hex');
    const accessTokenHash = createHash('sha256').update(rawAccessToken).digest('hex');

    const isPayOnFulfillment = method.archetype === 'pay_on_fulfillment';
    const isZeroTotal = totalAmount === 0n;
    const initialStatus = isZeroTotal
      ? 'confirmed'
      : isPayOnFulfillment
        ? 'placed'
        : 'awaiting_payment';
    const initialPaymentStatus = isZeroTotal
      ? 'paid'
      : isPayOnFulfillment
        ? 'unpaid'
        : 'pending';
    const paymentExpiresAt =
      !isZeroTotal && initialStatus === 'awaiting_payment'
        ? new Date(now.getTime() + PAYMENT_EXPIRY_MINUTES * 60 * 1000)
        : null;

    const paymentMethodSnapshot = {
      code: method.code,
      name: method.name,
      description: method.description ?? null,
      archetype: method.archetype,
      requiresProof: method.requiresProof,
      config: method.config ?? {},
    };

    const requestedTotalQty = dto.items.reduce((sum, item) => sum + item.quantity, 0);

    // 8. Eksekusi Transaksi Database Atomik (Klaim Idempotency, Lock Kuota PO & Promo, Retry orderNumber)
    let createdOrder: typeof orders.$inferSelect | null = null;
    let finalOrderNumber = '';

    for (let attempt = 0; attempt < ORDER_NUMBER_MAX_RETRIES; attempt++) {
      const candidateOrderNumber = generateOrderNumber(now);
      try {
        createdOrder = await this.db.transaction(async (tx) => {
          // 8.1. Hapus Idempotency Key lama yang sudah expired agar tidak memicu PG 23505
          await tx
            .delete(idempotencyKeys)
            .where(
              and(
                eq(idempotencyKeys.scope, 'checkout'),
                eq(idempotencyKeys.key, idempotencyKey),
                lt(idempotencyKeys.expiresAt, now),
              ),
            );

          // 8.2. Klaim Idempotency Key secara atomik di awal transaksi
          const expiresAt = new Date(now.getTime() + 24 * 3600 * 1000);
          const [claimedKey] = await tx
            .insert(idempotencyKeys)
            .values({
              scope: 'checkout',
              key: idempotencyKey,
              requestHash,
              responseOrderId: null,
              expiresAt,
            })
            .returning({ id: idempotencyKeys.id });

          // 8.3. Lock & Validasi Kuota Pre-Order Batch secara atomik (SELECT ... FOR UPDATE)
          if (matchedPoBatch) {
            const [lockedBatch] = await tx
              .select()
              .from(poBatches)
              .where(eq(poBatches.id, matchedPoBatch.id))
              .for('update');

            if (!lockedBatch || !lockedBatch.isActive) {
              throw new BadRequestException(
                'Batch Pre-Order tidak ditemukan atau sedang nonaktif.',
              );
            }
            const txNow = new Date();
            if (txNow < lockedBatch.orderOpensAt || txNow > lockedBatch.orderClosesAt) {
              throw new BadRequestException(
                `Jendela pemesanan Pre-Order untuk batch '${lockedBatch.name}' tidak aktif.`,
              );
            }
            if (lockedBatch.maxQuota !== null) {
              const [{ usedQty }] = await tx
                .select({
                  usedQty: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
                })
                .from(orderItems)
                .innerJoin(orders, eq(orderItems.orderId, orders.id))
                .where(
                  and(
                    eq(orders.poBatchId, lockedBatch.id),
                    ne(orders.status, 'cancelled'),
                  ),
                );

              if (usedQty + requestedTotalQty > lockedBatch.maxQuota) {
                const remaining = Math.max(0, lockedBatch.maxQuota - usedQty);
                throw new ConflictException(
                  `Kuota Pre-Order batch '${lockedBatch.name}' tidak mencukupi (tersisa ${remaining} porsi).`,
                );
              }
            }
          }

          // 8.4. Lock Baris Promo (FOR UPDATE), Validasi maxUsesPerCustomer, & Increment Atomik Kuota Promo
          const orderedPromos = [...promoResult.appliedPromos].sort((a, b) =>
            a.id.localeCompare(b.id),
          );
          for (const applied of orderedPromos) {
            const [lockedPromo] = await tx
              .select()
              .from(promotions)
              .where(eq(promotions.id, applied.id))
              .for('update');

            if (!lockedPromo || !lockedPromo.isActive) {
              throw new ConflictException(
                `Promo '${applied.name}' tidak lagi aktif.`,
              );
            }

            if (
              lockedPromo.usageLimit !== null &&
              lockedPromo.usageCount >= lockedPromo.usageLimit
            ) {
              throw new ConflictException(
                `Kuota penggunaan promo '${applied.name}' sudah habis.`,
              );
            }

            if (
              lockedPromo.maxUsesPerCustomer !== null &&
              lockedPromo.maxUsesPerCustomer !== undefined
            ) {
              const [{ usedByCustomer }] = await tx
                .select({
                  usedByCustomer: sql<number>`count(distinct ${orders.id})::int`,
                })
                .from(orderDiscounts)
                .innerJoin(orders, eq(orderDiscounts.orderId, orders.id))
                .where(
                  and(
                    eq(orderDiscounts.promotionId, lockedPromo.id),
                    inArray(orders.customerPhone, phoneVariants),
                    ne(orders.status, 'cancelled'),
                  ),
                );

              if (usedByCustomer >= lockedPromo.maxUsesPerCustomer) {
                throw new ConflictException(
                  `Batas penggunaan promo '${applied.name}' per pelanggan (${lockedPromo.maxUsesPerCustomer}x) telah tercapai.`,
                );
              }
            }

            const incremented = await tx
              .update(promotions)
              .set({
                usageCount: sql`${promotions.usageCount} + 1`,
                updatedAt: now,
              })
              .where(
                and(
                  eq(promotions.id, lockedPromo.id),
                  eq(promotions.isActive, true),
                  or(
                    isNull(promotions.usageLimit),
                    sql`${promotions.usageCount} < ${promotions.usageLimit}`,
                  ),
                ),
              )
              .returning({ id: promotions.id });

            if (incremented.length === 0) {
              throw new ConflictException(
                `Kuota penggunaan promo '${applied.name}' sudah habis atau promo tidak lagi aktif.`,
              );
            }
          }

          // 8.5. Insert Order utama
          const [newOrder] = await tx
            .insert(orders)
            .values({
              orderNumber: candidateOrderNumber,
              accessTokenHash,
              customerName: dto.customerName,
              customerPhone: dto.customerPhone,
              customerEmail: dto.customerEmail ?? null,
              customerNote: dto.customerNote ?? null,
              orderType: dto.orderType,
              status: initialStatus,
              paymentStatus: initialPaymentStatus,
              confirmedAt: isZeroTotal ? now : null,
              paymentMethodId: method.id,
              paymentMethodCodeSnapshot: method.code,
              paymentMethodSnapshot,
              paymentExpiresAt,
              poBatchId: matchedPoBatch?.id ?? null,
              subtotal,
              productDiscountTotal,
              deliveryFee,
              deliveryDiscount,
              totalAmount,
              deliveryTimingType: dto.deliveryTimingType ?? 'asap',
              deliverySlotStart: dto.deliverySlotStart ? new Date(dto.deliverySlotStart) : null,
              deliverySlotEnd: dto.deliverySlotEnd ? new Date(dto.deliverySlotEnd) : null,
              scheduledAt:
                dto.deliveryTimingType === 'scheduled' && dto.deliverySlotStart
                  ? new Date(dto.deliverySlotStart)
                  : null,
              deliveryAddress: dto.orderType === 'delivery' ? (dto.deliveryAddress ?? null) : null,
              deliveryLatitude:
                dto.orderType === 'delivery' && dto.latitude !== undefined
                  ? dto.latitude.toString()
                  : null,
              deliveryLongitude:
                dto.orderType === 'delivery' && dto.longitude !== undefined
                  ? dto.longitude.toString()
                  : null,
              straightLineDistanceM,
              estimatedRoadDistanceM,
            })
            .returning();

          for (const { item, addons } of itemsToInsert) {
            const [insertedItem] = await tx
              .insert(orderItems)
              .values({ ...item, orderId: newOrder.id })
              .returning();

            if (addons.length > 0) {
              await tx.insert(orderItemAddons).values(
                addons.map((a) => ({
                  ...a,
                  orderItemId: insertedItem.id,
                })),
              );
            }
          }

          // Catat status awal ke order_status_histories
          await tx.insert(orderStatusHistories).values({
            orderId: newOrder.id,
            actorType: 'customer',
            oldStatus: null,
            newStatus: initialStatus,
            note: isZeroTotal
              ? 'Pesanan lunas otomatis (diskon 100%, total Rp 0)'
              : initialStatus === 'awaiting_payment'
                ? 'Pesanan dibuat oleh pelanggan (menunggu konfirmasi pembayaran)'
                : 'Pesanan berhasil dibuat oleh pelanggan (guest checkout)',
          });

          // Fix-14 (F-M05): Catat baris awal di tabel payments saat checkout jika totalAmount > 0 (hindari melanggar payments_paid_amount_positive_ck untuk order Rp 0)
          if (!isZeroTotal) {
            await tx.insert(payments).values({
              orderId: newOrder.id,
              paymentMethodId: method.id,
              amount: totalAmount,
              status: 'pending',
              expiredAt: paymentExpiresAt,
              gatewayResponse: {
                source: 'checkout',
                paymentMethodCode: method.code,
                initialOrderStatus: initialStatus,
              },
            });
          }

          // Catat delivery jika tipe delivery
          if (dto.orderType === 'delivery') {
            await tx.insert(deliveries).values({
              orderId: newOrder.id,
              shippingMethodId,
              deliveryType: resolvedDeliveryType ?? dto.deliveryType!,
              status: 'pending',
              estimatedFee: deliveryFee,
              distanceM: estimatedRoadDistanceM ?? 0,
              pricingRuleSnapshot: pricingSnapshot ?? {},
            });
          }

          // Catat setiap diskon promo yang benar-benar berlaku (discountAmount > 0)
          if (promoResult.appliedPromos.length > 0) {
            await tx.insert(orderDiscounts).values(
              promoResult.appliedPromos.map((applied) => ({
                orderId: newOrder.id,
                promotionId: applied.id,
                discountType: promoById.get(applied.id)?.discountType ?? applied.promoType,
                description: `Diskon promo: ${applied.name}`,
                discountAmount: applied.discountAmount,
              })),
            );
          }

          // Tautkan responseOrderId ke baris Idempotency Key yang telah diklaim
          await tx
            .update(idempotencyKeys)
            .set({ responseOrderId: newOrder.id })
            .where(eq(idempotencyKeys.id, claimedKey.id));

          return newOrder;
        });

        finalOrderNumber = candidateOrderNumber;
        break;
      } catch (err) {
        const pgErr = extractPgError(err);
        if (pgErr?.code === '23505') {
          const constraint = pgErr.constraint ?? '';
          if (constraint.includes('idempotency_keys')) {
            return this.resolveConcurrentIdempotentReplay(idempotencyKey, requestHash);
          }
          if (constraint.includes('order_number')) {
            if (attempt < ORDER_NUMBER_MAX_RETRIES - 1) {
              this.logger.warn(
                `Tabrakan orderNumber '${candidateOrderNumber}' pada percobaan ke-${attempt + 1}. Mengulang dengan entropi baru...`,
              );
              continue;
            }
            throw new ConflictException(
              'Gagal menghasilkan nomor pesanan unik. Silakan coba beberapa saat lagi.',
            );
          }
        }
        throw err;
      }
    }

    if (!createdOrder) {
      throw new ConflictException('Gagal memproses pesanan. Silakan coba kembali.');
    }

    const enriched = await this.enrichOrderDetails(createdOrder);
    this.cacheCheckoutToken(idempotencyKey, rawAccessToken);
    await this.safeNotifyOrder({
      audience: 'admin',
      title: `Pesanan Baru #${finalOrderNumber}`,
      body: `${createdOrder.customerName} (${createdOrder.orderType === 'pickup' ? 'Pickup' : 'Delivery'}) — Total Rp ${createdOrder.totalAmount.toLocaleString('id-ID')}.`,
      orderId: createdOrder.id,
      targetPath: `/admin/orders/${createdOrder.id}`,
    });

    return {
      order: enriched,
      rawAccessToken,
      trackingUrl: `/orders/${finalOrderNumber}?token=${rawAccessToken}`,
    };
  }

  private verifyRequiredAccessToken(accessTokenHash: string, rawToken?: string): void {
    if (!rawToken || rawToken.trim().length === 0) {
      throw new UnauthorizedException('Token pelacakan pesanan wajib disertakan');
    }
    const tokenHash = createHash('sha256').update(rawToken.trim()).digest('hex');
    const isMatch = safeTimingEqual(
      Buffer.from(tokenHash, 'utf8'),
      Buffer.from(accessTokenHash, 'utf8'),
    );
    if (!isMatch) {
      throw new UnauthorizedException('Token pelacakan pesanan tidak valid');
    }
  }

  async listAdminOrders(status?: string, actor?: { id?: string; role?: string }) {
    const isCourierActor = actor?.role === 'courier';
    const actorCourierId = isCourierActor ? await this.resolveCourierIdForActor(actor?.id) : null;

    const query = this.db
      .select()
      .from(orders)
      .orderBy(desc(orders.createdAt));

    const orderList = status
      ? await query.where(eq(orders.status, status))
      : await query;

    if (orderList.length === 0) {
      return [];
    }

    const orderIds = orderList.map((o) => o.id);
    const [allItems, allDeliveries] = await Promise.all([
      this.db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)),
      this.db.select().from(deliveries).where(inArray(deliveries.orderId, orderIds)),
    ]);

    const itemIds = allItems.map((i) => i.id);
    const allAddons =
      itemIds.length > 0
        ? await this.db
            .select()
            .from(orderItemAddons)
            .where(inArray(orderItemAddons.orderItemId, itemIds))
        : [];

    const productIds = allItems
      .map((i) => i.productId)
      .filter((id): id is string => Boolean(id));
    const allProducts =
      productIds.length > 0
        ? await this.db
            .select({
              id: products.id,
              isPreorder: products.isPreorder,
              preorderLeadDays: products.preorderLeadDays,
              preorderNote: products.preorderNote,
            })
            .from(products)
            .where(inArray(products.id, productIds))
        : [];
    const productMap = new Map(allProducts.map((p) => [p.id, p]));
    const deliveryMap = new Map(allDeliveries.map((d) => [d.orderId, d]));

    const itemsByOrderId = new Map<
      string,
      Array<
        typeof orderItems.$inferSelect & {
          isPreorder: boolean;
          preorderLeadDays: number;
          preorderNote: string | null;
          addons: Array<typeof orderItemAddons.$inferSelect>;
        }
      >
    >();

    for (const item of allItems) {
      const itemAddons = allAddons.filter((a) => a.orderItemId === item.id);
      const prod = item.productId ? productMap.get(item.productId) : null;
      const list = itemsByOrderId.get(item.orderId) || [];
      list.push({
        ...item,
        isPreorder: prod?.isPreorder ?? false,
        preorderLeadDays: prod?.preorderLeadDays ?? 1,
        preorderNote: prod?.preorderNote ?? null,
        addons: itemAddons,
      });
      itemsByOrderId.set(item.orderId, list);
    }

    const filteredOrders = isCourierActor
      ? orderList.filter((o) =>
          this.canCourierAccessOrder(o, deliveryMap.get(o.id) ?? null, actorCourierId),
        )
      : orderList;

    return filteredOrders.map((o) => {
      const { accessTokenHash: _hiddenTokenHash, ...safeOrder } = o;
      const hasPaymentProof = Boolean(safeOrder.paymentProofUrl);
      const isBase64Proof =
        typeof safeOrder.paymentProofUrl === 'string' &&
        /^data:image\//i.test(safeOrder.paymentProofUrl.trim());
      const items = itemsByOrderId.get(o.id) || [];
      const delivery = deliveryMap.get(o.id) ?? null;
      return {
        ...safeOrder,
        customerEmail: isCourierActor ? null : safeOrder.customerEmail,
        paymentProofUrl: isCourierActor || isBase64Proof ? null : safeOrder.paymentProofUrl,
        hasPaymentProof,
        hasPreorder: items.some((it) => it.isPreorder),
        items,
        delivery: delivery
          ? {
              ...delivery,
              gosendDriverNote: isCourierActor ? null : delivery.gosendDriverNote,
              recipientAddress: o.deliveryAddress ?? null,
            }
          : null,
      };
    });
  }

  async updateOrderStatus(
    id: string,
    dto: UpdateOrderStatusDto,
    actor?: { id?: string; role?: string },
  ) {
    if (!actor?.role) {
      throw new ForbiddenException('Peran pengguna wajib disertakan untuk mengubah status pesanan');
    }
    const actorUserId = actor.id;
    const actorRole = actor.role;
    const actorType = actorRole === 'courier' ? 'courier' : 'admin';

    if (
      actorRole === 'courier' &&
      (dto.prepEstimateMinutes !== undefined ||
        dto.completionNotes !== undefined ||
        dto.gosendDriverNote !== undefined)
    ) {
      throw new ForbiddenException(
        'Kurir tidak diizinkan mengubah estimasi persiapan, catatan penyelesaian, atau catatan driver eksternal',
      );
    }

    const txResult = await this.db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .for('update');

      if (!order) {
        throw new NotFoundException(`Pesanan dengan ID '${id}' tidak ditemukan`);
      }

      const now = new Date();

      // Lazy expiration sebelum mutasi status jika melewati payment_expires_at
      if (this.isOrderPaymentExpired(order, now)) {
        await this.expireOrderInTx(tx, order, now);
        return { expired: true as const, orderNumber: order.orderNumber };
      }

      if (dto.status === 'cancelled' && order.paymentStatus === 'paid' && actorRole !== 'owner') {
        throw new ForbiddenException(
          'Hanya owner yang dapat membatalkan pesanan yang sudah lunas',
        );
      }

      const [delivery] = await tx
        .select()
        .from(deliveries)
        .where(eq(deliveries.orderId, order.id));

      let actorCourierId: string | null = null;
      if (actorRole === 'courier') {
        actorCourierId = await this.resolveCourierIdForActor(actorUserId, tx);
        if (!actorCourierId) {
          throw new ForbiddenException('Profil kurir aktif tidak ditemukan untuk akun ini');
        }
        if (delivery?.courierId && delivery.courierId !== actorCourierId) {
          throw new ForbiddenException('Pesanan ini sudah ditangani oleh kurir lain');
        }
        if (
          dto.status === 'completed' &&
          (!delivery?.courierId || delivery.courierId !== actorCourierId)
        ) {
          throw new ForbiddenException(
            'Hanya kurir yang mengambil pesanan ini yang dapat menyelesaikannya',
          );
        }
      }

      const deliveryFulfillmentKind =
        ((delivery?.pricingRuleSnapshot as { fulfillmentKind?: string } | null)?.fulfillmentKind) ??
        null;
      const isCodOrder = this.isPayOnFulfillmentOrder(order);

      const validation = validateOrderStatusTransition({
        currentStatus: order.status as OrderStatus,
        targetStatus: dto.status,
        orderType: order.orderType,
        paymentMethodCode: order.paymentMethodCodeSnapshot,
        paymentStatus: order.paymentStatus,
        deliveryType: delivery?.deliveryType ?? null,
        fulfillmentKind: deliveryFulfillmentKind,
        isPayOnFulfillment: isCodOrder,
        actorRole,
      });

      if (!validation.ok) {
        if (validation.httpStatus === 403) {
          throw new ForbiddenException(validation.message);
        }
        if (validation.httpStatus === 400) {
          throw new BadRequestException(validation.message);
        }
        throw new ConflictException(validation.message);
      }

      if (
        dto.status === 'completed' &&
        isCodOrder &&
        order.paymentStatus !== 'paid' &&
        order.totalAmount > 0n &&
        dto.codCashConfirmed !== true
      ) {
        throw new BadRequestException(
          'Konfirmasi penerimaan uang tunai COD wajib dicentang (codCashConfirmed: true) sebelum menyelesaikan pesanan',
        );
      }

      const updatePayload: Partial<typeof orders.$inferInsert> = {
        status: dto.status,
        updatedAt: now,
      };

      if (dto.prepEstimateMinutes !== undefined) {
        updatePayload.prepEstimateMinutes = dto.prepEstimateMinutes;
      }
      if (dto.completionNotes !== undefined) {
        updatePayload.completionNotes = dto.completionNotes;
      }

      if ((dto.status === 'confirmed' || dto.status === 'preparing') && !order.confirmedAt) {
        updatePayload.confirmedAt = now;
      } else if (dto.status === 'completed') {
        if (!order.completedAt) updatePayload.completedAt = now;
        if (actorRole === 'courier' && dto.note && !order.completionNotes) {
          updatePayload.completionNotes = dto.note;
        }
        if (isCodOrder && order.paymentStatus !== 'paid') {
          if (order.totalAmount > 0n) {
            const [existingPaid] = await tx
              .select({ id: payments.id })
              .from(payments)
              .where(and(eq(payments.orderId, order.id), eq(payments.status, 'paid')))
              .limit(1);

            if (!existingPaid) {
              const [pendingPayment] = await tx
                .select({ id: payments.id })
                .from(payments)
                .where(and(eq(payments.orderId, order.id), eq(payments.status, 'pending')))
                .limit(1);

              const codPayload = {
                transactionReference: `COD-${order.orderNumber}`,
                amount: order.totalAmount,
                status: 'paid' as const,
                paidAt: now,
                updatedAt: now,
                gatewayResponse: {
                  method: 'cod',
                  confirmedBy: actorUserId ?? actorRole,
                  actorRole,
                  codCashConfirmed: true,
                  note: dto.note ?? 'Pelunasan tunai COD saat pesanan selesai',
                },
              };

              if (pendingPayment) {
                await tx
                  .update(payments)
                  .set(codPayload)
                  .where(eq(payments.id, pendingPayment.id));
              } else {
                await tx.insert(payments).values({
                  orderId: order.id,
                  paymentMethodId: order.paymentMethodId,
                  ...codPayload,
                });
              }
            }
          }
          updatePayload.paymentStatus = 'paid';
        }
      } else if (dto.status === 'cancelled') {
        if (!order.cancelledAt) {
          updatePayload.cancelledAt = now;
          updatePayload.cancellationReason = dto.cancellationReason ?? 'Dibatalkan oleh admin kafe';
        }
        if (order.paymentStatus === 'paid') {
          updatePayload.paymentStatus = 'refunded';
        } else if (order.paymentStatus === 'pending') {
          updatePayload.paymentStatus = 'unpaid';
        }
      }

      await tx.update(orders).set(updatePayload).where(eq(orders.id, id));

      if (dto.status === 'cancelled' && order.status !== 'cancelled') {
        await this.restoreOrderPromoQuotasInTx(tx, order.id, now);
        await tx
          .update(payments)
          .set({
            status: 'failed',
            updatedAt: now,
          })
          .where(and(eq(payments.orderId, order.id), inArray(payments.status, ['pending', 'processing'])));
        await tx
          .update(payments)
          .set({
            status: 'refunded',
            updatedAt: now,
          })
          .where(and(eq(payments.orderId, order.id), eq(payments.status, 'paid')));
      }

      await tx.insert(orderStatusHistories).values({
        orderId: id,
        adminUserId: actorUserId ?? null,
        actorType,
        oldStatus: order.status,
        newStatus: dto.status,
        note: dto.note ?? `Status diubah menjadi ${dto.status}`,
      });

      if (delivery) {
        const shouldSyncDeliveryStatus =
          dto.status === 'delivering' || dto.status === 'completed' || dto.status === 'cancelled';
        const hasDriverNoteUpdate = dto.gosendDriverNote !== undefined;

        if (shouldSyncDeliveryStatus || hasDriverNoteUpdate) {
          const deliveryUpdate: Partial<typeof deliveries.$inferInsert> = {
            updatedAt: now,
          };

          if (hasDriverNoteUpdate) {
            deliveryUpdate.gosendDriverNote = dto.gosendDriverNote;
          }

          let deliveryNewStatus: string | null = null;
          if (shouldSyncDeliveryStatus) {
            deliveryNewStatus =
              dto.status === 'delivering'
                ? 'delivering'
                : dto.status === 'completed'
                  ? 'delivered'
                  : 'cancelled';
            deliveryUpdate.status = deliveryNewStatus;

            if (dto.status === 'delivering') {
              if (actorRole === 'courier' && !delivery.courierId && actorCourierId) {
                deliveryUpdate.courierId = actorCourierId;
              }
              if (!delivery.assignedAt) deliveryUpdate.assignedAt = now;
              if (!delivery.pickedUpAt) deliveryUpdate.pickedUpAt = now;
            } else if (dto.status === 'completed') {
              if (!delivery.deliveredAt) deliveryUpdate.deliveredAt = now;
            }
          }

          await tx
            .update(deliveries)
            .set(deliveryUpdate)
            .where(eq(deliveries.id, delivery.id));

          if (deliveryNewStatus) {
            await tx.insert(deliveryStatusHistories).values({
              deliveryId: delivery.id,
              actorType,
              oldStatus: delivery.status,
              newStatus: deliveryNewStatus,
              note: `Sinkronisasi otomatis dari status pesanan: ${dto.status}`,
            });
          }
        }
      }

      const isInternalCourier = Boolean(
        delivery &&
          (deliveryFulfillmentKind
            ? deliveryFulfillmentKind === 'internal_courier'
            : delivery.deliveryType === 'cafe_courier'),
      );

      return {
        expired: false as const,
        orderNumber: order.orderNumber,
        orderType: order.orderType,
        customerName: order.customerName,
        paymentStatus: updatePayload.paymentStatus ?? order.paymentStatus,
        isInternalCourier,
      };
    });

    if (txResult.expired) {
      this.orderEvents?.emitOrderUpdated(txResult.orderNumber ?? id, {
        status: 'cancelled',
        paymentStatus: 'expired',
      });
      throw new ConflictException(
        'Batas waktu pembayaran pesanan telah berakhir dan pesanan dibatalkan otomatis (payment_expired)',
      );
    }

    const statusLabels: Record<string, string> = {
      confirmed: 'Pesanan Anda telah dikonfirmasi oleh kafe.',
      preparing: 'Pesanan Anda sedang disiapkan oleh barista.',
      ready:
        txResult.orderType === 'pickup'
          ? 'Pesanan Anda sudah siap diambil di kasir kafe!'
          : 'Pesanan Anda sudah siap dan menunggu pengantaran.',
      delivering: 'Pesanan Anda sedang dalam perjalanan menuju lokasi Anda.',
      completed: 'Pesanan Anda telah selesai. Terima kasih telah memesan di Sangray!',
      cancelled: 'Pesanan Anda dibatalkan.',
    };
    if (statusLabels[dto.status]) {
      await this.safeNotifyOrder({
        audience: 'guest_order',
        title: `Update Pesanan #${txResult.orderNumber}`,
        body: statusLabels[dto.status],
        orderId: id,
        targetPath: `/tracking/${txResult.orderNumber}`,
      });
    }
    if (dto.status === 'ready' && txResult.isInternalCourier) {
      await this.safeNotifyOrder({
        audience: 'courier',
        title: `Pesanan Siap Diantar #${txResult.orderNumber}`,
        body: `Pesanan atas nama ${txResult.customerName} sudah siap diambil di kafe untuk diantarkan.`,
        orderId: id,
        targetPath: '/kurir',
      });
    }

    this.orderEvents?.emitOrderUpdated(txResult.orderNumber, {
      status: dto.status,
      paymentStatus: txResult.paymentStatus,
    });

    return this.findOrderById(id, actor);
  }

  async submitPaymentProof(
    orderNumber: string,
    dto: SubmitPaymentProofDto,
    queryToken?: string,
  ) {
    const [existingOrder] = await this.db
      .select({ id: orders.id, accessTokenHash: orders.accessTokenHash })
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber));

    if (!existingOrder) {
      throw new NotFoundException(`Pesanan dengan nomor '${orderNumber}' tidak ditemukan`);
    }

    // Wajib token (F-C01) sebelum menyentuh state pesanan
    this.verifyRequiredAccessToken(existingOrder.accessTokenHash, dto.accessToken ?? queryToken);

    const txResult = await this.db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, existingOrder.id))
        .for('update');

      if (!order) {
        throw new NotFoundException(`Pesanan dengan nomor '${orderNumber}' tidak ditemukan`);
      }

      const now = new Date();

      if (this.isOrderPaymentExpired(order, now)) {
        await this.expireOrderInTx(tx, order, now);
        return { expired: true as const };
      }

      if (this.isPayOnFulfillmentOrder(order)) {
        throw new BadRequestException(
          'Pesanan dengan metode pembayaran bayar di tempat/kasir tidak memerlukan unggah bukti pembayaran',
        );
      }

      if (order.paymentStatus === 'paid') {
        throw new ConflictException(
          'Pesanan ini sudah lunas dan tidak memerlukan unggah bukti pembayaran lagi',
        );
      }

      if (order.status !== 'awaiting_payment') {
        throw new ConflictException(
          `Bukti pembayaran hanya dapat dikirim saat pesanan berstatus 'awaiting_payment' (status saat ini: '${order.status}')`,
        );
      }

      const snapshot = order.paymentMethodSnapshot as { requiresProof?: boolean } | null;
      const requiresProof = snapshot?.requiresProof !== false;
      if (requiresProof && !dto.paymentProofUrl) {
        throw new BadRequestException('Bukti pembayaran (gambar) wajib diunggah');
      }

      const nextProofUrl = dto.paymentProofUrl ?? order.paymentProofUrl ?? null;

      await tx
        .update(orders)
        .set({
          paymentProofUrl: nextProofUrl,
          paymentSubmittedAt: now,
          updatedAt: now,
        })
        .where(eq(orders.id, order.id));

      await tx.insert(orderStatusHistories).values({
        orderId: order.id,
        actorType: 'customer',
        oldStatus: order.status,
        newStatus: order.status,
        note: dto.paymentProofUrl
          ? 'Pelanggan mengunggah bukti pembayaran'
          : 'Pelanggan mengonfirmasi pembayaran (menunggu verifikasi kasir)',
      });

      return { expired: false as const, customerName: order.customerName };
    });

    if (txResult.expired) {
      this.orderEvents?.emitOrderUpdated(orderNumber, {
        status: 'cancelled',
        paymentStatus: 'expired',
      });
      throw new ConflictException(
        'Batas waktu pembayaran telah berakhir. Pesanan dibatalkan secara otomatis (payment_expired).',
      );
    }

    await this.safeNotifyOrder({
      audience: 'admin',
      title: `Bukti Pembayaran Masuk #${orderNumber}`,
      body: `${txResult.customerName} telah mengirimkan konfirmasi/bukti pembayaran. Mohon segera diverifikasi.`,
      orderId: existingOrder.id,
      targetPath: `/admin/orders/${existingOrder.id}`,
    });

    this.orderEvents?.emitOrderUpdated(orderNumber, {
      status: 'awaiting_payment',
    });

    return this.findOrderById(existingOrder.id);
  }

  async createOrderReview(
    orderNumber: string,
    dto: CreateOrderReviewDto,
    queryToken?: string,
  ) {
    const [order] = await this.db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber));

    if (!order) {
      throw new NotFoundException(`Pesanan dengan nomor '${orderNumber}' tidak ditemukan`);
    }

    this.verifyRequiredAccessToken(order.accessTokenHash, dto.accessToken ?? queryToken);

    if (order.status !== 'completed') {
      throw new BadRequestException(
        'Ulasan hanya dapat diberikan untuk pesanan yang berstatus selesai (completed)',
      );
    }

    const [existingReview] = await this.db
      .select()
      .from(orderReviews)
      .where(eq(orderReviews.orderId, order.id));

    if (existingReview) {
      throw new ConflictException('Pesanan ini sudah pernah diulas');
    }

    try {
      const [created] = await this.db
        .insert(orderReviews)
        .values({
          orderId: order.id,
          rating: dto.rating,
          tags: dto.tags ?? [],
          comment: dto.comment ?? null,
        })
        .returning();

      return created;
    } catch (err: unknown) {
      const pgCode =
        (err as { code?: string; cause?: { code?: string } })?.code ??
        (err as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23505') {
        throw new ConflictException('Pesanan ini sudah pernah diulas');
      }
      throw err;
    }
  }

  async getOrderReview(orderNumber: string, queryToken?: string) {
    const [order] = await this.db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber));

    if (!order) {
      throw new NotFoundException(`Pesanan dengan nomor '${orderNumber}' tidak ditemukan`);
    }

    this.verifyRequiredAccessToken(order.accessTokenHash, queryToken);

    const [review] = await this.db
      .select()
      .from(orderReviews)
      .where(eq(orderReviews.orderId, order.id));

    return review ?? null;
  }

  async getRatingSummary(): Promise<ColdStartRatingSummary> {
    const [agg] = await this.db
      .select({
        count: sql<number>`count(*)::int`,
        sum: sql<number>`coalesce(sum(${orderReviews.rating}), 0)::int`,
      })
      .from(orderReviews);

    return computeColdStartRating(agg?.count ?? 0, agg?.sum ?? 0);
  }

  async listAdminReviews(query: ListAdminReviewsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const [{ total }] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(orderReviews);

    const rows = await this.db
      .select({
        id: orderReviews.id,
        orderId: orderReviews.orderId,
        orderCode: orders.orderNumber,
        orderNumber: orders.orderNumber,
        customerName: orders.customerName,
        rating: orderReviews.rating,
        tags: orderReviews.tags,
        comment: orderReviews.comment,
        createdAt: orderReviews.createdAt,
      })
      .from(orderReviews)
      .innerJoin(orders, eq(orderReviews.orderId, orders.id))
      .orderBy(desc(orderReviews.createdAt))
      .limit(limit)
      .offset(offset);

    return {
      data: rows,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async deleteOrderReview(id: string) {
    const [deleted] = await this.db
      .delete(orderReviews)
      .where(or(eq(orderReviews.orderId, id), eq(orderReviews.id, id)))
      .returning({
        id: orderReviews.id,
        orderId: orderReviews.orderId,
      });

    if (!deleted) {
      throw new NotFoundException(`Ulasan untuk pesanan/ID '${id}' tidak ditemukan`);
    }

    return {
      deleted: true,
      reviewId: deleted.id,
      orderId: deleted.orderId,
    };
  }

  private async enrichOrderDetails(order: typeof orders.$inferSelect) {
    const items = await this.db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    const itemIds = items.map((i) => i.id);
    const addons = itemIds.length > 0
      ? await this.db
          .select()
          .from(orderItemAddons)
          .where(inArray(orderItemAddons.orderItemId, itemIds))
      : [];

    const productIds = items.map((i) => i.productId).filter((id): id is string => Boolean(id));
    const dbProds = productIds.length > 0
      ? await this.db
          .select({
            id: products.id,
            imagePath: products.imagePath,
            isPreorder: products.isPreorder,
            preorderLeadDays: products.preorderLeadDays,
            preorderNote: products.preorderNote,
          })
          .from(products)
          .where(inArray(products.id, productIds))
      : [];
    const prodMap = new Map(dbProds.map((p) => [p.id, p]));

    const [deliveryRows, histories, discounts] = await Promise.all([
      this.db.select().from(deliveries).where(eq(deliveries.orderId, order.id)),
      this.db
        .select()
        .from(orderStatusHistories)
        .where(eq(orderStatusHistories.orderId, order.id))
        .orderBy(desc(orderStatusHistories.createdAt)),
      this.db
        .select({
          id: orderDiscounts.id,
          discountType: orderDiscounts.discountType,
          description: orderDiscounts.description,
          discountAmount: orderDiscounts.discountAmount,
        })
        .from(orderDiscounts)
        .where(eq(orderDiscounts.orderId, order.id)),
    ]);
    const delivery = deliveryRows[0];

    const enrichedItems = items.map((i) => {
      const prod = i.productId ? prodMap.get(i.productId) : null;
      return {
        ...i,
        imageUrl: prod?.imagePath ?? null,
        isPreorder: prod?.isPreorder ?? false,
        preorderLeadDays: prod?.preorderLeadDays ?? 1,
        preorderNote: prod?.preorderNote ?? null,
        addons: addons.filter((a) => a.orderItemId === i.id),
      };
    });

    const { accessTokenHash: _hiddenTokenHash, ...safeOrder } = order;

    return {
      ...safeOrder,
      hasPaymentProof: Boolean(safeOrder.paymentProofUrl),
      hasPreorder: enrichedItems.some((it) => it.isPreorder),
      items: enrichedItems,
      discounts,
      delivery: delivery
        ? {
            ...delivery,
            recipientAddress: order.deliveryAddress ?? null,
          }
        : null,
      statusHistories: histories,
    };
  }

  private getDeliveryPassSecret(): string {
    const envSecret = process.env.AUTH_SECRET?.trim();
    if (!envSecret) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error(
          'AUTH_SECRET wajib disetel pada environment production untuk menandatangani tautan pengantaran',
        );
      }
      return 'sangray-dev-insecure-secret-change-in-prod:gosend-delivery-pass-v1';
    }
    return `${envSecret}:gosend-delivery-pass-v1`;
  }

  private signDeliveryPassToken(orderId: string, ttlSeconds = 6 * 3600): { token: string; expiresAt: string } {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const payload = Buffer.from(JSON.stringify({ oid: orderId, exp })).toString('base64url');
    const sig = createHmac('sha256', this.getDeliveryPassSecret())
      .update(payload)
      .digest('base64url');
    return {
      token: `${payload}.${sig}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  private verifyDeliveryPassToken(token: string): { oid: string; exp: number } | null {
    const parts = (token || '').trim().split('.');
    if (parts.length !== 2) return null;
    const [payload, providedSig] = parts;
    if (!payload || !providedSig) return null;

    const expectedSig = createHmac('sha256', this.getDeliveryPassSecret())
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        oid?: unknown;
        exp?: unknown;
      };
      if (typeof parsed.oid !== 'string' || typeof parsed.exp !== 'number') return null;
      if (!Number.isFinite(parsed.exp) || parsed.exp <= Math.floor(Date.now() / 1000)) {
        return null;
      }
      return { oid: parsed.oid, exp: parsed.exp };
    } catch {
      return null;
    }
  }

  async createDeliveryPassLink(orderId: string) {
    const [order] = await this.db
      .select({
        id: orders.id,
        orderType: orders.orderType,
        status: orders.status,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }
    if (order.orderType !== 'delivery') {
      throw new BadRequestException('Tautan pengantaran hanya berlaku untuk pesanan delivery.');
    }

    const [delivery] = await this.db
      .select({
        deliveryType: deliveries.deliveryType,
        pricingRuleSnapshot: deliveries.pricingRuleSnapshot,
      })
      .from(deliveries)
      .where(eq(deliveries.orderId, order.id))
      .limit(1);

    const fulfillmentKind =
      ((delivery?.pricingRuleSnapshot as { fulfillmentKind?: string } | null)?.fulfillmentKind) ??
      null;
    const isExternalDelivery = fulfillmentKind
      ? fulfillmentKind === 'external_courier'
      : delivery?.deliveryType === 'gosend_estimate';

    if (!delivery || !isExternalDelivery) {
      throw new BadRequestException(
        'Tautan pengantaran hanya berlaku untuk pesanan kurir eksternal (GoSend/ojol).',
      );
    }
    if (order.status === 'completed' || order.status === 'cancelled') {
      throw new ConflictException('Pesanan sudah selesai atau dibatalkan.');
    }
    if (order.status !== 'ready' && order.status !== 'delivering') {
      throw new ConflictException(
        'Tautan pengantaran hanya dapat dibuat saat pesanan sudah Siap Antar (ready) atau Sedang Diantar (delivering).',
      );
    }

    const { token, expiresAt } = this.signDeliveryPassToken(order.id);
    return {
      token,
      path: `/antar/${token}`,
      expiresAt,
    };
  }

  async getPublicDeliveryPass(token: string) {
    const verified = this.verifyDeliveryPassToken(token);
    if (!verified) {
      throw new GoneException('Tautan pengantaran sudah tidak berlaku atau kedaluwarsa.');
    }

    const [order] = await this.db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        orderType: orders.orderType,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        customerName: orders.customerName,
        customerPhone: orders.customerPhone,
        deliveryAddress: orders.deliveryAddress,
        deliveryLatitude: orders.deliveryLatitude,
        deliveryLongitude: orders.deliveryLongitude,
        customerNote: orders.customerNote,
      })
      .from(orders)
      .where(eq(orders.id, verified.oid))
      .limit(1);

    if (
      !order ||
      order.orderType !== 'delivery' ||
      order.status === 'completed' ||
      order.status === 'cancelled'
    ) {
      throw new GoneException(
        'Pesanan ini sudah selesai atau dibatalkan. Tautan ditutup otomatis demi privasi pelanggan.',
      );
    }

    const items = await this.db
      .select({
        quantity: orderItems.quantity,
        productName: orderItems.productNameSnapshot,
        variantName: orderItems.variantNameSnapshot,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));

    return {
      orderNumber: order.orderNumber,
      status: order.status,
      isPaid: order.paymentStatus === 'paid',
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      deliveryAddress: order.deliveryAddress ?? null,
      deliveryLatitude: order.deliveryLatitude ?? null,
      deliveryLongitude: order.deliveryLongitude ?? null,
      customerNote: order.customerNote ?? null,
      items: items.map((item) => ({
        quantity: item.quantity,
        productName: item.productName,
        variantName: item.variantName ?? null,
      })),
      expiresAt: new Date(verified.exp * 1000).toISOString(),
    };
  }
}
