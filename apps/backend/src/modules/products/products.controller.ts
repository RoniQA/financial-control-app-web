import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

import { ProductFilters, ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { CreatePriceDto } from './dto/create-price.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';

@ApiTags('Products')
@Controller('products')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @ApiOperation({ summary: 'Criar novo produto' })
  @ApiResponse({ status: 201, description: 'Produto criado com sucesso' })
  @ApiResponse({ status: 409, description: 'SKU já existe' })
  async create(@Body() dto: CreateProductDto, @CurrentUser() user: AuthUser) {
    return this.productsService.create(dto, user.companyId);
  }

  @Get()
  @ApiOperation({ summary: 'Listar produtos' })
  async findAll(
    @Query() filters: ProductFilters,
    @CurrentUser() user: AuthUser
  ) {
    return this.productsService.findAll(user.companyId, filters);
  }

  @Get('sku/:sku')
  @ApiOperation({ summary: 'Obter produto por SKU' })
  async findBySku(@Param('sku') sku: string, @CurrentUser() user: AuthUser) {
    return this.productsService.findBySku(user.companyId, sku);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter produto por ID' })
  @ApiResponse({ status: 404, description: 'Produto não encontrado' })
  async findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.productsService.findById(id, user.companyId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar produto' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.productsService.update(id, dto, user.companyId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remover produto' })
  async remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.productsService.remove(id, user.companyId);
  }

  @Post(':id/prices')
  @ApiOperation({ summary: 'Registrar novo preço do produto' })
  async addPrice(
    @Param('id') productId: string,
    @Body() dto: CreatePriceDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.productsService.addPrice(productId, dto, user.companyId);
  }

  @Get(':id/stock')
  @ApiOperation({ summary: 'Obter estoque do produto' })
  async getStock(
    @Param('id') productId: string,
    @CurrentUser() user: AuthUser,
    @Query('warehouseId') warehouseId?: string
  ) {
    return this.productsService.getStock(
      productId,
      user.companyId,
      warehouseId
    );
  }
}
