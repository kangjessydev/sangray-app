import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ZodValidationPipe } from '../../common/http.common';
import {
  AdminAuthGuard,
  AdminProfile,
  ExecutionContextUser,
  Roles,
  RolesGuard,
} from '../auth/auth.module';
import {
  bannerSlugParamSchema,
  CreateBannerDto,
  createBannerSchema,
  UpdateBannerDto,
  updateBannerSchema,
} from './banners.dto';
import { BannersService } from './banners.service';

@Controller()
export class BannersController {
  private readonly logger = new Logger(BannersController.name);

  constructor(private readonly bannersService: BannersService) {}

  private logAudit(action: string, target: string, actor?: AdminProfile) {
    const resolved =
      actor && typeof actor === 'object' && 'adminUser' in actor
        ? ((actor as unknown as { adminUser?: AdminProfile; user?: AdminProfile }).adminUser ??
          (actor as unknown as { user?: AdminProfile }).user)
        : actor;
    this.logger.log(
      `[AUDIT] banner_${action} target=${target} adminUserId=${resolved?.id ?? 'unknown'} role=${resolved?.role ?? 'unknown'}`,
    );
  }

  // ==========================================
  // PUBLIC ENDPOINTS
  // ==========================================

  @Get('banners')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  async listPublicBanners() {
    return this.bannersService.listPublicBanners();
  }

  @Get('banners/:slug')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  async getBannerBySlug(@Param('slug', new ZodValidationPipe(bannerSlugParamSchema)) slug: string) {
    return this.bannersService.getBannerBySlug(slug, true);
  }

  // ==========================================
  // ADMIN ENDPOINTS
  // ==========================================

  @Get('admin/banners')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner')
  async listAdminBanners() {
    return this.bannersService.listAdminBanners();
  }

  @Post('admin/banners')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner')
  @HttpCode(HttpStatus.CREATED)
  async createBanner(
    @Body(new ZodValidationPipe(createBannerSchema)) dto: CreateBannerDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.bannersService.createBanner(dto, actor?.id);
    this.logAudit('create', res.id, actor);
    return res;
  }

  @Patch('admin/banners/:id')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner')
  async updateBanner(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateBannerSchema)) dto: UpdateBannerDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.bannersService.updateBanner(id, dto, actor?.id);
    this.logAudit('update', id, actor);
    return res;
  }

  @Delete('admin/banners/:id')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner')
  async deleteBanner(
    @Param('id', new ParseUUIDPipe()) id: string,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.bannersService.deleteBanner(id);
    this.logAudit('delete', id, actor);
    return res;
  }
}
