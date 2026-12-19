import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  allAreasAt,
  parsePermissions,
  Permissions,
} from '../../common/permissions/permissions';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';

export interface RoleView {
  id: string;
  name: string;
  description: string | null;
  permissions: Permissions;
  isAdmin: boolean;
  isSystem: boolean;
  userCount: number;
}

const WITH_COUNT = {
  _count: { select: { users: { where: { user: { deletedAt: null } } } } },
} satisfies Prisma.RoleInclude;

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  private toView(role: any): RoleView {
    return {
      id: role.id,
      name: role.name,
      description: role.description ?? null,
      permissions: parsePermissions(role.permissions),
      isAdmin: role.isAdmin,
      isSystem: role.isSystem,
      userCount: role._count?.users ?? 0,
    };
  }

  private async load(id: string, companyId: string) {
    const role = await this.prisma.role.findFirst({
      where: { id, companyId },
      include: WITH_COUNT,
    });
    if (!role) throw new NotFoundException('Perfil não encontrado');
    return role;
  }

  private async guarded<T>(op: () => Promise<T>): Promise<T> {
    try {
      return await op();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException('Já existe um perfil com esse nome');
      }
      throw error;
    }
  }

  async findAll(companyId: string): Promise<RoleView[]> {
    const roles = await this.prisma.role.findMany({
      where: { companyId },
      include: WITH_COUNT,
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
    return roles.map((r) => this.toView(r));
  }

  async findOne(id: string, companyId: string): Promise<RoleView> {
    return this.toView(await this.load(id, companyId));
  }

  async create(dto: CreateRoleDto, companyId: string): Promise<RoleView> {
    // An admin role always has full access: basedOn and permissions do not apply to it.
    const isAdmin = dto.isAdmin === true;
    const base = !isAdmin && dto.basedOn ? await this.load(dto.basedOn, companyId) : null;
    const permissions = isAdmin
      ? allAreasAt('edit')
      : { ...parsePermissions(base?.permissions), ...(dto.permissions ?? {}) };
    const role = await this.guarded(() =>
      this.prisma.role.create({
        data: {
          companyId,
          name: dto.name,
          description: dto.description,
          permissions,
          isAdmin,
          isSystem: false,
        },
        include: WITH_COUNT,
      })
    );
    return this.toView(role);
  }

  async update(
    id: string,
    dto: UpdateRoleDto,
    companyId: string
  ): Promise<RoleView> {
    const current = await this.load(id, companyId);
    if (current.isSystem) {
      throw new BadRequestException('O perfil Administrador não pode ser alterado');
    }
    const data: Prisma.RoleUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.description !== undefined) data.description = dto.description;
    // An admin role's grid stays at full access; only name and description change.
    if (dto.permissions !== undefined && !current.isAdmin) {
      data.permissions = {
        ...parsePermissions(current.permissions),
        ...dto.permissions,
      };
    }
    const role = await this.guarded(() =>
      this.prisma.role.update({ where: { id }, data, include: WITH_COUNT })
    );
    return this.toView(role);
  }

  async remove(id: string, companyId: string): Promise<{ id: string }> {
    const current = await this.load(id, companyId);
    if (current.isSystem) {
      throw new BadRequestException('O perfil Administrador não pode ser removido');
    }
    const inUse = current._count.users;
    if (inUse > 0) {
      throw new BadRequestException(`Perfil em uso por ${inUse} usuário(s)`);
    }
    await this.prisma.role.delete({ where: { id } });
    return { id };
  }
}
