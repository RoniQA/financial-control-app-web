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

import { OrderFilters, OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/permissions/permissions.guard';
import { RequirePermission } from '../../common/permissions/permissions.decorators';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';

@ApiTags('Orders')
@Controller('orders')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @ApiOperation({ summary: 'Criar novo pedido' })
  @ApiResponse({ status: 201, description: 'Pedido criado com sucesso' })
  @RequirePermission('pedidos', 'edit')
  async create(@Body() dto: CreateOrderDto, @CurrentUser() user: AuthUser) {
    return this.ordersService.create(dto, user.companyId, user.id);
  }

  @Get()
  @ApiOperation({ summary: 'Listar pedidos' })
  @RequirePermission('pedidos', 'view')
  async findAll(@Query() filters: OrderFilters, @CurrentUser() user: AuthUser) {
    return this.ordersService.findAll(user.companyId, filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter pedido por ID' })
  @RequirePermission('pedidos', 'view')
  async findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.findById(id, user.companyId);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Atualizar pedido (mudanças de status movimentam estoque e financeiro)',
  })
  @ApiResponse({
    status: 400,
    description: 'Estoque insuficiente ou alteração não permitida',
  })
  @RequirePermission('pedidos', 'edit')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateOrderDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.ordersService.update(id, dto, user.companyId);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Remover pedido (estorna estoque e conta em aberto)',
  })
  @RequirePermission('pedidos', 'edit')
  async remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.remove(id, user.companyId);
  }
}
