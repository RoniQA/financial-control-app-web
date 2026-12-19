import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DEFAULT_ROLES } from '../../common/permissions/permissions';
import { RolesService } from './roles.service';

const def = (name: string) => DEFAULT_ROLES.find((r) => r.name === name)!;
const row = (name: string, extra: any = {}) => ({
  id: `r-${name}`,
  companyId: 'company-a',
  name,
  description: null,
  permissions: def(name)?.permissions ?? {},
  isAdmin: def(name)?.isAdmin ?? false,
  isSystem: def(name)?.isSystem ?? false,
  _count: { users: 0 },
  ...extra,
});

describe('RolesService', () => {
  const prisma = {
    role: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(({ data }) =>
        Promise.resolve({ id: 'new', description: null, _count: { users: 0 }, ...data })
      ),
      update: jest.fn(({ data }) =>
        Promise.resolve({ ...row('Estoque'), ...data })
      ),
      delete: jest.fn().mockResolvedValue({}),
    },
  };
  const service = new RolesService(prisma as any);

  beforeEach(() => jest.clearAllMocks());

  it('findAll filters by company, orders and returns views with userCount', async () => {
    prisma.role.findMany.mockResolvedValue([
      row('Administrador', { _count: { users: 3 } }),
    ]);
    const result = await service.findAll('company-a');
    const args = prisma.role.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ companyId: 'company-a' });
    expect(args.orderBy).toEqual([{ isSystem: 'desc' }, { name: 'asc' }]);
    expect(result[0]).toMatchObject({
      name: 'Administrador',
      isAdmin: true,
      userCount: 3,
    });
    expect((result[0] as any)._count).toBeUndefined();
  });

  it('findOne is scoped to the company', async () => {
    prisma.role.findFirst.mockResolvedValue(null);
    await expect(service.findOne('x', 'company-a')).rejects.toBeInstanceOf(
      NotFoundException
    );
    expect(prisma.role.findFirst.mock.calls[0][0].where).toEqual({
      id: 'x',
      companyId: 'company-a',
    });
  });

  it('creates from basedOn with overrides, never admin or system', async () => {
    prisma.role.findFirst.mockResolvedValue(row('Estoque'));
    await service.create(
      { name: 'Novo', basedOn: 'r-Estoque', permissions: { financeiro: 'view' } } as any,
      'company-a'
    );
    expect(prisma.role.findFirst.mock.calls[0][0].where).toEqual({
      id: 'r-Estoque',
      companyId: 'company-a',
    });
    const { data } = prisma.role.create.mock.calls[0][0];
    expect(data).toMatchObject({
      companyId: 'company-a',
      name: 'Novo',
      isAdmin: false,
      isSystem: false,
    });
    expect(data.permissions).toEqual({
      ...def('Estoque').permissions,
      financeiro: 'view',
    });
  });

  it('basedOn the Administrador still yields isAdmin false', async () => {
    prisma.role.findFirst.mockResolvedValue(row('Administrador'));
    await service.create({ name: 'Quase', basedOn: 'r-Administrador' } as any, 'company-a');
    const { data } = prisma.role.create.mock.calls[0][0];
    expect(data.isAdmin).toBe(false);
    expect(data.isSystem).toBe(false);
  });

  it('creates with only the given permissions (rest none) without basedOn', async () => {
    await service.create({ name: 'Vazio', permissions: { pedidos: 'edit' } } as any, 'company-a');
    const { data } = prisma.role.create.mock.calls[0][0];
    expect(data.permissions).toEqual({
      produtos: 'none',
      estoque: 'none',
      parceiros: 'none',
      pedidos: 'edit',
      financeiro: 'none',
      relatorios: 'none',
    });
  });

  it('404 when basedOn belongs to another company', async () => {
    prisma.role.findFirst.mockResolvedValue(null);
    await expect(
      service.create({ name: 'X', basedOn: 'other' } as any, 'company-a')
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.role.create).not.toHaveBeenCalled();
  });

  it('creates an admin role with every area at edit, ignoring permissions and basedOn', async () => {
    await service.create(
      { name: 'Gerente', isAdmin: true, basedOn: 'r-Estoque', permissions: { financeiro: 'none' } } as any,
      'company-a'
    );
    expect(prisma.role.findFirst).not.toHaveBeenCalled();
    const { data } = prisma.role.create.mock.calls[0][0];
    expect(data).toMatchObject({ name: 'Gerente', isAdmin: true, isSystem: false });
    expect(data.permissions).toEqual({
      produtos: 'edit',
      estoque: 'edit',
      parceiros: 'edit',
      pedidos: 'edit',
      financeiro: 'edit',
      relatorios: 'edit',
    });
  });

  it('keeps an admin role grid on update but saves name and description', async () => {
    prisma.role.findFirst.mockResolvedValue(
      row('Gerente', { isAdmin: true, isSystem: false, permissions: {
      produtos: 'edit',
      estoque: 'edit',
      parceiros: 'edit',
      pedidos: 'edit',
      financeiro: 'edit',
      relatorios: 'edit',
    } })
    );
    await service.update(
      'r-Gerente',
      { name: 'Diretoria', description: 'd', permissions: { produtos: 'none' } } as any,
      'company-a'
    );
    const { data } = prisma.role.update.mock.calls[0][0];
    expect(data).toEqual({ name: 'Diretoria', description: 'd' });
  });

  it('rejects update of the system role', async () => {
    prisma.role.findFirst.mockResolvedValue(row('Administrador'));
    await expect(
      service.update('r-Administrador', { name: 'Y' }, 'company-a')
    ).rejects.toThrow('O perfil Administrador não pode ser alterado');
    expect(prisma.role.update).not.toHaveBeenCalled();
  });

  it('updates permissions merging over the stored ones', async () => {
    prisma.role.findFirst.mockResolvedValue(row('Estoque'));
    await service.update('r-Estoque', { permissions: { financeiro: 'view' } } as any, 'company-a');
    const { data } = prisma.role.update.mock.calls[0][0];
    expect(data.permissions).toEqual({
      ...def('Estoque').permissions,
      financeiro: 'view',
    });
    expect(data.isAdmin).toBeUndefined();
    expect(data.isSystem).toBeUndefined();
  });

  it('rejects removal of the system role', async () => {
    prisma.role.findFirst.mockResolvedValue(row('Administrador'));
    await expect(service.remove('r-Administrador', 'company-a')).rejects.toBeInstanceOf(
      BadRequestException
    );
    expect(prisma.role.delete).not.toHaveBeenCalled();
  });

  it('rejects removal of a role in use', async () => {
    prisma.role.findFirst.mockResolvedValue(row('Estoque', { _count: { users: 2 } }));
    await expect(service.remove('r-Estoque', 'company-a')).rejects.toThrow(
      'Perfil em uso por 2 usuário(s)'
    );
    expect(prisma.role.delete).not.toHaveBeenCalled();
  });

  it('removes an unused role', async () => {
    prisma.role.findFirst.mockResolvedValue(row('Estoque'));
    await expect(service.remove('r-Estoque', 'company-a')).resolves.toEqual({
      id: 'r-Estoque',
    });
  });

  it('maps a duplicate name (P2002) to 400', async () => {
    prisma.role.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'x',
      })
    );
    await expect(
      service.create({ name: 'Estoque' } as any, 'company-a')
    ).rejects.toThrow('Já existe um perfil com esse nome');
  });
});
