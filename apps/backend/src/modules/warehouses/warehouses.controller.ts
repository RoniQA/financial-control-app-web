import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

import { WarehousesService } from './warehouses.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/permissions/permissions.guard';
import { AnyAuthenticated } from '../../common/permissions/permissions.decorators';

@ApiTags('Warehouses')
@Controller('warehouses')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class WarehousesController {
  constructor(private readonly warehousesService: WarehousesService) {}

  @Get('default')
  @ApiOperation({ summary: 'Obter warehouse padrão da empresa' })
  @ApiResponse({ status: 200, description: 'Warehouse padrão encontrado' })
  @AnyAuthenticated()
  async getDefaultWarehouse(@CurrentUser() user: AuthUser) {
    return this.warehousesService.getDefaultWarehouse(user.companyId);
  }

  @Get()
  @ApiOperation({ summary: 'Listar warehouses da empresa' })
  @ApiResponse({ status: 200, description: 'Lista de warehouses' })
  @AnyAuthenticated()
  async getAllWarehouses(@CurrentUser() user: AuthUser) {
    return this.warehousesService.getAllWarehouses(user.companyId);
  }
}
