import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  OnModuleInit,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { Throttle } from '@nestjs/throttler';
import { ZodValidationPipe } from '../../common/http.common';
import { DatabaseModule, DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import {
  appSettings,
  orders,
  orderStatusHistories,
  payments,
} from '../../database/schema';
import { AdminAuthGuard, AuthModule, Roles, RolesGuard } from '../auth/auth.module';
import {
  DEFAULT_BANK_TRANSFER_INSTRUCTION,
  DEFAULT_PAYMENT_CHANNELS,
  DEFAULT_QRIS_INSTRUCTION,
  DEFAULT_QRIS_MERCHANT_NAME,
  isValidSafeImageUrl,
  normalizePaymentChannelSettings,
} from '../operations/operations.dto';
import { OrderEventsService } from '../orders/orders.events';
import { OrdersModule } from '../orders/orders.module';
import { OrdersRepository } from '../orders/orders.repository';
import {
  ConfirmPaymentDto,
  confirmPaymentSchema,
  UpdatePaymentSettingsDto,
  updatePaymentSettingsSchema,
} from './payments.dto';
import {
  CreatePaymentMethodDto,
  createPaymentMethodSchema,
  ReorderPaymentMethodsDto,
  reorderPaymentMethodsSchema,
  UpdatePaymentMethodDto,
  updatePaymentMethodSchema,
} from './payment-methods.dto';
import { PaymentMethodsService } from './payment-methods.service';

@Injectable()
export class PaymentsService implements OnModuleInit {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    private readonly ordersRepo: OrdersRepository,
    @Optional() private readonly orderEvents?: OrderEventsService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.DISABLE_AUTO_SEED === 'true') {
      return;
    }
    const [existing] = await this.db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, 'payment_settings'));

    if (!existing) {
      this.logger.log("Inisialisasi pengaturan pembayaran kanonis di tabel app_settings...");
      await this.db
        .insert(appSettings)
        .values({
          key: 'payment_settings',
          value: { ...DEFAULT_PAYMENT_CHANNELS },
          valueType: 'json',
        })
        .onConflictDoNothing({ target: appSettings.key });
    }
  }

  async getSettings() {
    const [row] = await this.db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, 'payment_settings'));

    const raw = (row?.value as Record<string, unknown> | undefined) ?? null;
    const canonical = normalizePaymentChannelSettings(raw);

    const rawBankObj = raw?.bankTransfer as Record<string, unknown> | undefined;
    const rawQrisObj = raw?.gopayQris as Record<string, unknown> | undefined;

    const bankInstruction =
      typeof rawBankObj?.instruction === 'string' && rawBankObj.instruction.trim().length > 0
        ? rawBankObj.instruction.trim()
        : DEFAULT_BANK_TRANSFER_INSTRUCTION;

    const qrisMerchantName =
      typeof rawQrisObj?.merchantName === 'string' && rawQrisObj.merchantName.trim().length > 0
        ? rawQrisObj.merchantName.trim()
        : DEFAULT_QRIS_MERCHANT_NAME;

    const qrisInstruction =
      typeof rawQrisObj?.instruction === 'string' && rawQrisObj.instruction.trim().length > 0
        ? rawQrisObj.instruction.trim()
        : DEFAULT_QRIS_INSTRUCTION;

    return {
      ...canonical,
      bankTransfer: {
        bankName: canonical.bankName,
        accountNumber: canonical.bankAccountNumber,
        accountHolder: canonical.bankAccountHolder,
        instruction: bankInstruction,
      },
      gopayQris: {
        merchantName: qrisMerchantName,
        qrisImageUrl: canonical.qrisImageUrl,
        instruction: qrisInstruction,
      },
    };
  }

  async getPaymentChannels() {
    const [row] = await this.db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, 'payment_settings'));

    const normalized = normalizePaymentChannelSettings(
      (row?.value as Record<string, unknown> | undefined) ?? null,
    );

    const channels = [
      {
        code: 'gopay_qris',
        name: 'QRIS / GoPay',
        type: 'online',
        enabled: normalized.qrisEnabled,
        details: normalized.qrisEnabled
          ? {
              qrisImageUrl: normalized.qrisImageUrl,
            }
          : null,
      },
      {
        code: 'bank_transfer',
        name: 'Transfer Bank',
        type: 'online',
        enabled: normalized.bankTransferEnabled,
        details: normalized.bankTransferEnabled
          ? {
              bankName: normalized.bankName,
              accountNumber: normalized.bankAccountNumber,
              accountHolder: normalized.bankAccountHolder,
            }
          : null,
      },
      {
        code: 'cash',
        name: 'Bayar di Tempat (COD / Tunai)',
        type: 'cash',
        enabled: normalized.codEnabled,
        details: null,
      },
    ];

    return {
      ...normalized,
      qrisImageUrl: normalized.qrisEnabled ? normalized.qrisImageUrl : '',
      bankName: normalized.bankTransferEnabled ? normalized.bankName : '',
      bankAccountNumber: normalized.bankTransferEnabled ? normalized.bankAccountNumber : '',
      bankAccountHolder: normalized.bankTransferEnabled ? normalized.bankAccountHolder : '',
      channels,
      activeChannels: channels.filter((c) => c.enabled),
    };
  }

  async updateSettings(dto: UpdatePaymentSettingsDto) {
    const rawQrisUrl = dto.gopayQris.qrisImageUrl ?? '';
    if (rawQrisUrl !== '' && !isValidSafeImageUrl(rawQrisUrl)) {
      throw new BadRequestException(
        'URL gambar QRIS harus berupa path relatif aman (/...), https://..., atau Base64 PNG/JPEG/WebP yang valid (maks 2 MB)',
      );
    }

    const [existingRow] = await this.db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, 'payment_settings'));

    const existing = normalizePaymentChannelSettings(
      (existingRow?.value as Record<string, unknown> | undefined) ?? null,
    );

    // Simpan selalu dalam skema kanonis tunggal sambil mempertahankan toggle channel yang ada
    const canonicalValue = normalizePaymentChannelSettings({
      ...existing,
      bankName: dto.bankTransfer.bankName,
      bankAccountNumber: dto.bankTransfer.accountNumber,
      bankAccountHolder: dto.bankTransfer.accountHolder,
      qrisImageUrl: rawQrisUrl === '' ? null : rawQrisUrl,
    });

    await this.db
      .insert(appSettings)
      .values({
        key: 'payment_settings',
        value: canonicalValue,
        valueType: 'json',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: {
          value: canonicalValue,
          valueType: 'json',
          updatedAt: new Date(),
        },
      });

    return this.getSettings();
  }

  async getInstructions(orderNumber: string, token: string) {
    const order = await this.ordersRepo.findOrderByNumberWithToken(orderNumber, token);
    const snapshot = (order.paymentMethodSnapshot ?? null) as {
      code?: string;
      name?: string;
      description?: string | null;
      archetype?: string;
      config?: Record<string, unknown>;
    } | null;

    let details: Record<string, unknown> = {};

    if (snapshot && snapshot.archetype) {
      const cfg = (snapshot.config ?? {}) as Record<string, unknown>;
      const methodDescription =
        typeof snapshot.description === 'string' && snapshot.description.trim().length > 0
          ? snapshot.description.trim()
          : null;
      const logoUrl =
        typeof cfg.logoUrl === 'string' && cfg.logoUrl.trim().length > 0
          ? cfg.logoUrl.trim()
          : null;
      if (snapshot.archetype === 'account_transfer') {
        const providerName = String(cfg.providerName ?? '');
        const accountNumber = String(cfg.accountNumber ?? '');
        const accountHolder = String(cfg.accountHolder ?? '');
        details = {
          type: order.paymentMethodCodeSnapshot,
          archetype: 'account_transfer',
          methodName: snapshot.name ?? order.paymentMethodCodeSnapshot,
          methodDescription,
          logoUrl,
          providerName,
          bankName: providerName,
          accountNumber,
          accountHolder,
          accountName: accountHolder,
          instruction: String(cfg.instruction ?? DEFAULT_BANK_TRANSFER_INSTRUCTION),
        };
      } else if (snapshot.archetype === 'qr_image') {
        const merchantName = String(cfg.merchantName ?? DEFAULT_QRIS_MERCHANT_NAME);
        details = {
          type: order.paymentMethodCodeSnapshot,
          archetype: 'qr_image',
          methodName: snapshot.name ?? order.paymentMethodCodeSnapshot,
          methodDescription,
          logoUrl,
          merchantName,
          qrisMerchantName: merchantName,
          qrisImageUrl: typeof cfg.qrImageUrl === 'string' && cfg.qrImageUrl.length > 0 ? cfg.qrImageUrl : null,
          instruction: String(cfg.instruction ?? DEFAULT_QRIS_INSTRUCTION),
        };
      } else {
        details = {
          type: order.paymentMethodCodeSnapshot,
          archetype: 'pay_on_fulfillment',
          methodName: snapshot.name ?? order.paymentMethodCodeSnapshot,
          methodDescription,
          logoUrl,
          instruction: String(
            cfg.instruction ??
              (order.orderType === 'pickup'
                ? 'Silakan lakukan pembayaran tunai di kasir kafe saat mengambil pesanan.'
                : 'Siapkan uang pas saat pesanan diantarkan oleh kurir kafe.'),
          ),
        };
      }
    } else {
      // Fallback aman untuk order historis sebelum ADR-013 (payment_method_snapshot = null)
      const settings = await this.getSettings();
      if (order.paymentMethodCodeSnapshot === 'bank_transfer') {
        details = {
          type: 'bank_transfer',
          archetype: 'account_transfer',
          bankName: settings.bankName,
          accountNumber: settings.bankAccountNumber,
          accountHolder: settings.bankAccountHolder,
          accountName: settings.bankAccountHolder,
          instruction: settings.bankTransfer.instruction,
        };
      } else if (order.paymentMethodCodeSnapshot === 'gopay_qris') {
        details = {
          type: 'gopay_qris',
          archetype: 'qr_image',
          merchantName: settings.gopayQris.merchantName,
          qrisMerchantName: settings.gopayQris.merchantName,
          qrisImageUrl: settings.qrisImageUrl,
          instruction: settings.gopayQris.instruction,
        };
      } else {
        details = {
          type: 'cash',
          archetype: 'pay_on_fulfillment',
          instruction:
            order.orderType === 'pickup'
              ? 'Silakan lakukan pembayaran tunai di kasir kafe saat mengambil pesanan.'
              : 'Siapkan uang pas saat pesanan diantarkan oleh kurir kafe.',
        };
      }
    }

    return {
      orderNumber: order.orderNumber,
      orderType: order.orderType,
      totalAmount: order.totalAmount,
      paymentStatus: order.paymentStatus,
      paymentMethodCode: order.paymentMethodCodeSnapshot,
      paymentMethodSnapshot: snapshot,
      instructions: details,
    };
  }

  async confirmPayment(orderId: string, dto: ConfirmPaymentDto, adminUserId?: string) {
    const now = new Date();
    const reference = dto.transactionReference || `MANUAL-${Date.now()}-${orderId.slice(0, 8)}`;

    let txResult: { expired: boolean; orderNumber?: string };
    try {
      txResult = await this.db.transaction(async (tx) => {
        // Row-level lock untuk mencegah race condition double-confirm (F-C11)
        const [order] = await tx
          .select()
          .from(orders)
          .where(eq(orders.id, orderId))
          .for('update');

        if (!order) {
          throw new NotFoundException(`Pesanan dengan ID '${orderId}' tidak ditemukan`);
        }

        if (order.status === 'cancelled') {
          throw new ConflictException(
            'Pesanan yang sudah dibatalkan (cancelled) tidak dapat dikonfirmasi pembayarannya',
          );
        }

        if (
          order.paymentStatus === 'paid' ||
          order.paymentStatus === 'refunded' ||
          order.paymentStatus === 'partially_refunded'
        ) {
          throw new ConflictException(
            `Pesanan ini sudah berstatus pembayaran '${order.paymentStatus}'`,
          );
        }

        // Lazy expiration jika melewati batas waktu pembayaran (F-H12), kecuali bukti bayar sudah dikirim
        if (
          order.status === 'awaiting_payment' &&
          order.paymentSubmittedAt === null &&
          !order.paymentProofUrl &&
          order.paymentExpiresAt !== null &&
          order.paymentExpiresAt.getTime() < now.getTime()
        ) {
          await this.ordersRepo.expireOrderInTx(tx, order, now);
          return { expired: true, orderNumber: order.orderNumber };
        }

        if (order.totalAmount > 0n) {
          const [existingPaid] = await tx
            .select({ id: payments.id })
            .from(payments)
            .where(
              and(
                eq(payments.orderId, order.id),
                inArray(payments.status, ['paid', 'partially_refunded', 'refunded']),
              ),
            )
            .limit(1);

          if (existingPaid) {
            throw new ConflictException('Pembayaran lunas untuk pesanan ini sudah tercatat');
          }

          // 1. Update baris pending/processing dari checkout menjadi paid (atau insert baru jika belum ada), dilindungi partial unique index payments_order_paid_uq
          const [pendingPayment] = await tx
            .select({ id: payments.id })
            .from(payments)
            .where(
              and(
                eq(payments.orderId, order.id),
                inArray(payments.status, ['pending', 'processing']),
              ),
            )
            .limit(1);

          const paidPayload = {
            transactionReference: reference,
            amount: order.totalAmount,
            status: 'paid' as const,
            paidAt: now,
            updatedAt: now,
            gatewayResponse: {
              confirmedBy: adminUserId ?? 'admin',
              note: dto.note ?? 'Konfirmasi manual oleh admin',
            },
          };

          if (pendingPayment) {
            await tx
              .update(payments)
              .set(paidPayload)
              .where(eq(payments.id, pendingPayment.id));
          } else {
            await tx.insert(payments).values({
              orderId: order.id,
              paymentMethodId: order.paymentMethodId,
              ...paidPayload,
            });
          }
        }

        // 2. Update status order & paymentStatus
        const newStatus =
          order.status === 'placed' || order.status === 'awaiting_payment'
            ? 'confirmed'
            : order.status;
        await tx
          .update(orders)
          .set({
            paymentStatus: 'paid',
            status: newStatus,
            confirmedAt: order.confirmedAt ?? now,
            updatedAt: now,
          })
          .where(eq(orders.id, order.id));

        // 3. Catat riwayat status pesanan
        await tx.insert(orderStatusHistories).values({
          orderId: order.id,
          adminUserId: adminUserId ?? null,
          actorType: 'admin',
          oldStatus: order.status,
          newStatus,
          note: dto.note ?? 'Pembayaran berhasil dikonfirmasi secara manual oleh admin',
        });

        return { expired: false };
      });
    } catch (err: unknown) {
      const pgCode =
        (err as { code?: string; cause?: { code?: string } })?.code ??
        (err as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23505') {
        throw new ConflictException(
          'Pembayaran lunas atau referensi transaksi untuk pesanan ini sudah tercatat',
        );
      }
      throw err;
    }

    if (txResult.expired) {
      if (txResult.orderNumber) {
        this.orderEvents?.emitOrderUpdated(txResult.orderNumber, {
          status: 'cancelled',
          paymentStatus: 'expired',
        });
      }
      throw new ConflictException(
        'Batas waktu pembayaran telah berakhir. Pesanan dibatalkan secara otomatis (payment_expired).',
      );
    }

    const updated = await this.ordersRepo.findOrderById(orderId);
    if (updated?.orderNumber) {
      this.orderEvents?.emitOrderUpdated(updated.orderNumber, {
        status: updated.status,
        paymentStatus: updated.paymentStatus,
      });
    }
    return updated;
  }
}

@Controller('payments')
export class PublicPaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('channels')
  getPaymentChannels() {
    return this.paymentsService.getPaymentChannels();
  }

  @Get('instructions/:orderNumber')
  @Throttle({ default: { ttl: 60000, limit: 15 } })
  async getInstructions(
    @Param('orderNumber') orderNumber: string,
    @Query('token') token: string | undefined,
  ) {
    if (!token || token.trim().length === 0) {
      throw new UnauthorizedException('Token pelacakan pesanan wajib disertakan');
    }
    return this.paymentsService.getInstructions(orderNumber, token);
  }
}

@Controller('admin/payments')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('owner', 'manager', 'staff')
export class AdminPaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('settings')
  getSettings() {
    return this.paymentsService.getSettings();
  }

  @Put('settings')
  @Roles('owner', 'manager')
  updateSettings(
    @Body(new ZodValidationPipe(updatePaymentSettingsSchema)) dto: UpdatePaymentSettingsDto,
  ) {
    return this.paymentsService.updateSettings(dto);
  }

  @Post(':orderId/confirm')
  @HttpCode(HttpStatus.OK)
  confirmPayment(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body(new ZodValidationPipe(confirmPaymentSchema)) dto: ConfirmPaymentDto,
    @Req() req: { user?: { id: string } },
  ) {
    return this.paymentsService.confirmPayment(orderId, dto, req.user?.id);
  }
}

@Controller('payment-methods')
export class PublicPaymentMethodsController {
  constructor(private readonly paymentMethodsService: PaymentMethodsService) {}

  @Get()
  listActive(
    @Query('orderType') orderType?: string,
    @Query('shippingCode') shippingCode?: string,
  ) {
    return this.paymentMethodsService.listPublic({ orderType, shippingCode });
  }
}

@Controller('admin/payment-methods')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('owner', 'manager')
export class AdminPaymentMethodsController {
  constructor(private readonly paymentMethodsService: PaymentMethodsService) {}

  @Get()
  @Roles('owner', 'manager', 'staff')
  listAll() {
    return this.paymentMethodsService.listAdmin();
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body(new ZodValidationPipe(createPaymentMethodSchema))
    body: CreatePaymentMethodDto,
  ) {
    return this.paymentMethodsService.create(body);
  }

  // WAJIB dideklarasikan SEBELUM :id agar 'reorder' tidak tertangkap oleh ParseUUIDPipe
  @Patch('reorder')
  reorder(
    @Body(new ZodValidationPipe(reorderPaymentMethodsSchema))
    body: ReorderPaymentMethodsDto,
  ) {
    return this.paymentMethodsService.reorder(body);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updatePaymentMethodSchema))
    body: UpdatePaymentMethodDto,
  ) {
    return this.paymentMethodsService.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.paymentMethodsService.removeOrArchive(id);
  }
}

@Module({
  imports: [DatabaseModule, AuthModule, OrdersModule],
  controllers: [
    PublicPaymentsController,
    AdminPaymentsController,
    PublicPaymentMethodsController,
    AdminPaymentMethodsController,
  ],
  providers: [PaymentsService, PaymentMethodsService],
  exports: [PaymentsService, PaymentMethodsService],
})
export class PaymentsModule {}
