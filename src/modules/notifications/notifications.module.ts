import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ZodValidationPipe } from '../../common/http.common';
import { DatabaseModule } from '../../database/database.module';
import {
  AdminAuthGuard,
  AdminProfile,
  AuthModule,
  ExecutionContextUser,
  Roles,
  RolesGuard,
} from '../auth/auth.module';
import {
  BroadcastNotificationDto,
  broadcastNotificationSchema,
  GuestOrderNotificationsDto,
  guestOrderNotificationsSchema,
  PushSubscribeDto,
  pushSubscribeSchema,
  PushUnsubscribeDto,
  pushUnsubscribeSchema,
  UpdateBroadcastDto,
  updateBroadcastSchema,
} from './notifications.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class PublicNotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('public')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  listPublic(
    @Query('since') since?: string,
    @Query('category') category?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationsService.listPublicNotifications({
      since,
      category,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('guest-orders')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @HttpCode(HttpStatus.OK)
  listGuestOrders(
    @Body(new ZodValidationPipe(guestOrderNotificationsSchema))
    body: GuestOrderNotificationsDto,
  ) {
    return this.notificationsService.listGuestOrderNotifications(body);
  }

  @Get('vapid-public-key')
  getVapidPublicKey() {
    return this.notificationsService.getVapidPublicKey();
  }

  @Post('push/subscribe')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @HttpCode(HttpStatus.OK)
  subscribeGuest(
    @Body(new ZodValidationPipe(pushSubscribeSchema)) body: PushSubscribeDto,
  ) {
    return this.notificationsService.subscribePush({
      subscriberType: 'guest',
      dto: body,
    });
  }

  @Post('push/unsubscribe')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @HttpCode(HttpStatus.OK)
  unsubscribeGuest(
    @Body(new ZodValidationPipe(pushUnsubscribeSchema)) body: PushUnsubscribeDto,
  ) {
    return this.notificationsService.unsubscribePush({
      endpoint: body.endpoint,
      subscriberType: 'guest',
    });
  }
}

@Controller('admin/notifications')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('owner', 'courier')
export class AdminNotificationsController {
  private readonly logger = new Logger(AdminNotificationsController.name);

  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  listForStaff(
    @Req() req: { user?: { id: string; role: string } },
    @Query('limit') limit?: string,
  ) {
    return this.notificationsService.listStaffNotifications(
      req.user?.role ?? 'courier',
      limit ? Number(limit) : 50,
    );
  }

  @Patch('read-all')
  markAllRead(@Req() req: { user?: { id: string; role: string } }) {
    return this.notificationsService.markAllStaffNotificationsRead(
      req.user?.role ?? 'courier',
    );
  }

  @Patch(':id/read')
  markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user?: { id: string; role: string } },
  ) {
    return this.notificationsService.markStaffNotificationRead(
      id,
      req.user?.role ?? 'courier',
    );
  }

  @Get('broadcasts')
  @Roles('owner')
  listBroadcasts(@Query('limit') limit?: string) {
    return this.notificationsService.listAdminBroadcasts(
      limit ? Number(limit) : 30,
    );
  }

  @Post('broadcast')
  @HttpCode(HttpStatus.CREATED)
  @Roles('owner')
  async createBroadcast(
    @Body(new ZodValidationPipe(broadcastNotificationSchema))
    body: BroadcastNotificationDto,
    @ExecutionContextUser() actor?: AdminProfile,
    @Req() req?: { adminUser?: AdminProfile; user?: AdminProfile },
  ) {
    const resolved =
      actor && typeof actor === 'object' && 'id' in actor
        ? actor
        : (req?.adminUser ?? req?.user ?? (actor as unknown as { adminUser?: AdminProfile; user?: AdminProfile })?.adminUser ?? (actor as unknown as { user?: AdminProfile })?.user);
    const res = await this.notificationsService.createAdminBroadcast(body, resolved?.id);
    this.logger.log(
      `[AUDIT] notification_broadcast target=${res.notification.id} adminUserId=${resolved?.id ?? 'unknown'} role=${resolved?.role ?? 'unknown'}`,
    );
    return res;
  }

  @Patch('broadcasts/:id')
  @Roles('owner')
  async updateBroadcast(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateBroadcastSchema)) body: UpdateBroadcastDto,
    @ExecutionContextUser() actor?: AdminProfile,
    @Req() req?: { adminUser?: AdminProfile; user?: AdminProfile },
  ) {
    const resolved =
      actor && typeof actor === 'object' && 'id' in actor
        ? actor
        : (req?.adminUser ?? req?.user);
    const updated = await this.notificationsService.updateAdminBroadcast(id, body);
    this.logger.log(
      `[AUDIT] notification_broadcast_update target=${id} adminUserId=${resolved?.id ?? 'unknown'} role=${resolved?.role ?? 'unknown'}`,
    );
    return updated;
  }

  @Delete('broadcasts/:id')
  @Roles('owner')
  async deleteBroadcast(
    @Param('id', ParseUUIDPipe) id: string,
    @ExecutionContextUser() actor?: AdminProfile,
    @Req() req?: { adminUser?: AdminProfile; user?: AdminProfile },
  ) {
    const resolved =
      actor && typeof actor === 'object' && 'id' in actor
        ? actor
        : (req?.adminUser ?? req?.user);
    const res = await this.notificationsService.deleteAdminBroadcast(id);
    this.logger.log(
      `[AUDIT] notification_broadcast_delete target=${id} adminUserId=${resolved?.id ?? 'unknown'} role=${resolved?.role ?? 'unknown'}`,
    );
    return res;
  }

  @Post('push/subscribe')
  @HttpCode(HttpStatus.OK)
  subscribeStaff(
    @Body(new ZodValidationPipe(pushSubscribeSchema)) body: PushSubscribeDto,
    @Req() req: { user?: { id: string; role: string } },
  ) {
    const subscriberType = req.user?.role === 'courier' ? 'courier' : 'admin';
    return this.notificationsService.subscribePush({
      subscriberType,
      adminUserId: req.user?.id,
      dto: body,
    });
  }

  @Post('push/unsubscribe')
  @HttpCode(HttpStatus.OK)
  unsubscribeStaff(
    @Body(new ZodValidationPipe(pushUnsubscribeSchema)) body: PushUnsubscribeDto,
    @Req() req: { user?: { id: string; role: string } },
  ) {
    const subscriberType = req.user?.role === 'courier' ? 'courier' : 'admin';
    return this.notificationsService.unsubscribePush({
      endpoint: body.endpoint,
      subscriberType,
      adminUserId: req.user?.id,
    });
  }
}

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [PublicNotificationsController, AdminNotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
