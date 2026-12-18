import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AREAS, Permissions } from './permissions';
import {
  AnyAuthenticated,
  RequireAdmin,
  RequirePermission,
} from './permissions.decorators';
import { PermissionsGuard } from './permissions.guard';

const perms = (over: Partial<Permissions> = {}, base: 'none' | 'edit' = 'none'): Permissions =>
  ({
    ...Object.fromEntries(AREAS.map((a) => [a, base])),
    ...over,
  }) as Permissions;

class Ctrl {
  @RequirePermission('produtos', 'edit')
  edit() {}
  @RequirePermission(['produtos', 'pedidos', 'estoque'], 'view')
  anyOf() {}
  @RequireAdmin()
  admin() {}
  @AnyAuthenticated()
  open() {}
  plain() {}
}

@RequireAdmin()
class AdminCtrl {
  @AnyAuthenticated()
  open() {}
  closed() {}
}

@RequireAdmin()
class AdminWithPermCtrl {
  @RequirePermission('produtos', 'edit')
  edit() {}
}

@RequirePermission('produtos', 'edit')
class PermWithAdminCtrl {
  @RequireAdmin()
  admin() {}
}

const ctx = (cls: any, handler: string, role?: any): ExecutionContext =>
  ({
    getHandler: () => cls.prototype[handler],
    getClass: () => cls,
    switchToHttp: () => ({
      getRequest: () => ({ user: role ? { role } : undefined }),
    }),
  }) as any;

const role = (permissions: Permissions, isAdmin = false) => ({
  id: 'r',
  name: 'x',
  isAdmin,
  permissions,
});

describe('PermissionsGuard', () => {
  const guard = new PermissionsGuard(new Reflector());
  const MSG = 'Seu perfil não permite esta ação';

  it('rejects view when edit is required', () => {
    expect(() =>
      guard.canActivate(ctx(Ctrl, 'edit', role(perms({ produtos: 'view' }))))
    ).toThrow(new ForbiddenException(MSG));
  });

  it('allows edit when edit is required', () => {
    expect(
      guard.canActivate(ctx(Ctrl, 'edit', role(perms({ produtos: 'edit' }))))
    ).toBe(true);
  });

  it('allows any of several areas', () => {
    expect(
      guard.canActivate(ctx(Ctrl, 'anyOf', role(perms({ pedidos: 'view' }))))
    ).toBe(true);
  });

  it('rejects when none of the areas match', () => {
    expect(() => guard.canActivate(ctx(Ctrl, 'anyOf', role(perms())))).toThrow(
      new ForbiddenException(MSG)
    );
  });

  it('requires isAdmin for RequireAdmin', () => {
    expect(() =>
      guard.canActivate(ctx(Ctrl, 'admin', role(perms({}, 'edit'), false)))
    ).toThrow(new ForbiddenException(MSG));
    expect(guard.canActivate(ctx(Ctrl, 'admin', role(perms(), true)))).toBe(true);
  });

  it('allows routes without metadata', () => {
    expect(guard.canActivate(ctx(Ctrl, 'plain', role(perms())))).toBe(true);
  });

  it('handler decorator overrides class decorator', () => {
    expect(guard.canActivate(ctx(AdminCtrl, 'open', role(perms())))).toBe(true);
    expect(() => guard.canActivate(ctx(AdminCtrl, 'closed', role(perms())))).toThrow(
      ForbiddenException
    );
  });

  it('handler permission overrides class admin requirement', () => {
    expect(
      guard.canActivate(
        ctx(AdminWithPermCtrl, 'edit', role(perms({ produtos: 'edit' })))
      )
    ).toBe(true);
  });

  it('handler admin requirement overrides class permission', () => {
    expect(() =>
      guard.canActivate(
        ctx(PermWithAdminCtrl, 'admin', role(perms({ produtos: 'edit' })))
      )
    ).toThrow(new ForbiddenException(MSG));
  });

  it('rejects when there is no user on a protected route', () => {
    expect(() => guard.canActivate(ctx(Ctrl, 'admin'))).toThrow(
      new ForbiddenException(MSG)
    );
  });
});
