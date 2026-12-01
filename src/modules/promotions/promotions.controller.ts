import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ZodValidationPipe } from '../../common/http.common';
import { AdminAuthGuard, Roles, RolesGuard } from '../auth/auth.module';
import {
  AutoApplicablePromotionDto,
  autoApplicablePromotionSchema,
  CreatePromotionDto,
  createPromotionSchema,
  EvaluatePromotionsDto,
  evaluatePromotionsSchema,
  UpdatePromotionDto,
  updatePromotionSchema,
  ValidatePromotionDto,
  validatePromotionSchema,
} from './promotions.dto';
import { PromotionsService } from './promotions.service';

@Controller('promotions')
export class PublicPromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Get('active')
  async getActive() {
    return this.promotionsService.getActivePromotions();
  }

  @Post('validate')
  @Throttle({ default: { ttl: 60000, limit: 15 } })
  @HttpCode(HttpStatus.OK)
  async validate(
    @Body(new ZodValidationPipe(validatePromotionSchema)) dto: ValidatePromotionDto,
  ) {
    return this.promotionsService.validatePromotion(dto);
  }

  @Post('evaluate')
  @Throttle({ default: { ttl: 60000, limit: 15 } })
  @HttpCode(HttpStatus.OK)
  async evaluate(
    @Body(new ZodValidationPipe(evaluatePromotionsSchema)) dto: EvaluatePromotionsDto,
  ) {
    return this.promotionsService.evaluatePromotions(dto);
  }

  @Post('auto-applicable')
  @Throttle({ default: { ttl: 60000, limit: 15 } })
  @HttpCode(HttpStatus.OK)
  async getAutoApplicable(
    @Body(new ZodValidationPipe(autoApplicablePromotionSchema))
    dto: AutoApplicablePromotionDto,
  ) {
    return this.promotionsService.findAutoApplicablePromotion(dto);
  }
}

@Controller('admin/promotions')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('owner', 'manager', 'staff')
export class AdminPromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Get()
  async listAll() {
    return this.promotionsService.listAdminPromotions();
  }

  @Post()
  @Roles('owner', 'manager')
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body(new ZodValidationPipe(createPromotionSchema)) dto: CreatePromotionDto,
    @Req() req?: { user?: { id?: string } },
  ) {
    return this.promotionsService.createPromotion(dto, req?.user?.id);
  }

  @Patch(':id')
  @Roles('owner', 'manager')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updatePromotionSchema)) dto: UpdatePromotionDto,
    @Req() req?: { user?: { id?: string } },
  ) {
    return this.promotionsService.updatePromotion(id, dto, req?.user?.id);
  }

  @Delete(':id')
  @Roles('owner', 'manager')
  async delete(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.promotionsService.deletePromotion(id);
  }
}
