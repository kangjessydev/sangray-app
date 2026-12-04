import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  MessageEvent,
  Module,
  NotFoundException,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Sse,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { createHash } from 'node:crypto';
import type { Observable } from 'rxjs';
import { ZodValidationPipe } from '../../common/http.common';
import { DatabaseModule } from '../../database/database.module';
import {
  AdminAuthGuard,
  AuthModule,
  Roles,
  RolesGuard,
} from '../auth/auth.module';
import { OperationsModule } from '../operations/operations.module';
import { PricingModule } from '../pricing/pricing.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  CheckoutDto,
  checkoutSchema,
  CreateOrderReviewDto,
  createOrderReviewSchema,
  ListAdminReviewsQueryDto,
  listAdminReviewsQuerySchema,
  SubmitPaymentProofDto,
  submitPaymentProofSchema,
  UpdateOrderStatusDto,
  updateOrderStatusSchema,
} from './orders.dto';
import { OrderEventsService } from './orders.events';
import { OrdersRepository } from './orders.repository';

@Controller()
export class PublicOrdersController {
  constructor(
    private readonly ordersRepo: OrdersRepository,
    private readonly orderEvents: OrderEventsService,
  ) {}

  @Post('checkout')
  @Throttle({ default: { ttl: 60000, limit: 15 } })
  @HttpCode(HttpStatus.CREATED)
  async checkout(
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(checkoutSchema)) body: CheckoutDto,
  ) {
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new BadRequestException('Header Idempotency-Key wajib disertakan saat membuat pesanan');
    }

    const cleanKey = idempotencyKey.trim();
    if (cleanKey.length > 100) {
      throw new BadRequestException('Header Idempotency-Key maksimal 100 karakter');
    }
    const requestHash = createHash('sha256').update(JSON.stringify(body)).digest('hex');

    const replay = await this.ordersRepo.checkIdempotencyReplay(cleanKey, requestHash);
    if (replay) {
      return replay;
    }

    return this.ordersRepo.createGuestOrder(body, cleanKey, requestHash);
  }

  @Get('orders/rating-summary')
  getRatingSummary() {
    return this.ordersRepo.getRatingSummary();
  }

  @Post('orders/:orderNumber/review')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @HttpCode(HttpStatus.CREATED)
  createOrderReview(
    @Param('orderNumber') orderNumber: string,
    @Body(new ZodValidationPipe(createOrderReviewSchema)) dto: CreateOrderReviewDto,
    @Query('token') token?: string,
  ) {
    return this.ordersRepo.createOrderReview(orderNumber, dto, token);
  }

  @Get('orders/:orderNumber/review')
  getOrderReview(
    @Param('orderNumber') orderNumber: string,
    @Query('token') token?: string,
  ) {
    return this.ordersRepo.getOrderReview(orderNumber, token);
  }

  @Post('orders/:orderNumber/payment-proof')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @HttpCode(HttpStatus.OK)
  submitPaymentProof(
    @Param('orderNumber') orderNumber: string,
    @Body(new ZodValidationPipe(submitPaymentProofSchema)) dto: SubmitPaymentProofDto,
    @Query('token') token?: string,
  ) {
    return this.ordersRepo.submitPaymentProof(orderNumber, dto, token);
  }

  @Get('orders/delivery-pass/:token')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  getPublicDeliveryPass(@Param('token') token: string) {
    return this.ordersRepo.getPublicDeliveryPass(token);
  }

  @Get('orders/:orderNumber')
  async trackOrder(
    @Param('orderNumber') orderNumber: string,
    @Query('token') token: string | undefined,
  ) {
    if (!token || token.trim().length === 0) {
      throw new UnauthorizedException('Token pelacakan pesanan wajib disertakan');
    }

    return this.ordersRepo.findOrderByNumberWithToken(orderNumber, token);
  }

  @Sse('orders/:orderNumber/stream')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  async streamOrder(
    @Param('orderNumber') orderNumber: string,
    @Query('token') token: string | undefined,
  ): Promise<Observable<MessageEvent>> {
    if (!token || token.trim().length === 0) {
      throw new UnauthorizedException('Token pelacakan pesanan wajib disertakan');
    }

    const order = await this.ordersRepo.findOrderByNumberWithToken(orderNumber, token);
    return this.orderEvents.streamOrder(order.orderNumber);
  }
}

@Controller('admin/orders')
@UseGuards(AdminAuthGuard, RolesGuard)
export class AdminOrdersController {
  constructor(
    private readonly ordersRepo: OrdersRepository,
    @Optional() private readonly orderEvents?: OrderEventsService,
  ) {}

  @Sse('stream')
  @Roles('owner', 'courier')
  streamAdminOrders(): Observable<MessageEvent> {
    if (!this.orderEvents) {
      throw new NotFoundException('Stream pesanan staf tidak tersedia');
    }
    return this.orderEvents.streamAdminOrders();
  }

  @Get()
  @Roles('owner', 'courier')
  listOrders(
    @Req() req: { user?: { id: string; role?: string } },
    @Query('status') status?: string,
  ) {
    return this.ordersRepo.listAdminOrders(status, {
      id: req.user?.id,
      role: req.user?.role,
    });
  }

  @Get('rating-summary')
  @Roles('owner')
  getAdminRatingSummary() {
    return this.ordersRepo.getRatingSummary();
  }

  @Get('reviews')
  @Roles('owner')
  listReviews(
    @Query(new ZodValidationPipe(listAdminReviewsQuerySchema))
    query: ListAdminReviewsQueryDto,
  ) {
    return this.ordersRepo.listAdminReviews(query);
  }

  @Delete(':id/review')
  @Roles('owner')
  @HttpCode(HttpStatus.OK)
  deleteReview(@Param('id', ParseUUIDPipe) id: string) {
    return this.ordersRepo.deleteOrderReview(id);
  }

  @Post(':id/gosend-link')
  @Roles('owner')
  @HttpCode(HttpStatus.OK)
  createGoSendDeliveryPassLink(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    const actor = req?.adminUser ?? req?.user;
    console.log(
      `[AUDIT] POST /admin/orders/${id}/gosend-link by adminUserId=${actor?.id ?? 'unknown'} role=${actor?.role ?? 'unknown'}`,
    );
    return this.ordersRepo.createDeliveryPassLink(id);
  }

  @Get(':id')
  @Roles('owner', 'courier')
  async getOrderDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user?: { id: string; role?: string } },
  ) {
    const order = await this.ordersRepo.findOrderById(id, {
      id: req.user?.id,
      role: req.user?.role,
    });
    if (!order) {
      throw new NotFoundException(`Pesanan dengan ID '${id}' tidak ditemukan`);
    }
    return order;
  }

  @Patch(':id/status')
  @Roles('owner', 'courier')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateOrderStatusSchema)) dto: UpdateOrderStatusDto,
    @Req() req: { user?: { id: string; role?: string } },
  ) {
    return this.ordersRepo.updateOrderStatus(id, dto, {
      id: req.user?.id,
      role: req.user?.role,
    });
  }
}

@Module({
  imports: [DatabaseModule, AuthModule, PricingModule, OperationsModule, NotificationsModule],
  controllers: [PublicOrdersController, AdminOrdersController],
  providers: [OrdersRepository, OrderEventsService],
  exports: [OrdersRepository, OrderEventsService],
})
export class OrdersModule {}
