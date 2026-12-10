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

import { PartnerFilters, PartnersService } from './partners.service';
import { CreatePartnerDto } from './dto/create-partner.dto';
import { UpdatePartnerDto } from './dto/update-partner.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';

@ApiTags('Partners')
@Controller('partners')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PartnersController {
  constructor(private readonly partnersService: PartnersService) {}

  @Post()
  @ApiOperation({ summary: 'Criar novo parceiro' })
  @ApiResponse({ status: 201, description: 'Parceiro criado com sucesso' })
  @ApiResponse({ status: 409, description: 'Documento já cadastrado' })
  async create(@Body() dto: CreatePartnerDto, @CurrentUser() user: AuthUser) {
    return this.partnersService.create(dto, user.companyId);
  }

  @Get()
  @ApiOperation({ summary: 'Listar parceiros' })
  async findAll(
    @Query() filters: PartnerFilters,
    @CurrentUser() user: AuthUser
  ) {
    return this.partnersService.findAll(user.companyId, filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter parceiro por ID' })
  async findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.partnersService.findById(id, user.companyId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar parceiro' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdatePartnerDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.partnersService.update(id, dto, user.companyId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remover parceiro' })
  async remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.partnersService.remove(id, user.companyId);
  }
}
