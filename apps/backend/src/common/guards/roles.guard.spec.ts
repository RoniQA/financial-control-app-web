import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

function context(roles: string[] | undefined) {
  return {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({
      getRequest: () => ({ user: roles ? { roles } : undefined }),
    }),
  } as any;
}

describe('RolesGuard', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);

  it('allows routes without @Roles', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(context([]))).toBe(true);
  });

  it('matches role names case-insensitively (seed "ADMIN" vs register "admin")', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin']);
    expect(guard.canActivate(context(['ADMIN']))).toBe(true);
  });

  it('forbids users without the role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin']);
    expect(() => guard.canActivate(context(['VENDAS']))).toThrow(
      ForbiddenException
    );
    expect(() => guard.canActivate(context(undefined))).toThrow(
      ForbiddenException
    );
  });
});
