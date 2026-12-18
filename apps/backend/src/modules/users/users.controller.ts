import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/permissions/permissions.guard';
import { RequireAdmin } from '../../common/permissions/permissions.decorators';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';

@ApiTags('Users')
@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAdmin()
@ApiBearerAuth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @ApiOperation({ summary: 'Criar novo usuário na empresa do usuário logado' })
  @ApiResponse({ status: 201, description: 'Usuário criado com sucesso' })
  async create(@Body() dto: CreateUserDto, @CurrentUser() user: AuthUser) {
    return this.usersService.create(dto, user.companyId);
  }

  @Get()
  @ApiOperation({ summary: 'Listar usuários da empresa' })
  async findAll(@CurrentUser() user: AuthUser) {
    return this.usersService.findAll(user.companyId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter usuário por ID' })
  @ApiResponse({ status: 404, description: 'Usuário não encontrado' })
  async findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.usersService.findById(id, user.companyId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar usuário' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.usersService.update(id, dto, user.companyId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remover usuário' })
  async remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.usersService.remove(id, user.companyId, user.id);
  }

  @Post(':id/roles/:roleId')
  @ApiOperation({ summary: 'Atribuir perfil ao usuário' })
  async assignRole(
    @Param('id') userId: string,
    @Param('roleId') roleId: string,
    @CurrentUser() user: AuthUser
  ) {
    return this.usersService.assignRole(userId, roleId, user.companyId);
  }

  @Delete(':id/roles/:roleId')
  @ApiOperation({ summary: 'Remover perfil do usuário' })
  async removeRole(
    @Param('id') userId: string,
    @Param('roleId') roleId: string,
    @CurrentUser() user: AuthUser
  ) {
    return this.usersService.removeRole(userId, roleId, user.companyId);
  }
}
