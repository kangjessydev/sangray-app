import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { mapPostgresError, ZodValidationPipe } from '../../common/http.common';
import { AdminAuthGuard, AuthModule, Roles, RolesGuard } from '../auth/auth.module';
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
  validateOriginalPriceRule,
  validateVariantEffectivePrice,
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
      const batch = await this.repo.findPoBatchById(dto.poBatchId);
      if (!batch) throw new BadRequestException(`Batch pre-order '${dto.poBatchId}' tidak ditemukan`);
    }
    try {
      return await this.repo.createProductWithRelations(dto);
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async updateProduct(id: string, dto: UpdateProductDto) {
    const existing = await this.repo.findProductById(id);
    if (!existing) throw new NotFoundException(`Produk '${id}' tidak ditemukan`);

    if (dto.categoryId) {
      const cat = await this.repo.findCategoryById(dto.categoryId);
      if (!cat) throw new BadRequestException(`Kategori '${dto.categoryId}' tidak ditemukan`);
    }
    if (dto.poBatchId) {
      const batch = await this.repo.findPoBatchById(dto.poBatchId);
      if (!batch) throw new BadRequestException(`Batch pre-order '${dto.poBatchId}' tidak ditemukan`);
    }

    const nextPrice = dto.price ?? existing.price;
    const nextOriginalPrice =
      dto.originalPrice !== undefined ? dto.originalPrice : existing.originalPrice;
    const origErr = validateOriginalPriceRule(nextPrice, nextOriginalPrice);
    if (origErr) {
      throw new BadRequestException(origErr);
    }

    if (dto.price !== undefined && existing.variants.length > 0) {
      for (const v of existing.variants) {
        const varErr = validateVariantEffectivePrice(dto.price, v.name, v.priceAdjustment);
        if (varErr) {
          throw new BadRequestException(varErr);
        }
      }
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
      const batch = await this.repo.findPoBatchById(dto.poBatchId);
      if (!batch) throw new BadRequestException(`Batch pre-order '${dto.poBatchId}' tidak ditemukan`);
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
    const product = await this.getAdminProductById(productId);
    const priceErr = validateVariantEffectivePrice(product.price, dto.name, dto.priceAdjustment);
    if (priceErr) {
      throw new BadRequestException(priceErr);
    }
    try {
      return await this.repo.createVariant(productId, dto);
    } catch (err) {
      rethrowMappedDbError(err);
    }
  }

  async updateVariant(id: string, dto: UpdateVariantDto) {
    const existing = await this.repo.findVariantById(id);
    if (!existing) throw new NotFoundException(`Varian '${id}' tidak ditemukan`);

    if (dto.priceAdjustment !== undefined) {
      const product = await this.repo.findProductRawById(existing.productId);
      if (!product) throw new NotFoundException(`Produk '${existing.productId}' tidak ditemukan`);
      const priceErr = validateVariantEffectivePrice(
        product.price,
        dto.name ?? existing.name,
        dto.priceAdjustment,
      );
      if (priceErr) {
        throw new BadRequestException(priceErr);
      }
    }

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
    const existing = await this.repo.findAddonGroupById(id);
    if (!existing) throw new NotFoundException(`Grup addon '${id}' tidak ditemukan`);

    const nextMin = dto.minSelections ?? existing.minSelections;
    const nextMax = dto.maxSelections ?? existing.maxSelections;
    const nextDisplayType = dto.displayType ?? existing.displayType;

    if (nextMax < nextMin) {
      throw new BadRequestException('maxSelections harus >= minSelections');
    }
    if ((nextDisplayType === 'radio' || nextDisplayType === 'tab') && nextMax > 1) {
      throw new BadRequestException(
        `Grup addon dengan tampilan '${nextDisplayType}' hanya boleh memiliki maxSelections = 1`,
      );
    }
    if (nextMin > 0) {
      const optionCount = await this.repo.countAddonOptionsByGroupId(id);
      if (optionCount < nextMin) {
        throw new BadRequestException(
          `Grup addon '${existing.name}' hanya memiliki ${optionCount} opsi, tidak cukup untuk minSelections = ${nextMin}`,
        );
      }
    }

    let nextDto: UpdateAddonGroupDto = dto;
    if (dto.visibleVariantIds !== undefined) {
      const variants = await this.repo.listVariantsByProductId(existing.productId);
      const variantLookup = new Map<string, string>();
      for (const v of variants) {
        variantLookup.set(v.id, v.id);
        variantLookup.set(v.name.trim().toLowerCase(), v.id);
      }
      const resolvedVisibleIds = resolveVisibleVariantIds(
        dto.visibleVariantIds,
        variantLookup,
        dto.name ?? existing.name,
      );
      nextDto = { ...dto, visibleVariantIds: resolvedVisibleIds };
    }

    try {
      const updated = await this.repo.updateAddonGroup(id, nextDto);
      return updated!;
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
@Roles('owner', 'manager', 'staff')
export class AdminCatalogController {
  constructor(private readonly service: CatalogService) {}

  @Get('categories')
  listCategories() {
    return this.service.listAdminCategories();
  }

  @Post('categories')
  createCategory(@Body(new ZodValidationPipe(createCategorySchema)) dto: CreateCategoryDto) {
    return this.service.createCategory(dto);
  }

  @Patch('categories/:id')
  updateCategory(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updateCategorySchema)) dto: UpdateCategoryDto,
  ) {
    return this.service.updateCategory(params.id, dto);
  }

  @Delete('categories/:id')
  deleteCategory(@Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string }) {
    return this.service.deleteCategory(params.id);
  }

  @Get('products')
  listProducts(@Query(new ZodValidationPipe(catalogQuerySchema)) query: CatalogQueryDto) {
    return this.service.listAdminProducts(query);
  }

  // WAJIB dideklarasikan SEBELUM rute products/:id agar 'reorder' tidak tertangkap sebagai :id
  @Patch('products/reorder')
  reorderProducts(@Body(new ZodValidationPipe(reorderProductsSchema)) dto: ReorderProductsDto) {
    return this.service.reorderProducts(dto);
  }

  @Get('products/:id')
  getProduct(@Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string }) {
    return this.service.getAdminProductById(params.id);
  }

  @Post('products')
  createProduct(@Body(new ZodValidationPipe(createProductSchema)) dto: CreateProductDto) {
    return this.service.createProduct(dto);
  }

  @Put('products/:id')
  atomicUpdateProduct(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(atomicUpdateProductSchema)) dto: AtomicUpdateProductDto,
  ) {
    return this.service.atomicUpdateProduct(params.id, dto);
  }

  @Patch('products/:id')
  updateProduct(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updateProductSchema)) dto: UpdateProductDto,
  ) {
    return this.service.updateProduct(params.id, dto);
  }

  @Patch('products/:id/availability')
  setProductAvailability(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(availabilitySchema)) dto: AvailabilityDto,
  ) {
    return this.service.setProductAvailability(params.id, dto);
  }

  @Delete('products/:id')
  deleteProduct(@Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string }) {
    return this.service.deleteProduct(params.id);
  }

  @Post('products/:id/variants')
  createVariant(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(createVariantSchema)) dto: CreateVariantDto,
  ) {
    return this.service.createVariant(params.id, dto);
  }

  @Patch('variants/:id')
  updateVariant(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updateVariantSchema)) dto: UpdateVariantDto,
  ) {
    return this.service.updateVariant(params.id, dto);
  }

  @Delete('variants/:id')
  deleteVariant(@Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string }) {
    return this.service.deleteVariant(params.id);
  }

  @Post('products/:id/addon-groups')
  createAddonGroup(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(createAddonGroupSchema)) dto: CreateAddonGroupDto,
  ) {
    return this.service.createAddonGroup(params.id, dto);
  }

  @Patch('addon-groups/:id')
  updateAddonGroup(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updateAddonGroupSchema)) dto: UpdateAddonGroupDto,
  ) {
    return this.service.updateAddonGroup(params.id, dto);
  }

  @Delete('addon-groups/:id')
  deleteAddonGroup(@Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string }) {
    return this.service.deleteAddonGroup(params.id);
  }

  @Post('addon-groups/:id/options')
  createAddonOption(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(createAddonOptionSchema)) dto: CreateAddonOptionDto,
  ) {
    return this.service.createAddonOption(params.id, dto);
  }

  @Patch('addon-options/:id')
  updateAddonOption(
    @Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string },
    @Body(new ZodValidationPipe(updateAddonOptionSchema)) dto: UpdateAddonOptionDto,
  ) {
    return this.service.updateAddonOption(params.id, dto);
  }

  @Delete('addon-options/:id')
  deleteAddonOption(@Param(new ZodValidationPipe(uuidParamSchema)) params: { id: string }) {
    return this.service.deleteAddonOption(params.id);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [PublicCatalogController, AdminCatalogController],
  providers: [CatalogRepository, CatalogService],
  exports: [CatalogService, CatalogRepository],
})
export class CatalogModule {}
