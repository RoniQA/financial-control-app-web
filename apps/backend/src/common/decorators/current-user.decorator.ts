import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Permissions } from '../permissions/permissions';

export interface AuthRole {
  id: string;
  name: string;
  isAdmin: boolean;
  permissions: Permissions;
}

/**
 * Authenticated user as built by JwtStrategy.validate.
 * companyId always comes from the database, never from the request body.
 */
export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  companyId: string;
  role: AuthRole;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest().user
);
