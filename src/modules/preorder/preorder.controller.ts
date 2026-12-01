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
} from '@nestjs/common';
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
  constructor(private readonly preorderService: PreorderService) {}

  /**
   * Endpoint Publik untuk Halaman /preorder Pelanggan
   */
  @Get('preorder/active-batch')
  async getActiveBatch() {
    return this.preorderService.getActiveBatch();
  }

  /**
   * Endpoint Admin untuk Manajemen Batch Pre-Order
   */
  @Get('admin/preorder/batches')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner', 'manager', 'staff')
  async listBatches() {
    return this.preorderService.listBatches();
  }

  @Post('admin/preorder/batches')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner', 'manager', 'staff')
  async createBatch(
    @Body(new ZodValidationPipe(createPoBatchSchema)) dto: CreatePoBatchDto,
  ) {
    return this.preorderService.createBatch(dto);
  }

  @Patch('admin/preorder/batches/:id')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner', 'manager', 'staff')
  async updateBatch(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updatePoBatchSchema)) dto: UpdatePoBatchDto,
  ) {
    return this.preorderService.updateBatch(id, dto);
  }

  @Delete('admin/preorder/batches/:id')
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles('owner', 'manager', 'staff')
  async deleteBatch(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.preorderService.deleteBatch(id);
  }
}
