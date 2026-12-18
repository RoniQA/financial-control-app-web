import { Controller, Get, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';

import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/permissions/permissions.guard';
import {
  AnyAuthenticated,
  RequirePermission,
} from '../../common/permissions/permissions.decorators';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { parseDateQuery } from '../../common/query';

@ApiTags('Reports')
@Controller('reports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('sales')
  @ApiOperation({ summary: 'Relatório de vendas' })
  @RequirePermission('relatorios', 'view')
  async getSalesReport(
    @CurrentUser() user: AuthUser,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    return this.reportsService.getSalesReport(
      user.companyId,
      parseDateQuery(startDate),
      parseDateQuery(endDate, true)
    );
  }

  @Get('purchases')
  @ApiOperation({ summary: 'Relatório de compras' })
  @RequirePermission('relatorios', 'view')
  async getPurchaseReport(
    @CurrentUser() user: AuthUser,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    return this.reportsService.getPurchaseReport(
      user.companyId,
      parseDateQuery(startDate),
      parseDateQuery(endDate, true)
    );
  }

  @Get('inventory')
  @ApiOperation({ summary: 'Relatório de estoque' })
  @RequirePermission('relatorios', 'view')
  async getInventoryReport(@CurrentUser() user: AuthUser) {
    return this.reportsService.getInventoryReport(user.companyId);
  }

  @Get('financial')
  @ApiOperation({ summary: 'Relatório financeiro' })
  @RequirePermission('relatorios', 'view')
  async getFinancialReport(
    @CurrentUser() user: AuthUser,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    return this.reportsService.getFinancialReport(
      user.companyId,
      parseDateQuery(startDate),
      parseDateQuery(endDate, true)
    );
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Dados do dashboard' })
  @AnyAuthenticated()
  async getDashboardData(@CurrentUser() user: AuthUser) {
    return this.reportsService.getDashboardData(
      user.companyId,
      user.role.permissions
    );
  }
}
