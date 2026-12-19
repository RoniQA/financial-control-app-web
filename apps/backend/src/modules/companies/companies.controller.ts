import { Controller, Get, Body, Patch, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';

import { CompaniesService } from './companies.service';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/permissions/permissions.guard';
import {
  AnyAuthenticated,
  RequireAdmin,
} from '../../common/permissions/permissions.decorators';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';

/**
 * A user only ever sees their own company. Companies are created by the seed (there is no public sign-up);
 * there is no cross-tenant listing, creation or deletion.
 */
@ApiTags('Companies')
@Controller('companies')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Get('me')
  @ApiOperation({ summary: 'Obter a empresa do usuário logado' })
  @AnyAuthenticated()
  async findMine(@CurrentUser() user: AuthUser) {
    const company = await this.companiesService.findById(user.companyId);
    if (user.role.isAdmin) return company;
    // fiscalConfig holds the CSC and certificate data: admins only.
    const { fiscalConfig: _fiscalConfig, ...publicCompany } = company;
    return publicCompany;
  }

  @Patch('me')
  @RequireAdmin()
  @ApiOperation({ summary: 'Atualizar a empresa do usuário logado' })
  async updateMine(
    @Body() dto: UpdateCompanyDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.companiesService.update(user.companyId, dto);
  }
}
