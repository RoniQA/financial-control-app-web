import { Controller, Get, Post, Body, UseGuards, Query } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

import { InventoryService } from './inventory.service';
import { CreateStockMoveDto } from './dto/create-stock-move.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/permissions/permissions.guard';
import { RequirePermission } from '../../common/permissions/permissions.decorators';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';

@ApiTags('Inventory')
@Controller('inventory')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Post('stock-moves')
  @ApiOperation({ summary: 'Criar movimentação de estoque' })
  @ApiResponse({ status: 201, description: 'Movimentação criada com sucesso' })
  @ApiResponse({ status: 400, description: 'Estoque insuficiente' })
  @RequirePermission('estoque', 'edit')
  async createStockMove(
    @Body() dto: CreateStockMoveDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.inventoryService.createStockMove(dto, user.companyId);
  }

  @Get('stock-moves')
  @ApiOperation({ summary: 'Listar movimentações de estoque' })
  @RequirePermission('estoque', 'view')
  async getStockMoves(
    @CurrentUser() user: AuthUser,
    @Query('productId') productId?: string,
    @Query('warehouseId') warehouseId?: string
  ) {
    return this.inventoryService.getStockMoves(
      user.companyId,
      productId,
      warehouseId
    );
  }

  @Get('summary')
  @ApiOperation({ summary: 'Resumo do estoque' })
  @RequirePermission('estoque', 'view')
  async getStockSummary(@CurrentUser() user: AuthUser) {
    return this.inventoryService.getStockSummary(user.companyId);
  }
}
