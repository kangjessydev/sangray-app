import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ZodValidationPipe } from '../../common/http.common';
import { DatabaseModule } from '../../database/database.module';
import { AdminAuthGuard, AuthModule, Roles, RolesGuard } from '../auth/auth.module';
import {
  BroadcastNotificationDto,
  broadcastNotificationSchema,
  GuestOrderNotificationsDto,
  guestOrderNotificationsSchema,
  PushSubscribeDto,
  pushSubscribeSchema,
  PushUnsubscribeDto,
  pushUnsubscribeSchema,
} from './notifications.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class PublicNotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('public')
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
@Roles('owner', 'manager', 'staff', 'courier')
export class AdminNotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  listForStaff(
    @Req() req: { user?: { id: string; role: string } },
    @Query('limit') limit?: string,
  ) {
    return this.notificationsService.listStaffNotifications(
      req.user?.role ?? 'staff',
      limit ? Number(limit) : 50,
    );
  }

  @Patch('read-all')
  markAllRead(@Req() req: { user?: { id: string; role: string } }) {
    return this.notificationsService.markAllStaffNotificationsRead(
      req.user?.role ?? 'staff',
    );
  }

  @Patch(':id/read')
  markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user?: { id: string; role: string } },
  ) {
    return this.notificationsService.markStaffNotificationRead(
      id,
      req.user?.role ?? 'staff',
    );
  }

  @Get('broadcasts')
  @Roles('owner', 'manager', 'staff')
  listBroadcasts(@Query('limit') limit?: string) {
    return this.notificationsService.listAdminBroadcasts(
      limit ? Number(limit) : 30,
    );
  }

  @Post('broadcast')
  @HttpCode(HttpStatus.CREATED)
  @Roles('owner', 'manager')
  createBroadcast(
    @Body(new ZodValidationPipe(broadcastNotificationSchema))
    body: BroadcastNotificationDto,
    @Req() req: { user?: { id: string } },
  ) {
    return this.notificationsService.createAdminBroadcast(body, req.user?.id);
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
