import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthUser } from '../decorators/current-user.decorator';

export const ROLES_KEY = 'roles';

/** Restricts a route (or controller) to users holding at least one of the given role names. */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    // Case-insensitive: the seed creates "ADMIN" while self-registration creates "admin".
    const requiredNames = required.map((r) => r.toLowerCase());
    const user: AuthUser | undefined = context.switchToHttp().getRequest().user;
    if (user?.roles?.some((role) => requiredNames.includes(role.toLowerCase())))
      return true;

    throw new ForbiddenException('Permissão insuficiente');
  }
}
