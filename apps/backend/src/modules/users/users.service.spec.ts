import { BadRequestException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(({ data }) => Promise.resolve({ id: 'new', ...data })),
      update: jest.fn(),
    },
  };
  const service = new UsersService(prisma as any);

  beforeEach(() => jest.clearAllMocks());

  it('hashes the password and forces the caller company on create', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await service.create(
      {
        email: 'a@b.com',
        password: 'secret123',
        firstName: 'A',
        lastName: 'B',
        companyId: 'evil',
      } as any,
      'company-a'
    );

    const { data, select } = prisma.user.create.mock.calls[0][0];
    expect(data.companyId).toBe('company-a');
    expect(data.password).not.toBe('secret123');
    expect(await bcrypt.compare('secret123', data.password)).toBe(true);
    // The response projection never includes secrets.
    expect(select.password).toBeUndefined();
    expect(select.mfaSecret).toBeUndefined();
  });

  it('rejects a duplicate email', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'other' });
    await expect(
      service.create(
        {
          email: 'a@b.com',
          password: 'x'.repeat(8),
          firstName: 'A',
          lastName: 'B',
        } as any,
        'c'
      )
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('scopes findById to the company and excludes deleted users', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(service.findById('u1', 'company-a')).rejects.toBeInstanceOf(
      NotFoundException
    );
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u1', companyId: 'company-a', deletedAt: null },
      })
    );
  });

  it('does not let a user delete themselves', async () => {
    await expect(
      service.remove('u1', 'company-a', 'u1')
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
