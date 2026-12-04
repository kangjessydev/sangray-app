import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { and, desc, eq, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import { orderDiscounts, promotions } from '../../database/schema';
import {
  AutoApplicablePromotionDto,
  CreatePromotionDto,
  EvaluatePromotionsDto,
  UpdatePromotionDto,
  ValidatePromotionDto,
} from './promotions.dto';
import {
  computePromoRawDiscount,
  evaluatePromotionsStacking,
  isPromoCurrentlyUsable,
  isPromoExpiredByDate,
  isPromoQuotaAvailable,
  normalizePromoCode,
} from './promotions.helper';
import { getLocalJakartaTime } from '../operations/operations.module';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class PromotionsService {
  private readonly logger = new Logger(PromotionsService.name);

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  private toPublicPromotionDto(promo: typeof promotions.$inferSelect) {
    return {
      id: promo.id,
      name: promo.name,
      code: promo.code,
      description: promo.description,
      promoType: promo.promoType,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      minimumSubtotal: promo.minimumSubtotal,
      maximumDiscount: promo.maximumDiscount,
      maximumDeliverySubsidy: promo.maximumDeliverySubsidy,
      applicableCourier: promo.applicableCourier,
      isAutoApply: promo.isAutoApply,
      isStackable: promo.isStackable,
      targetPaymentMethod: promo.targetPaymentMethod,
      countdownSeconds: promo.countdownSeconds,
      validUntil: promo.validUntil,
      terms: promo.terms,
      howToUse: promo.howToUse,
      isActive: promo.isActive,
    };
  }

  private async maybeBroadcastPromo(
    promo: typeof promotions.$inferSelect,
    sendNotification?: boolean,
    adminUserId?: string,
  ) {
    if (!sendNotification || !promo.isActive || !this.notificationsService) return;
    const now = new Date();
    if (
      isPromoExpiredByDate(promo.validUntil, now) ||
      (promo.endsAt && promo.endsAt.getTime() <= now.getTime())
    ) {
      return;
    }

    const fallbackBody = promo.code?.trim()
      ? `Gunakan kode ${promo.code.trim()} untuk menikmati promo spesial Sangray Kopi & Culture!`
      : 'Promo spesial Sangray Kopi & Culture otomatis berlaku saat checkout!';

    let expiresAt: string | null = null;
    if (promo.endsAt && promo.endsAt.getTime() > now.getTime()) {
      expiresAt = promo.endsAt.toISOString();
    } else if (promo.validUntil && /^\d{4}-\d{2}-\d{2}$/.test(promo.validUntil.trim())) {
      const parsedValidUntil = new Date(`${promo.validUntil.trim()}T23:59:59+07:00`);
      if (Number.isFinite(parsedValidUntil.getTime()) && parsedValidUntil.getTime() > now.getTime()) {
        expiresAt = parsedValidUntil.toISOString();
      }
    }
    try {
      await this.notificationsService.createAdminBroadcast(
        {
          category: 'promo',
          title: `Promo Baru: ${promo.name}`.slice(0, 140),
          body: promo.description?.trim() || fallbackBody,
          imageUrl: null,
          targetPath: '/promo',
          expiresAt,
          isPinned: false,
          sendPush: true,
        },
        adminUserId,
        { promotionId: promo.id },
      );
    } catch (err) {
      this.logger.warn(
        `Gagal mengirim broadcast notifikasi promo (${promo.id}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  async getActivePromotions() {
    const now = new Date();
    const rows = await this.db
      .select()
      .from(promotions)
      .where(
        and(
          eq(promotions.isActive, true),
          or(isNull(promotions.startsAt), lte(promotions.startsAt, now)),
          or(isNull(promotions.endsAt), sql`${promotions.endsAt} > ${now}`),
        ),
      )
      .orderBy(desc(promotions.createdAt));

    return rows
      .filter((p) => isPromoCurrentlyUsable(p, now))
      .map((p) => this.toPublicPromotionDto(p));
  }

  async evaluatePromotions(dto: EvaluatePromotionsDto, now = new Date()) {
    const allPromos = await this.db
      .select()
      .from(promotions)
      .orderBy(desc(promotions.createdAt));

    return evaluatePromotionsStacking(dto, allPromos, now);
  }

  async validatePromotion(dto: ValidatePromotionDto) {
    const code = normalizePromoCode(dto.code);
    const now = new Date();

    const [promo] = await this.db
      .select()
      .from(promotions)
      .where(
        and(
          sql`upper(${promotions.code}) = ${code}`,
          eq(promotions.isActive, true),
          or(isNull(promotions.startsAt), lte(promotions.startsAt, now)),
          or(isNull(promotions.endsAt), sql`${promotions.endsAt} > ${now}`),
        ),
      );

    if (!promo || isPromoExpiredByDate(promo.validUntil, now)) {
      throw new BadRequestException(`Kupon promo '${code}' tidak valid atau telah berakhir`);
    }

    if (!isPromoQuotaAvailable(promo)) {
      throw new BadRequestException(`Kuota penggunaan kupon '${code}' sudah habis`);
    }

    if (promo.poBatchId) {
      if (!dto.poBatchId || dto.poBatchId !== promo.poBatchId) {
        throw new BadRequestException(`Kupon '${code}' khusus untuk pesanan Pre-Order batch tertentu`);
      }
    }

    if (promo.discountType === 'free_delivery' && dto.deliveryType === 'pickup') {
      throw new BadRequestException(
        `Kupon '${code}' hanya berlaku untuk pesanan pengantaran (delivery)`,
      );
    }

    if (promo.applicableCourier && promo.applicableCourier !== 'all') {
      if (dto.deliveryType === 'pickup' || (dto.deliveryType && dto.deliveryType !== promo.applicableCourier)) {
        const courierLabel =
          promo.applicableCourier === 'cafe_courier'
            ? 'Kurir Kafe'
            : promo.applicableCourier || 'metode pengiriman tertentu';
        throw new BadRequestException(`Kupon '${code}' hanya berlaku untuk pengantaran via ${courierLabel}`);
      }
    }

    if (dto.subtotal < promo.minimumSubtotal) {
      throw new BadRequestException(
        `Kupon '${code}' memerlukan minimal belanja Rp ${promo.minimumSubtotal.toLocaleString('id-ID')}`,
      );
    }

    let productDiscount = 0n;
    let deliveryDiscount = 0n;

    if (promo.discountType === 'free_delivery') {
      deliveryDiscount = computePromoRawDiscount(promo, dto.deliveryFee);
    } else {
      productDiscount = computePromoRawDiscount(promo, dto.subtotal);
    }

    const totalDiscount = productDiscount + deliveryDiscount;

    return {
      valid: true,
      promotion: promo,
      discount: {
        productDiscount,
        deliveryDiscount,
        totalDiscount,
      },
    };
  }

  async listAdminPromotions() {
    return this.db.select().from(promotions).orderBy(desc(promotions.createdAt));
  }

  async createPromotion(dto: CreatePromotionDto, adminUserId?: string) {
    const [existing] = await this.db
      .select()
      .from(promotions)
      .where(sql`upper(${promotions.code}) = ${dto.code}`);

    if (existing) {
      throw new ConflictException(`Kode kupon '${dto.code}' sudah digunakan`);
    }

    const [created] = await this.db
      .insert(promotions)
      .values({
        name: dto.name,
        code: dto.code,
        description: dto.description ?? null,
        promoType: dto.promoType ?? 'voucher',
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        minimumSubtotal: dto.minimumSubtotal,
        maximumDiscount: dto.maximumDiscount ?? null,
        maximumDeliverySubsidy: dto.maximumDeliverySubsidy ?? null,
        deliveryScope: dto.deliveryScope ?? null,
        poBatchId: dto.poBatchId ?? null,
        applicableCourier: dto.applicableCourier ?? 'all',
        isAutoApply: dto.isAutoApply ?? false,
        isStackable: dto.isStackable ?? false,
        targetPaymentMethod: dto.targetPaymentMethod ?? null,
        countdownSeconds: dto.countdownSeconds ?? null,
        validUntil: dto.validUntil ?? null,
        terms: dto.terms ?? null,
        howToUse: dto.howToUse ?? null,
        usageLimit: dto.usageLimit ?? null,
        maxUsesPerCustomer: dto.maxUsesPerCustomer ?? null,
        startsAt: dto.startsAt ?? null,
        endsAt: dto.endsAt ?? null,
        isActive: dto.isActive ?? true,
      })
      .returning();

    await this.maybeBroadcastPromo(created, dto.sendNotification, adminUserId);
    return created;
  }

  async findAutoApplicablePromotion(
    params: AutoApplicablePromotionDto,
    now = new Date(),
  ) {
    const { dateStr: todayStr } = getLocalJakartaTime(now);
    const candidatePromos = await this.db
      .select()
      .from(promotions)
      .where(
        and(
          eq(promotions.isActive, true),
          eq(promotions.isAutoApply, true),
          or(isNull(promotions.startsAt), lte(promotions.startsAt, now)),
          or(isNull(promotions.endsAt), sql`${promotions.endsAt} > ${now}`),
          or(isNull(promotions.validUntil), sql`${promotions.validUntil} >= ${todayStr}`),
          or(isNull(promotions.usageLimit), sql`${promotions.usageCount} < ${promotions.usageLimit}`),
        ),
      )
      .orderBy(desc(promotions.discountValue));

    for (const promo of candidatePromos) {
      if (!isPromoCurrentlyUsable(promo, now)) continue;
      if (params.subtotal < promo.minimumSubtotal) continue;
      if (promo.poBatchId && (!params.poBatchId || params.poBatchId !== promo.poBatchId)) continue;
      if (
        promo.discountType === 'free_delivery' &&
        (params.deliveryType === 'pickup' || params.deliveryFee <= 0n)
      ) {
        continue;
      }
      if (promo.applicableCourier && promo.applicableCourier !== 'all') {
        if (!params.deliveryType || params.deliveryType !== promo.applicableCourier) continue;
      }

      let productDiscount = 0n;
      let deliveryDiscount = 0n;
      if (promo.discountType === 'free_delivery') {
        deliveryDiscount = computePromoRawDiscount(promo, params.deliveryFee);
      } else {
        productDiscount = computePromoRawDiscount(promo, params.subtotal);
      }

      if (productDiscount + deliveryDiscount <= 0n) continue;

      return {
        hasAutoPromo: true,
        promotion: promo,
        discount: {
          productDiscount,
          deliveryDiscount,
          totalDiscount: productDiscount + deliveryDiscount,
        },
      };
    }

    return { hasAutoPromo: false, promotion: null, discount: null };
  }

  async updatePromotion(id: string, dto: UpdatePromotionDto, adminUserId?: string) {
    const [existing] = await this.db
      .select()
      .from(promotions)
      .where(eq(promotions.id, id));

    if (!existing) {
      throw new NotFoundException(`Kupon promo dengan ID '${id}' tidak ditemukan`);
    }

    if (
      dto.usageLimit !== undefined &&
      dto.usageLimit !== null &&
      dto.usageLimit < existing.usageCount
    ) {
      throw new BadRequestException(
        `usageLimit (${dto.usageLimit}) tidak boleh lebih kecil dari jumlah penggunaan saat ini (${existing.usageCount})`,
      );
    }

    const effectiveDiscountType = dto.discountType ?? existing.discountType;
    const effectiveDiscountValue = dto.discountValue ?? existing.discountValue;
    if (
      effectiveDiscountType === 'percentage' &&
      (effectiveDiscountValue < 1n || effectiveDiscountValue > 100n)
    ) {
      throw new BadRequestException('Diskon persentase harus berada di rentang 1 sampai 100');
    }

    const effectiveStartsAt = dto.startsAt !== undefined ? dto.startsAt : existing.startsAt;
    const effectiveEndsAt = dto.endsAt !== undefined ? dto.endsAt : existing.endsAt;
    const effectiveValidUntil = dto.validUntil !== undefined ? dto.validUntil : existing.validUntil;

    if (effectiveStartsAt && effectiveEndsAt && effectiveEndsAt <= effectiveStartsAt) {
      throw new BadRequestException('endsAt harus lebih besar dari startsAt');
    }

    if (effectiveStartsAt && effectiveValidUntil) {
      const { dateStr: startsDateStr } = getLocalJakartaTime(effectiveStartsAt);
      if (effectiveValidUntil < startsDateStr) {
        throw new BadRequestException(
          'validUntil harus sama dengan atau setelah tanggal startsAt',
        );
      }
    }

    if (dto.code && dto.code !== existing.code) {
      const [duplicate] = await this.db
        .select()
        .from(promotions)
        .where(and(sql`upper(${promotions.code}) = ${dto.code.toUpperCase()}`, ne(promotions.id, id)));
      if (duplicate) {
        throw new ConflictException(`Kode kupon '${dto.code}' sudah digunakan`);
      }
    }

    const { sendNotification, ...updateFields } = dto;
    const [updated] = await this.db
      .update(promotions)
      .set({
        ...updateFields,
        updatedAt: new Date(),
      })
      .where(eq(promotions.id, id))
      .returning();

    await this.maybeBroadcastPromo(updated, sendNotification, adminUserId);
    return updated;
  }

  async deletePromotion(id: string) {
    const [existing] = await this.db
      .select()
      .from(promotions)
      .where(eq(promotions.id, id));

    if (!existing) {
      throw new NotFoundException(`Kupon promo dengan ID '${id}' tidak ditemukan`);
    }

    const [used] = await this.db
      .select({ id: orderDiscounts.id })
      .from(orderDiscounts)
      .where(eq(orderDiscounts.promotionId, id))
      .limit(1);

    const archivePromo = async () => {
      await this.db
        .update(promotions)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(promotions.id, id));
      return {
        success: true,
        deleted: false,
        archived: true,
        message: `Promo '${existing.name}' sudah pernah digunakan pada pesanan, sehingga dinonaktifkan/diarsipkan agar riwayat transaksi tetap utuh`,
      };
    };

    if (used) {
      return archivePromo();
    }

    try {
      await this.db.delete(promotions).where(eq(promotions.id, id));
      return {
        success: true,
        deleted: true,
        archived: false,
        message: `Kupon promo '${existing.code ?? existing.name}' berhasil dihapus`,
      };
    } catch (err) {
      const cause = (err as { cause?: { code?: string }; code?: string })?.cause ?? err;
      if ((cause as { code?: string })?.code === '23503') {
        return archivePromo();
      }
      throw err;
    }
  }
}
