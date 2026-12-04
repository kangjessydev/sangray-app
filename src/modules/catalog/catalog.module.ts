import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { mapPostgresError, ZodValidationPipe } from '../../common/http.common';
import {
  AdminAuthGuard,
  AdminProfile,
  AuthModule,
  ExecutionContextUser,
  Roles,
  RolesGuard,
} from '../auth/auth.module';
import {
  AtomicUpdateProductDto,
  atomicUpdateProductSchema,
  AvailabilityDto,
  availabilitySchema,
  CatalogQueryDto,
  catalogQuerySchema,
  CreateAddonGroupDto,
  createAddonGroupSchema,
  CreateAddonOptionDto,
  createAddonOptionSchema,
  CreateCategoryDto,
  createCategorySchema,
  CreateProductDto,
  createProductSchema,
  CreateVariantDto,
  createVariantSchema,
  ReorderProductsDto,
  reorderProductsSchema,
  slugParamSchema,
  UpdateAddonGroupDto,
  updateAddonGroupSchema,
  UpdateAddonOptionDto,
  updateAddonOptionSchema,
  UpdateCategoryDto,
  updateCategorySchema,
  UpdateProductDto,
  updateProductSchema,
  UpdateVariantDto,
  updateVariantSchema,
  uuidParamSchema,
} from './catalog.dto';
import { CatalogRepository, resolveVisibleVariantIds } from './catalog.repository';

function rethrowMappedDbError(err: unknown): never {
  if (err instanceof HttpException) throw err;
  const mapped = mapPostgresError(err);
  if (mapped) {
    throw new HttpException(mapped.message, mapped.status);
  }
  throw err;
}

@Injectable()
export class CatalogService {
  constructor(private readonly repo: CatalogRepository) {}

  async getPublicCatalog(query: CatalogQueryDto) {
    const [categories, products] = await Promise.all([
      this.repo.listCategories(true),
      this.repo.listProducts(query, true),
    ]);
    return { categories, ...products };
  }

  async getPublicProductBySlug(slug: string) {
    const product = await this.repo.findProductBySlug(slug, true);
    if (!product) throw new NotFoundException(`Produk dengan slug '${slug}' tidak ditemukan`);
    return product;
  }

  listAdminCategories() {
    return this.repo.listCategories(false);
  }

  async createCategory(dto: CreateCategoryDto) {
    try {
      return await this.repo.createCategory(dto);
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    try {
      const updated = await this.repo.updateCategory(id, dto);
      if (!updated) throw new NotFoundException(`Kategori '${id}' tidak ditemukan`);
      return updated;
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async deleteCategory(id: string) {
    try {
      const deleted = await this.repo.deleteCategory(id);
      if (!deleted) throw new NotFoundException(`Kategori '${id}' tidak ditemukan`);
      return { deleted: true, id: deleted.id };
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  listAdminProducts(query: CatalogQueryDto) {
    return this.repo.listProducts(query, false);
  }

  async getAdminProductById(id: string) {
    const product = await this.repo.findProductById(id);
    if (!product) throw new NotFoundException(`Produk '${id}' tidak ditemukan`);
    return product;
  }

  async createProduct(dto: CreateProductDto) {
    if (dto.categoryId) {
      const cat = await this.repo.findCategoryById(dto.categoryId);
      if (!cat) throw new BadRequestException(`Kategori '${dto.categoryId}' tidak ditemukan`);
    }
    if (dto.poBatchId) {
      await this.assertActivePoBatch(dto.poBatchId);
    }
    try {
      return await this.repo.createProductWithRelations(dto);
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  private async assertActivePoBatch(poBatchId: string): Promise<void> {
    const batch = await this.repo.findPoBatchById(poBatchId);
    if (!batch) {
      throw new BadRequestException(`Batch pre-order '${poBatchId}' tidak ditemukan`);
    }
    if (!batch.isActive) {
      throw new BadRequestException(`Batch pre-order '${batch.name}' tidak aktif`);
    }
    if (batch.orderClosesAt instanceof Date && batch.orderClosesAt.getTime() <= Date.now()) {
      throw new BadRequestException(
        `Periode pemesanan batch pre-order '${batch.name}' sudah ditutup`,
      );
    }
  }

  async updateProduct(id: string, dto: UpdateProductDto) {
    if (dto.categoryId) {
      const cat = await this.repo.findCategoryById(dto.categoryId);
      if (!cat) throw new BadRequestException(`Kategori '${dto.categoryId}' tidak ditemukan`);
    }
    if (dto.poBatchId) {
      await this.assertActivePoBatch(dto.poBatchId);
    }

    try {
      const updated = await this.repo.updateProduct(id, dto);
      if (!updated) throw new NotFoundException(`Produk '${id}' tidak ditemukan`);
      return updated;
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async atomicUpdateProduct(id: string, dto: AtomicUpdateProductDto) {
    if (dto.categoryId) {
      const cat = await this.repo.findCategoryById(dto.categoryId);
      if (!cat) throw new BadRequestException(`Kategori '${dto.categoryId}' tidak ditemukan`);
    }
    if (dto.poBatchId) {
      await this.assertActivePoBatch(dto.poBatchId);
    }

    try {
      const updated = await this.repo.atomicUpdateProduct(id, dto);
      if (!updated) throw new NotFoundException(`Produk '${id}' tidak ditemukan`);
      return updated;
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async reorderProducts(dto: ReorderProductsDto) {
    try {
      return await this.repo.reorderProducts(dto.items);
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async setProductAvailability(id: string, dto: AvailabilityDto) {
    try {
      const updated = await this.repo.updateProduct(id, { isAvailable: dto.isAvailable });
      if (!updated) throw new NotFoundException(`Produk '${id}' tidak ditemukan`);
      return updated;
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async deleteProduct(id: string) {
    try {
      const result = await this.repo.deleteOrArchiveProduct(id);
      if (!result) throw new NotFoundException(`Produk '${id}' tidak ditemukan`);
      return result;
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async createVariant(productId: string, dto: CreateVariantDto) {
    try {
      return await this.repo.createVariant(productId, dto);
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async updateVariant(id: string, dto: UpdateVariantDto) {
    try {
      const updated = await this.repo.updateVariant(id, dto);
      if (!updated) throw new NotFoundException(`Varian '${id}' tidak ditemukan`);
      return updated;
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async deleteVariant(id: string) {
    try {
      const deleted = await this.repo.deleteVariant(id);
      if (!deleted) throw new NotFoundException(`Varian '${id}' tidak ditemukan`);
      return { deleted: true, id: deleted.id };
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async createAddonGroup(productId: string, dto: CreateAddonGroupDto) {
    const product = await this.getAdminProductById(productId);
    if (dto.minSelections > 0 && (dto.options?.length ?? 0) < dto.minSelections) {
      throw new BadRequestException(
        `Grup addon '${dto.name}' membutuhkan minimal ${dto.minSelections} opsi`,
      );
    }

    const variantLookup = new Map<string, string>();
    for (const v of product.variants) {
      variantLookup.set(v.id, v.id);
      variantLookup.set(v.name.trim().toLowerCase(), v.id);
    }
    const resolvedVisibleIds = resolveVisibleVariantIds(
      dto.visibleVariantIds,
      variantLookup,
      dto.name,
    );

    try {
      return await this.repo.createAddonGroup(productId, {
        ...dto,
        visibleVariantIds: resolvedVisibleIds,
      });
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async updateAddonGroup(id: string, dto: UpdateAddonGroupDto) {
    try {
      const updated = await this.repo.updateAddonGroup(id, dto);
      if (!updated) throw new NotFoundException(`Grup addon '${id}' tidak ditemukan`);
      return updated;
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async deleteAddonGroup(id: string) {
    try {
      const deleted = await this.repo.deleteAddonGroup(id);
      if (!deleted) throw new NotFoundException(`Grup addon '${id}' tidak ditemukan`);
      return { deleted: true, id: deleted.id };
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async createAddonOption(groupId: string, dto: CreateAddonOptionDto) {
    const group = await this.repo.findAddonGroupById(groupId);
    if (!group) throw new NotFoundException(`Grup addon '${groupId}' tidak ditemukan`);
    try {
      return await this.repo.createAddonOption(groupId, dto);
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async updateAddonOption(id: string, dto: UpdateAddonOptionDto) {
    try {
      const updated = await this.repo.updateAddonOption(id, dto);
      if (!updated) throw new NotFoundException(`Opsi addon '${id}' tidak ditemukan`);
      return updated;
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async deleteAddonOption(id: string) {
    try {
      const deleted = await this.repo.deleteAddonOption(id);
      if (!deleted) throw new NotFoundException(`Opsi addon '${id}' tidak ditemukan`);
      return { deleted: true, id: deleted.id };
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }
}

@Controller('catalog')
@Throttle({ default: { ttl: 60000, limit: 60 } })
export class PublicCatalogController {
  constructor(private readonly service: CatalogService) {}

  @Get()
  getCatalog(@Query(new ZodValidationPipe(catalogQuerySchema)) query: CatalogQueryDto) {
    return this.service.getPublicCatalog(query);
  }

  @Get(':slug')
  getProductBySlug(@Param(new ZodValidationPipe(slugParamSchema)) params: { slug: string }) {
    return this.service.getPublicProductBySlug(params.slug);
  }
}

@Controller('admin/catalog')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('owner')
export class AdminCatalogController {
  private readonly logger = new Logger(AdminCatalogController.name);

  constructor(private readonly service: CatalogService) {}

  private logAudit(action: string, target: string, actor?: AdminProfile) {
    const resolved =
      actor && typeof actor === 'object' && 'adminUser' in actor
        ? ((actor as unknown as { adminUser?: AdminProfile; user?: AdminProfile }).adminUser ??
          (actor as unknown as { user?: AdminProfile }).user)
        : actor;
    this.logger.log(
      `[AUDIT] catalog_${action} target=${target} adminUserId=${resolved?.id ?? 'unknown'} role=${resolved?.role ?? 'unknown'}`,
    );
  }

  @Get('categories')
  listCategories() {
    return this.service.listAdminCategories();
  }

  @Post('categories')
  async createCategory(
    @Body(new ZodValidationPipe(createCategorySchema)) dto: CreateCategoryDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.createCategory(dto);
    this.logAudit('create_category', res.id, actor);
    return res;
  }

  @Patch('categories/:id')
  async updateCategory(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updateCategorySchema)) dto: UpdateCategoryDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.updateCategory(params.id, dto);
    this.logAudit('update_category', params.id, actor);
    return res;
  }

  @Delete('categories/:id')
  async deleteCategory(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.deleteCategory(params.id);
    this.logAudit('delete_category', params.id, actor);
    return res;
  }

  @Get('products')
  listProducts(@Query(new ZodValidationPipe(catalogQuerySchema)) query: CatalogQueryDto) {
    return this.service.listAdminProducts(query);
  }

  // WAJIB dideklarasikan SEBELUM rute products/:id agar 'reorder' tidak tertangkap sebagai :id
  @Patch('products/reorder')
  async reorderProducts(
    @Body(new ZodValidationPipe(reorderProductsSchema)) dto: ReorderProductsDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.reorderProducts(dto);
    this.logAudit('reorder_products', `count=${dto.items.length}`, actor);
    return res;
  }

  @Get('products/:id')
  getProduct(@Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string }) {
    return this.service.getAdminProductById(params.id);
  }

  @Post('products')
  async createProduct(
    @Body(new ZodValidationPipe(createProductSchema)) dto: CreateProductDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.createProduct(dto);
    this.logAudit('create_product', res.id, actor);
    return res;
  }

  @Put('products/:id')
  async atomicUpdateProduct(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(atomicUpdateProductSchema)) dto: AtomicUpdateProductDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.atomicUpdateProduct(params.id, dto);
    this.logAudit('atomic_update_product', params.id, actor);
    return res;
  }

  @Patch('products/:id')
  async updateProduct(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updateProductSchema)) dto: UpdateProductDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.updateProduct(params.id, dto);
    this.logAudit('update_product', params.id, actor);
    return res;
  }

  @Patch('products/:id/availability')
  async setProductAvailability(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(availabilitySchema)) dto: AvailabilityDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.setProductAvailability(params.id, dto);
    this.logAudit('set_availability', `${params.id}:${dto.isAvailable}`, actor);
    return res;
  }

  @Delete('products/:id')
  async deleteProduct(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.deleteProduct(params.id);
    this.logAudit('delete_product', params.id, actor);
    return res;
  }

  @Post('products/:id/variants')
  async createVariant(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(createVariantSchema)) dto: CreateVariantDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.createVariant(params.id, dto);
    this.logAudit('create_variant', `${params.id}:${res.id}`, actor);
    return res;
  }

  @Patch('variants/:id')
  async updateVariant(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updateVariantSchema)) dto: UpdateVariantDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.updateVariant(params.id, dto);
    this.logAudit('update_variant', params.id, actor);
    return res;
  }

  @Delete('variants/:id')
  async deleteVariant(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.deleteVariant(params.id);
    this.logAudit('delete_variant', params.id, actor);
    return res;
  }

  @Post('products/:id/addon-groups')
  async createAddonGroup(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(createAddonGroupSchema)) dto: CreateAddonGroupDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.createAddonGroup(params.id, dto);
    this.logAudit('create_addon_group', `${params.id}:${res.id}`, actor);
    return res;
  }

  @Patch('addon-groups/:id')
  async updateAddonGroup(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updateAddonGroupSchema)) dto: UpdateAddonGroupDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.updateAddonGroup(params.id, dto);
    this.logAudit('update_addon_group', params.id, actor);
    return res;
  }

  @Delete('addon-groups/:id')
  async deleteAddonGroup(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.deleteAddonGroup(params.id);
    this.logAudit('delete_addon_group', params.id, actor);
    return res;
  }

  @Post('addon-groups/:id/options')
  async createAddonOption(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(createAddonOptionSchema)) dto: CreateAddonOptionDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.createAddonOption(params.id, dto);
    this.logAudit('create_addon_option', `${params.id}:${res.id}`, actor);
    return res;
  }

  @Patch('addon-options/:id')
  async updateAddonOption(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updateAddonOptionSchema)) dto: UpdateAddonOptionDto,
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.updateAddonOption(params.id, dto);
    this.logAudit('update_addon_option', params.id, actor);
    return res;
  }

  @Delete('addon-options/:id')
  async deleteAddonOption(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @ExecutionContextUser() actor?: AdminProfile,
  ) {
    const res = await this.service.deleteAddonOption(params.id);
    this.logAudit('delete_addon_option', params.id, actor);
    return res;
  }
}

@Module({
  imports: [AuthModule],
  controllers: [PublicCatalogController, AdminCatalogController],
  providers: [CatalogRepository, CatalogService],
  exports: [CatalogService, CatalogRepository],
})
export class CatalogModule {}
