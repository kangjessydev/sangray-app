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
  UseGuards,
} from '@nestjs/common';
import { ZodValidationPipe } from '../../common/http.common';
import { AdminAuthGuard, Roles, RolesGuard } from '../auth/auth.module';
import {
  CreateBannerDto,
  createBannerSchema,
  UpdateBannerDto,
  updateBannerSchema,
} from './banners.dto';
import { BannersService } from './banners.service';

@Controller()
export class BannersController {
  constructor(private readonly bannersService: BannersService) {}

  // ==========================================
  // PUBLIC ENDPOINTS
  // ==========================================

  @Get('banners')
  async listPublicBanners() {
    return this.bannersService.listPublicBanners();
  }

  @Get('banners/:slug')
  async getBannerBySlug(@Param('slug') slug: string) {
    return this.bannersService.getBannerBySlug(slug, true);
  }

  // ==========================================
  // ADMIN ENDPOINTS
  // ==========================================

  @Get('admin/banners')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner', 'manager', 'staff')
  async listAdminBanners() {
    return this.bannersService.listAdminBanners();
  }

  @Post('admin/banners')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner', 'manager', 'staff')
  @HttpCode(HttpStatus.CREATED)
  async createBanner(
    @Body(new ZodValidationPipe(createBannerSchema)) dto: CreateBannerDto,
  ) {
    return this.bannersService.createBanner(dto);
  }

  @Patch('admin/banners/:id')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner', 'manager', 'staff')
  async updateBanner(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateBannerSchema)) dto: UpdateBannerDto,
  ) {
    return this.bannersService.updateBanner(id, dto);
  }

  @Delete('admin/banners/:id')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner', 'manager', 'staff')
  async deleteBanner(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.bannersService.deleteBanner(id);
  }
}
