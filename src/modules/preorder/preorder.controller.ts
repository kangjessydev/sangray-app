import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  ParseUUIDPipe,
  Logger,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PreorderService } from './preorder.service';
import {
  createPoBatchSchema,
  CreatePoBatchDto,
  updatePoBatchSchema,
  UpdatePoBatchDto,
} from './preorder.dto';
import { AdminAuthGuard, Roles, RolesGuard } from '../auth/auth.module';
import { ZodValidationPipe } from '../../common/http.common';

@Controller()
export class PreorderController {
  private readonly logger = new Logger(PreorderController.name);

  constructor(private readonly preorderService: PreorderService) {}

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

  /**
   * Endpoint Publik untuk Halaman /preorder Pelanggan
   */
  @Get('preorder/active-batch')
  @Throttle({ default: { ttl: 60000, limit: 60 } })
  async getActiveBatch() {
    return this.preorderService.getActiveBatch();
  }

  /**
   * Endpoint Admin untuk Manajemen Batch Pre-Order
   */
  @Get('admin/preorder/batches')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner')
  async listBatches() {
    return this.preorderService.listBatches();
  }

  @Post('admin/preorder/batches')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner')
  async createBatch(
    @Body(new ZodValidationPipe(createPoBatchSchema)) dto: CreatePoBatchDto,
    @Req() req?: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation(`POST /admin/preorder/batches name=${dto.name}`, req);
    return this.preorderService.createBatch(dto);
  }

  @Patch('admin/preorder/batches/:id')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner')
  async updateBatch(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updatePoBatchSchema)) dto: UpdatePoBatchDto,
    @Req() req?: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation(`PATCH /admin/preorder/batches/${id}`, req);
    return this.preorderService.updateBatch(id, dto);
  }

  @Delete('admin/preorder/batches/:id')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner')
  async deleteBatch(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req?: { adminUser?: { id?: string; role?: string }; user?: { id?: string; role?: string } },
  ) {
    this.logMutation(`DELETE /admin/preorder/batches/${id}`, req);
    return this.preorderService.deleteBatch(id);
  }
}
