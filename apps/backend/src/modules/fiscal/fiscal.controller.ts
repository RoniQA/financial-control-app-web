import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  UseGuards,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

import { FiscalService } from './fiscal.service';
import { CreateNfeDto } from './dto/create-nfe.dto';
import { UpdateNfeStatusDto } from './dto/update-nfe-status.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/permissions/permissions.guard';
import { RequirePermission } from '../../common/permissions/permissions.decorators';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';

/**
 * Registry of NF-e documents only: there is no SEFAZ integration yet.
 * The NFS-e/NFC-e endpoints were removed because they accepted arbitrary payloads
 * (including another company's id); they return once they have proper DTOs.
 */
@ApiTags('Fiscal')
@Controller('fiscal')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class FiscalController {
  constructor(private readonly fiscalService: FiscalService) {}

  @Post('nfe')
  @ApiOperation({ summary: 'Registrar NF-e' })
  @ApiResponse({ status: 201, description: 'NF-e registrada' })
  @RequirePermission('financeiro', 'edit')
  async createNfe(@Body() dto: CreateNfeDto, @CurrentUser() user: AuthUser) {
    return this.fiscalService.createNfe(dto, user.companyId);
  }

  @Get('nfe')
  @ApiOperation({ summary: 'Listar NF-e' })
  @RequirePermission('financeiro', 'view')
  async findAllNfe(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string
  ) {
    return this.fiscalService.findAllNfe(user.companyId, status);
  }

  @Get('nfe/:id')
  @ApiOperation({ summary: 'Obter NF-e por ID' })
  @RequirePermission('financeiro', 'view')
  async findNfeById(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.fiscalService.findNfeById(id, user.companyId);
  }

  @Patch('nfe/:id/status')
  @ApiOperation({ summary: 'Atualizar status da NF-e' })
  @RequirePermission('financeiro', 'edit')
  async updateNfeStatus(
    @Param('id') id: string,
    @Body() dto: UpdateNfeStatusDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.fiscalService.updateNfeStatus(id, dto, user.companyId);
  }
}
