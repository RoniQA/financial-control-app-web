import { AuthRole } from '../../common/decorators/current-user.decorator';
import { parsePermissions } from '../../common/permissions/permissions';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

import { PrismaService } from '../../database/prisma.service';
import { publicUserSelect } from '../../common/selects';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

export const BCRYPT_ROUNDS = 12;

export const SELF_CHANGE_MESSAGE =
  'Você não pode alterar o próprio perfil ou desativar a si mesmo';
export const LAST_ADMIN_MESSAGE =
  'A empresa precisa de pelo menos um administrador ativo';

const roleSummarySelect = {
  id: true,
  name: true,
  isAdmin: true,
} satisfies Prisma.RoleSelect;

type RoleSummary = { id: string; name: string; isAdmin: boolean };

const publicUserWithRole = {
  ...publicUserSelect,
  roles: { take: 1, select: { role: { select: roleSummarySelect } } },
} satisfies Prisma.UserSelect;

/** Replaces the `roles` link list with the user's single role (or null). */
function toPublicUser<T extends { roles: { role: RoleSummary }[] }>(user: T) {
  const { roles, ...rest } = user;
  return { ...rest, role: roles[0]?.role ?? null };
}

/** Serializable so two concurrent demotions cannot both see "another admin remains". */
const ADMIN_TX_OPTIONS = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUserDto, companyId: string) {
    await this.assertEmailFree(dto.email);
    const role = await this.findRole(dto.roleId, companyId);
    const { roleId, ...data } = dto;
    const password = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { ...data, password, companyId },
        select: publicUserSelect,
      });
      await tx.userRole.create({ data: { userId: user.id, roleId } });
      return { ...user, role };
    });
  }

  async findAll(companyId: string) {
    const users = await this.prisma.user.findMany({
      where: { companyId, deletedAt: null },
      select: publicUserWithRole,
      orderBy: { firstName: 'asc' },
    });
    return users.map(toPublicUser);
  }

  async findById(id: string, companyId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, companyId, deletedAt: null },
      select: publicUserWithRole,
    });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return toPublicUser(user);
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

  async update(
    id: string,
    dto: UpdateUserDto,
    companyId: string,
    currentUserId: string
  ) {
    const current = await this.findById(id, companyId);
    if (dto.email && dto.email !== current.email)
      await this.assertEmailFree(dto.email);

    const changesRole =
      dto.roleId !== undefined && dto.roleId !== current.role?.id;
    const changesActive =
      dto.isActive !== undefined && dto.isActive !== current.isActive;
    if (id === currentUserId && (changesRole || changesActive))
      throw new BadRequestException(SELF_CHANGE_MESSAGE);

    const newRole = changesRole
      ? await this.findRole(dto.roleId!, companyId)
      : current.role;
    const losesActiveAdmin =
      current.isActive &&
      !!current.role?.isAdmin &&
      ((changesRole && !newRole?.isAdmin) ||
        (changesActive && dto.isActive === false));

    const { roleId, ...data } = dto;
    return this.prisma.$transaction(async (tx) => {
      if (losesActiveAdmin) await this.assertOtherActiveAdmin(tx, id, companyId);
      const user = await tx.user.update({
        where: { id },
        data,
        select: publicUserSelect,
      });
      if (changesRole) {
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.userRole.create({ data: { userId: id, roleId: roleId! } });
      }
      return { ...user, role: newRole };
    }, ADMIN_TX_OPTIONS);
  }

  async resetPassword(id: string, password: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.user.update({
      where: { id },
      data: {
        password: await bcrypt.hash(password, BCRYPT_ROUNDS),
        failedLogins: 0,
        lockedUntil: null,
      },
    });
  }

  async remove(id: string, companyId: string, currentUserId: string) {
    if (id === currentUserId)
      throw new BadRequestException('Você não pode remover o próprio usuário');
    const current = await this.findById(id, companyId);
    await this.prisma.$transaction(async (tx) => {
      if (current.isActive && current.role?.isAdmin)
        await this.assertOtherActiveAdmin(tx, id, companyId);
      await tx.user.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
      });
    }, ADMIN_TX_OPTIONS);
    return { id };
  }

  /** Rule 6.4.1: some other active, non-deleted admin must remain in the company. */
  private async assertOtherActiveAdmin(
    tx: Prisma.TransactionClient,
    userId: string,
    companyId: string
  ) {
    const others = await tx.user.count({
      where: {
        companyId,
        isActive: true,
        deletedAt: null,
        id: { not: userId },
        roles: { some: { role: { isAdmin: true } } },
      },
    });
    if (others < 1) throw new BadRequestException(LAST_ADMIN_MESSAGE);
  }

  private async findRole(roleId: string, companyId: string) {
    const role = await this.prisma.role.findFirst({
      where: { id: roleId, companyId },
      select: roleSummarySelect,
    });
    if (!role) throw new NotFoundException('Perfil não encontrado');
    return role;
  }

  private async assertEmailFree(email: string) {
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) throw new BadRequestException('Email já está em uso');
  }
}
