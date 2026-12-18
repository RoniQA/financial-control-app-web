import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthUser } from '../decorators/current-user.decorator';
import { hasLevel } from './permissions';
import {
  ADMIN_KEY,
  ANY_AUTH_KEY,
  PERMISSION_KEY,
  PermissionRequirement,
} from './permissions.decorators';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // The handler's decorator wins over the class's: the first target that
    // declares any of the three keys decides.
    let requireAdmin: boolean | undefined;
    let requirement: PermissionRequirement | undefined;
    for (const target of [context.getHandler(), context.getClass()]) {
      const admin = this.reflector.get<boolean>(ADMIN_KEY, target);
      const perm = this.reflector.get<PermissionRequirement>(PERMISSION_KEY, target);
      const open = this.reflector.get<boolean>(ANY_AUTH_KEY, target);
      if (admin || perm || open) {
        requireAdmin = admin;
        requirement = perm;
        break;
      }
    }
    if (!requireAdmin && !requirement) return true;

    const user: AuthUser | undefined = context.switchToHttp().getRequest().user;
    const role = user?.role;
    const allowed = requireAdmin
      ? role?.isAdmin === true
      : !!role &&
        requirement.areas.some((a) =>
          hasLevel(role.permissions, a, requirement.level)
        );
    if (allowed) return true;
    throw new ForbiddenException('Seu perfil não permite esta ação');
  }
}
