import {
  Body,
  Controller,
  Delete,
  Get,
  GoneException,
  HttpCode,
  HttpStatus,
  Logger,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ZodValidationPipe } from '../../common/http.common';
import { DatabaseModule } from '../../database/database.module';
import { AdminAuthGuard, AuthModule, Roles, RolesGuard } from '../auth/auth.module';
import { DeliveryQuoteDto, deliveryQuoteSchema } from './pricing.dto';
import { CAFE_LOCATION, PricingService } from './pricing.service';
import {
  CreateShippingMethodDto,
  createShippingMethodSchema,
  ReorderShippingMethodsDto,
  reorderShippingMethodsSchema,
  SimulateShippingPricingDto,
  simulateShippingPricingSchema,
  UpdateShippingMethodDto,
  updateShippingMethodSchema,
} from './shipping-methods.dto';
import { ShippingMethodsService } from './shipping-methods.service';

@Controller('pricing')
@Throttle({ default: { ttl: 60000, limit: 60 } })
export class PublicPricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Post('delivery-quote')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  async getDeliveryQuote(
    @Body(new ZodValidationPipe(deliveryQuoteSchema)) body: DeliveryQuoteDto,
  ) {
    const fullQuote = await this.pricingService.calculateQuote(body, new Date(), { strict: false });
    const { pricingRuleSnapshot: _omittedSnapshot, queueInfo, ...rest } = fullQuote as typeof fullQuote & {
      pricingRuleSnapshot?: unknown;
      queueInfo?: {
        queueBufferMinutes?: number;
        note?: string;
        onRoadCount?: number;
        inCafeBatchCount?: number;
        activeCourierDeliveries?: number;
      };
    };

    return {
      ...rest,
      queueInfo: {
        queueBufferMinutes: queueInfo?.queueBufferMinutes ?? 0,
        note: queueInfo?.note ?? '',
      },
    };
  }

  @Get('cafe-location')
  @Throttle({ default: { ttl: 60000, limit: 60 } })
  getCafeLocation() {
    return CAFE_LOCATION;
  }
}

@Controller('admin/pricing')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('owner')
export class AdminPricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Get('rules')
  listRules() {
    return this.pricingService.listPricingRules();
  }

  @Post('rules')
  @HttpCode(HttpStatus.CREATED)
  createRule(_body?: unknown) {
    throw new GoneException(
      'Endpoint /api/v1/admin/pricing/* telah dideprekasi (ADR-013/ADR-016). Gunakan /api/v1/admin/shipping-methods.',
    );
  }

  @Get('zones')
  listZones() {
    return this.pricingService.listDeliveryZones();
  }

  @Post('zones')
  @HttpCode(HttpStatus.CREATED)
  createZone(_body?: unknown) {
    throw new GoneException(
      'Endpoint /api/v1/admin/pricing/* telah dideprekasi (ADR-013/ADR-016). Gunakan /api/v1/admin/shipping-methods.',
    );
  }
}

@Controller('shipping-methods')
@Throttle({ default: { ttl: 60000, limit: 60 } })
export class PublicShippingMethodsController {
  constructor(private readonly shippingMethodsService: ShippingMethodsService) {}

  @Get()
  listActive() {
    return this.shippingMethodsService.listPublic();
  }
}

@Controller('admin/shipping-methods')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('owner')
export class AdminShippingMethodsController {
  private readonly logger = new Logger(AdminShippingMethodsController.name);

  constructor(private readonly shippingMethodsService: ShippingMethodsService) {}

  private logMutation(
    action: string,
    req?: {
      id?: string;
      role?: string;
      adminUser?: { id?: string; role?: string };
      user?: { id?: string; role?: string };
    },
  ) {
    const actor = req?.adminUser ?? req?.user ?? req;
    this.logger.log(
      `[AUDIT] ${action} by adminUserId=${actor?.id ?? 'unknown'} role=${actor?.role ?? 'unknown'}`,
    );
  }

  @Get()
  listAll() {
    return this.shippingMethodsService.listAdmin();
  }

  @Post('simulate')
  @HttpCode(HttpStatus.OK)
  simulate(
    @Body(new ZodValidationPipe(simulateShippingPricingSchema))
    body: SimulateShippingPricingDto,
  ) {
    return this.shippingMethodsService.simulate(body);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body(new ZodValidationPipe(createShippingMethodSchema))
    body: CreateShippingMethodDto,
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation(`POST /admin/shipping-methods code=${body.code}`, req);
    return this.shippingMethodsService.create(body);
  }

  // WAJIB dideklarasikan SEBELUM :id agar 'reorder' tidak tertangkap oleh ParseUUIDPipe
  @Patch('reorder')
  reorder(
    @Body(new ZodValidationPipe(reorderShippingMethodsSchema))
    body: ReorderShippingMethodsDto,
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation(`PATCH /admin/shipping-methods/reorder count=${body.items.length}`, req);
    return this.shippingMethodsService.reorder(body);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateShippingMethodSchema))
    body: UpdateShippingMethodDto,
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation(`PATCH /admin/shipping-methods/${id}`, req);
    return this.shippingMethodsService.update(id, body);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation(`DELETE /admin/shipping-methods/${id}`, req);
    return this.shippingMethodsService.removeOrArchive(id);
  }
}

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [
    PublicPricingController,
    AdminPricingController,
    PublicShippingMethodsController,
    AdminShippingMethodsController,
  ],
  providers: [PricingService, ShippingMethodsService],
  exports: [PricingService, ShippingMethodsService],
})
export class PricingModule {}
