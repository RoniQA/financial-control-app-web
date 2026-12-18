import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Put,
  Param,
  Delete,
  UseGuards,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

import { FinancialService, PaymentFilters } from './financial.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { UpdatePaymentDto } from './dto/update-payment.dto';
import { ApproveNotificationDto } from './dto/approve-notification.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/permissions/permissions.guard';
import { RequirePermission } from '../../common/permissions/permissions.decorators';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { parseDateQuery } from '../../common/query';

@ApiTags('Financial')
@Controller('financial')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class FinancialController {
  constructor(private readonly financialService: FinancialService) {}

  @Post('payments')
  @ApiOperation({ summary: 'Criar novo pagamento' })
  @ApiResponse({ status: 201, description: 'Pagamento criado com sucesso' })
  @RequirePermission('financeiro', 'edit')
  async createPayment(
    @Body() dto: CreatePaymentDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.financialService.createPayment(dto, user.companyId, user.id);
  }

  @Get('payments')
  @ApiOperation({
    summary: 'Listar pagamentos (filtros: type, method, status=PAID|OPEN)',
  })
  @RequirePermission('financeiro', 'view')
  async findAllPayments(
    @Query() filters: PaymentFilters,
    @CurrentUser() user: AuthUser
  ) {
    return this.financialService.findAllPayments(user.companyId, filters);
  }

  @Get('payments/:id')
  @ApiOperation({ summary: 'Obter pagamento por ID' })
  @RequirePermission('financeiro', 'view')
  async findPaymentById(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser
  ) {
    return this.financialService.findPaymentById(id, user.companyId);
  }

  @Patch('payments/:id')
  @ApiOperation({ summary: 'Atualizar pagamento (paidAt: null reabre)' })
  @RequirePermission('financeiro', 'edit')
  async updatePayment(
    @Param('id') id: string,
    @Body() dto: UpdatePaymentDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.financialService.updatePayment(id, dto, user.companyId);
  }

  // Route decorators on one method overwrite each other in Nest, so PUT needs its own handler.
  @Put('payments/:id')
  @ApiOperation({ summary: 'Atualizar pagamento (mesmo que PATCH)' })
  @RequirePermission('financeiro', 'edit')
  async replacePayment(
    @Param('id') id: string,
    @Body() dto: UpdatePaymentDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.financialService.updatePayment(id, dto, user.companyId);
  }

  @Delete('payments/:id')
  @ApiOperation({ summary: 'Remover pagamento' })
  @RequirePermission('financeiro', 'edit')
  async removePayment(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.financialService.removePayment(id, user.companyId);
  }

  @Get('cash-flow')
  @ApiOperation({ summary: 'Obter fluxo de caixa' })
  @RequirePermission('financeiro', 'view')
  async getCashFlow(
    @CurrentUser() user: AuthUser,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    return this.financialService.getCashFlow(
      user.companyId,
      parseDateQuery(startDate),
      parseDateQuery(endDate, true)
    );
  }

  @Get('notifications')
  @ApiOperation({ summary: 'Obter notificações financeiras pendentes' })
  @RequirePermission('financeiro', 'view')
  async getFinancialNotifications(@CurrentUser() user: AuthUser) {
    return this.financialService.getFinancialNotifications(user.companyId);
  }

  @Post('notifications/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Aprovar notificação financeira (cria pagamento quitado)',
  })
  @RequirePermission('financeiro', 'edit')
  async approveFinancialNotification(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ApproveNotificationDto
  ) {
    return this.financialService.approveFinancialNotification(
      id,
      user.companyId,
      dto
    );
  }

  @Post('notifications/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rejeitar notificação financeira' })
  @RequirePermission('financeiro', 'edit')
  async rejectFinancialNotification(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser
  ) {
    return this.financialService.rejectFinancialNotification(
      id,
      user.companyId
    );
  }

  @Get('balance')
  @ApiOperation({ summary: 'Saldo (quitados) e valores em aberto da empresa' })
  @RequirePermission('financeiro', 'view')
  async getCompanyBalance(@CurrentUser() user: AuthUser) {
    return this.financialService.getCompanyBalance(user.companyId);
  }
}
