import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { CreatePriceDto } from './dto/create-price.dto';

const productInclude = {
  prices: { orderBy: { createdAt: 'desc' }, take: 1 },
  stocks: { include: { warehouse: true } },
} satisfies Prisma.ProductInclude;

export interface ProductFilters {
  search?: string;
  category?: string;
  isActive?: string | boolean;
}

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateProductDto, companyId: string) {
    await this.assertSkuFree(companyId, dto.sku);
    return this.prisma.product.create({
      data: { ...dto, companyId },
      include: productInclude,
    });
  }

  async findAll(companyId: string, filters: ProductFilters = {}) {
    const where: Prisma.ProductWhereInput = { companyId, deletedAt: null };

    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { sku: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
      ];
    }
    if (filters.category) where.category = filters.category;
    // Query strings arrive as text: "false" must not be treated as truthy.
    if (filters.isActive !== undefined && filters.isActive !== '') {
      where.isActive = filters.isActive === true || filters.isActive === 'true';
    }

    return this.prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: { name: 'asc' },
    });
  }

  async findById(id: string, companyId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, companyId, deletedAt: null },
      include: {
        prices: { orderBy: { createdAt: 'desc' } },
        stocks: { include: { warehouse: true } },
      },
    });
    if (!product) throw new NotFoundException('Produto não encontrado');
    return product;
  }

  async findBySku(companyId: string, sku: string) {
    const product = await this.prisma.product.findFirst({
      where: { companyId, sku, deletedAt: null },
      include: productInclude,
    });
    if (!product) throw new NotFoundException('Produto não encontrado');
    return product;
  }

  async update(id: string, dto: UpdateProductDto, companyId: string) {
    const current = await this.findById(id, companyId);
    if (dto.sku && dto.sku !== current.sku)
      await this.assertSkuFree(companyId, dto.sku);

    return this.prisma.product.update({
      where: { id },
      data: dto,
      include: productInclude,
    });
  }

  async remove(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.product.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { id };
  }

  async addPrice(productId: string, dto: CreatePriceDto, companyId: string) {
    await this.findById(productId, companyId);
    return this.prisma.productPrice.create({
      data: {
        ...dto,
        validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
        validTo: dto.validTo ? new Date(dto.validTo) : undefined,
        productId,
      },
    });
  }

  async getStock(productId: string, companyId: string, warehouseId?: string) {
    await this.findById(productId, companyId);
    return this.prisma.stock.findMany({
      where: { productId, ...(warehouseId && { warehouseId }) },
      include: { warehouse: true },
    });
  }

  private async assertSkuFree(companyId: string, sku: string) {
    // The unique index covers soft-deleted products too.
    const existing = await this.prisma.product.findUnique({
      where: { companyId_sku: { companyId, sku } },
      select: { id: true },
    });
    if (existing)
      throw new ConflictException(`SKU '${sku}' já existe para esta empresa`);
  }
}
