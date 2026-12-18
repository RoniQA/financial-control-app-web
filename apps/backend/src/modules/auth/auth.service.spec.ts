import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

describe('AuthService.changePassword', () => {
  const prisma: any = {
    user: {
      findFirst: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  const service = new AuthService({} as any, {} as any, {} as any, prisma);

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      password: await bcrypt.hash('atual-123', 4),
    });
  });

  it('rejects a wrong current password', async () => {
    await expect(
      service.changePassword('u1', {
        currentPassword: 'errada-123',
        newPassword: 'nova-senha-1',
      })
    ).rejects.toThrow(new BadRequestException('Senha atual incorreta'));
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('stores a new hash when the current password matches', async () => {
    await service.changePassword('u1', {
      currentPassword: 'atual-123',
      newPassword: 'nova-senha-1',
    });
    const { where, data } = prisma.user.update.mock.calls[0][0];
    expect(where).toEqual({ id: 'u1' });
    expect(data.password).not.toBe('nova-senha-1');
    expect(await bcrypt.compare('nova-senha-1', data.password)).toBe(true);
  });
});
