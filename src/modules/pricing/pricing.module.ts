import {
  Body,
  Controller,
  Delete,
  Get,
  GoneException,
  HttpCode,
  HttpStatus,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ZodValidationPipe } from '../../common/http.common';
import { DatabaseModule } from '../../database/database.module';
import { AdminAuthGuard, AuthModule, Roles, RolesGuard } from '../auth/auth.module';
import {
  CreateDeliveryZoneDto,
  createDeliveryZoneSchema,
  CreatePricingRuleDto,
  createPricingRuleSchema,
  DeliveryQuoteDto,
  deliveryQuoteSchema,
} from './pricing.dto';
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
export class PublicPricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Post('delivery-quote')
  @HttpCode(HttpStatus.OK)
  async getDeliveryQuote(
    @Body(new ZodValidationPipe(deliveryQuoteSchema)) body: DeliveryQuoteDto,
  ) {
    return this.pricingService.calculateQuote(body, new Date(), { strict: false });
  }

  @Get('cafe-location')
  getCafeLocation() {
    return CAFE_LOCATION;
  }
}

@Controller('admin/pricing')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('owner', 'manager', 'staff')
export class AdminPricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Get('rules')
  listRules() {
    return this.pricingService.listPricingRules();
  }

  @Post('rules')
  @HttpCode(HttpStatus.CREATED)
  createRule(
    @Body(new ZodValidationPipe(createPricingRuleSchema)) _body: CreatePricingRuleDto,
  ) {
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
  createZone(
    @Body(new ZodValidationPipe(createDeliveryZoneSchema)) _body: CreateDeliveryZoneDto,
  ) {
    throw new GoneException(
      'Endpoint /api/v1/admin/pricing/* telah dideprekasi (ADR-013/ADR-016). Gunakan /api/v1/admin/shipping-methods.',
    );
  }
}

@Controller('shipping-methods')
export class PublicShippingMethodsController {
  constructor(private readonly shippingMethodsService: ShippingMethodsService) {}

  @Get()
  listActive() {
    return this.shippingMethodsService.listPublic();
  }
}

@Controller('admin/shipping-methods')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('owner', 'manager')
export class AdminShippingMethodsController {
  constructor(private readonly shippingMethodsService: ShippingMethodsService) {}

  @Get()
  @Roles('owner', 'manager', 'staff')
  listAll() {
    return this.shippingMethodsService.listAdmin();
  }

  @Post('simulate')
  @HttpCode(HttpStatus.OK)
  @Roles('owner', 'manager', 'staff')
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
  ) {
    return this.shippingMethodsService.create(body);
  }

  // WAJIB dideklarasikan SEBELUM :id agar 'reorder' tidak tertangkap oleh ParseUUIDPipe
  @Patch('reorder')
  reorder(
    @Body(new ZodValidationPipe(reorderShippingMethodsSchema))
    body: ReorderShippingMethodsDto,
  ) {
    return this.shippingMethodsService.reorder(body);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateShippingMethodSchema))
    body: UpdateShippingMethodDto,
  ) {
    return this.shippingMethodsService.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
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
