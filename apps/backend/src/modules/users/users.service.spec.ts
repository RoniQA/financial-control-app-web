import { BadRequestException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { UsersService } from './users.service';

const RULE_SELF = 'Você não pode alterar o próprio perfil ou desativar a si mesmo';
const RULE_ADMIN = 'A empresa precisa de pelo menos um administrador ativo';

const adminRole = { id: 'r-admin', name: 'Administrador', isAdmin: true };
const otherAdminRole = { id: 'r-admin2', name: 'Diretoria', isAdmin: true };
const salesRole = { id: 'r-sales', name: 'Vendas', isAdmin: false };

/** A user row as returned by findFirst with the public select (roles relation included). */
const userRow = (id: string, role: any, extra: any = {}) => ({
  id,
  email: `${id}@a.com`,
  firstName: id,
  lastName: 'A',
  phone: null,
  isActive: true,
  companyId: 'company-a',
  roles: role ? [{ role }] : [],
  ...extra,
});

describe('UsersService', () => {
  const prisma: any = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(({ data }) => Promise.resolve({ id: 'new', ...data })),
      update: jest.fn(({ where, data }) =>
        Promise.resolve({ id: where.id, ...data })
      ),
    },
    role: { findFirst: jest.fn() },
    userRole: {
      create: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn((fn) => fn(prisma)),
  };
  const service = new UsersService(prisma);

  beforeEach(() => jest.clearAllMocks());

  const validCreate = {
    email: 'a@b.com',
    password: 'secret123',
    firstName: 'A',
    lastName: 'B',
    roleId: salesRole.id,
  };

  describe('create', () => {
    it('hashes the password and forces the caller company', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.role.findFirst.mockResolvedValue(salesRole);
      await service.create(
        { ...validCreate, companyId: 'evil' } as any,
        'company-a'
      );

      const { data, select } = prisma.user.create.mock.calls[0][0];
      expect(data.companyId).toBe('company-a');
      expect(data.roleId).toBeUndefined();
      expect(data.password).not.toBe('secret123');
      expect(await bcrypt.compare('secret123', data.password)).toBe(true);
      // The response projection never includes secrets.
      expect(select.password).toBeUndefined();
      expect(select.mfaSecret).toBeUndefined();
    });

    it('rejects a duplicate email', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'other' });
      await expect(
        service.create(validCreate as any, 'c')
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('returns 404 for a role of another company', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.role.findFirst.mockResolvedValue(null);
      await expect(
        service.create({ ...validCreate, roleId: 'role-b' } as any, 'company-a')
      ).rejects.toThrow(new NotFoundException('Perfil não encontrado'));
      expect(prisma.role.findFirst.mock.calls[0][0].where).toEqual({
        id: 'role-b',
        companyId: 'company-a',
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('creates the user and the role link in a transaction', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.role.findFirst.mockResolvedValue(salesRole);
      const result = await service.create(validCreate as any, 'company-a');

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.userRole.create).toHaveBeenCalledWith({
        data: { userId: 'new', roleId: salesRole.id },
      });
      expect(result.role).toEqual(salesRole);
      expect((result as any).roles).toBeUndefined();
    });
  });

  describe('read', () => {
    it('scopes findById to the company and excludes deleted users', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      await expect(
        service.findById('u1', 'company-a')
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'u1', companyId: 'company-a', deletedAt: null },
        })
      );
    });

    it('returns a single role instead of the roles list', async () => {
      prisma.user.findMany.mockResolvedValue([
        userRow('u1', adminRole),
        userRow('u2', null),
      ]);
      const [first, second] = await service.findAll('company-a');
      expect(first.role).toEqual(adminRole);
      expect((first as any).roles).toBeUndefined();
      expect(second.role).toBeNull();
    });
  });

  describe('update', () => {
    it('rejects changing the own role', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow('me', adminRole));
      await expect(
        service.update('me', { roleId: salesRole.id }, 'company-a', 'me')
      ).rejects.toThrow(new BadRequestException(RULE_SELF));
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('rejects deactivating oneself', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow('me', adminRole));
      await expect(
        service.update('me', { isActive: false }, 'company-a', 'me')
      ).rejects.toThrow(new BadRequestException(RULE_SELF));
    });

    it('allows editing own name and resending the same role/status', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow('me', adminRole));
      await service.update(
        'me',
        { firstName: 'Novo', roleId: adminRole.id, isActive: true },
        'company-a',
        'me'
      );
      expect(prisma.user.update).toHaveBeenCalled();
      expect(prisma.userRole.deleteMany).not.toHaveBeenCalled();
    });

    it('deactivates an admin when another active admin remains', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow('a2', adminRole));
      prisma.user.count.mockResolvedValue(1);
      await service.update('a2', { isActive: false }, 'company-a', 'me');

      const countWhere = prisma.user.count.mock.calls[0][0].where;
      expect(countWhere).toMatchObject({
        companyId: 'company-a',
        isActive: true,
        deletedAt: null,
        id: { not: 'a2' },
        roles: { some: { role: { isAdmin: true } } },
      });
      expect(prisma.user.update.mock.calls[0][0].data.isActive).toBe(false);
    });

    it('rejects demoting the only active admin (other admin is inactive)', async () => {
      // Caller is an inactive admin's peer: target a1 is the only active admin.
      prisma.user.findFirst.mockResolvedValue(userRow('a1', adminRole));
      prisma.role.findFirst.mockResolvedValue(salesRole);
      prisma.user.count.mockResolvedValue(0);
      await expect(
        service.update('a1', { roleId: salesRole.id }, 'company-a', 'a2')
      ).rejects.toThrow(new BadRequestException(RULE_ADMIN));
      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.userRole.create).not.toHaveBeenCalled();
    });

    it('treats a custom admin role as admin for the last-admin rule', async () => {
      const customAdmin = { id: 'r-gerente', name: 'Gerente', isAdmin: true };
      prisma.user.findFirst.mockResolvedValue(userRow('a1', customAdmin));
      prisma.role.findFirst.mockResolvedValue(salesRole);
      prisma.user.count.mockResolvedValue(0);
      await expect(
        service.update('a1', { roleId: salesRole.id }, 'company-a', 'a2')
      ).rejects.toThrow(new BadRequestException(RULE_ADMIN));
      expect(prisma.userRole.create).not.toHaveBeenCalled();
    });

    it('swaps the role with deleteMany + create', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow('u2', salesRole));
      prisma.role.findFirst.mockResolvedValue(otherAdminRole);
      const result = await service.update(
        'u2',
        { roleId: otherAdminRole.id },
        'company-a',
        'me'
      );
      expect(prisma.user.count).not.toHaveBeenCalled();
      expect(prisma.userRole.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'u2' },
      });
      expect(prisma.userRole.create).toHaveBeenCalledWith({
        data: { userId: 'u2', roleId: otherAdminRole.id },
      });
      expect(result.role).toEqual(otherAdminRole);
    });

    it('returns 404 for a role of another company', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow('u2', salesRole));
      prisma.role.findFirst.mockResolvedValue(null);
      await expect(
        service.update('u2', { roleId: 'role-b' }, 'company-a', 'me')
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove', () => {
    it('does not let a user delete themselves', async () => {
      await expect(
        service.remove('u1', 'company-a', 'u1')
      ).rejects.toThrow(
        new BadRequestException('Você não pode remover o próprio usuário')
      );
    });

    it('rejects removing the only active admin', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow('a1', adminRole));
      prisma.user.count.mockResolvedValue(0);
      await expect(
        service.remove('a1', 'company-a', 'someone-else')
      ).rejects.toThrow(new BadRequestException(RULE_ADMIN));
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('soft-deletes a non-admin without counting admins', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow('u2', salesRole));
      await service.remove('u2', 'company-a', 'me');
      expect(prisma.user.count).not.toHaveBeenCalled();
      expect(prisma.user.update.mock.calls[0][0].data).toMatchObject({
        isActive: false,
        deletedAt: expect.any(Date),
      });
    });
  });

  describe('resetPassword', () => {
    it('stores a hash and clears the lock counters', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow('u2', salesRole));
      await service.resetPassword('u2', 'nova-senha-1', 'company-a');
      const { where, data } = prisma.user.update.mock.calls[0][0];
      expect(where).toEqual({ id: 'u2' });
      expect(data.password).not.toBe('nova-senha-1');
      expect(await bcrypt.compare('nova-senha-1', data.password)).toBe(true);
      expect(data.failedLogins).toBe(0);
      expect(data.lockedUntil).toBeNull();
    });

    it('is scoped to the company', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      await expect(
        service.resetPassword('u-b', 'nova-senha-1', 'company-a')
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
