import { AuthRole } from '../../common/decorators/current-user.decorator';
import { parsePermissions } from '../../common/permissions/permissions';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

import { PrismaService } from '../../database/prisma.service';
import { publicUserSelect } from '../../common/selects';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

export const BCRYPT_ROUNDS = 12;

const publicUserWithRoles = {
  ...publicUserSelect,
  roles: {
    select: { role: { select: { id: true, name: true, description: true } } },
  },
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUserDto, companyId: string) {
    await this.assertEmailFree(dto.email);
    return this.prisma.user.create({
      data: {
        ...dto,
        password: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        companyId,
      },
      select: publicUserWithRoles,
    });
  }

  async findAll(companyId: string) {
    return this.prisma.user.findMany({
      where: { companyId, deletedAt: null },
      select: publicUserWithRoles,
      orderBy: { firstName: 'asc' },
    });
  }

  async findById(id: string, companyId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, companyId, deletedAt: null },
      select: publicUserWithRoles,
    });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return user;
  }

  /** For authentication only: includes the password hash. Never return this to a client. */
  async findByEmailForAuth(email: string) {
    return this.prisma.user.findFirst({
      where: { email, deletedAt: null },
    });
  }

  /** For JWT validation: active, not deleted, with the company role and its permissions. */
  async findActiveForAuth(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, isActive: true, deletedAt: null },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        companyId: true,
        roles: {
          take: 1,
          select: {
            role: {
              select: { id: true, name: true, isAdmin: true, permissions: true },
            },
          },
        },
      },
    });
    if (!user) return null;
    const { roles, ...rest } = user;
    const linked = roles[0]?.role;
    const role: AuthRole = linked
      ? {
          id: linked.id,
          name: linked.name,
          isAdmin: linked.isAdmin,
          permissions: parsePermissions(linked.permissions),
        }
      : { id: '', name: '', isAdmin: false, permissions: parsePermissions({}) };
    return { ...rest, role };
  }

  async update(id: string, dto: UpdateUserDto, companyId: string) {
    const current = await this.findById(id, companyId);
    if (dto.email && dto.email !== current.email)
      await this.assertEmailFree(dto.email);

    const data: UpdateUserDto = { ...dto };
    if (dto.password)
      data.password = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    return this.prisma.user.update({
      where: { id },
      data,
      select: publicUserWithRoles,
    });
  }

  async remove(id: string, companyId: string, currentUserId: string) {
    if (id === currentUserId)
      throw new BadRequestException('Você não pode remover o próprio usuário');
    await this.findById(id, companyId);
    await this.prisma.user.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { id };
  }

  async assignRole(userId: string, roleId: string, companyId: string) {
    await this.findById(userId, companyId);
    await this.assertRoleExists(roleId);
    return this.prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId } },
      create: { userId, roleId },
      update: {},
    });
  }

  async removeRole(userId: string, roleId: string, companyId: string) {
    await this.findById(userId, companyId);
    await this.prisma.userRole.deleteMany({ where: { userId, roleId } });
    return { userId, roleId };
  }

  private async assertEmailFree(email: string) {
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) throw new BadRequestException('Email já está em uso');
  }

  private async assertRoleExists(roleId: string) {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      select: { id: true },
    });
    if (!role) throw new NotFoundException('Perfil não encontrado');
  }
}
