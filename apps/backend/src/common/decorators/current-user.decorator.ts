import { createParamDecorator, ExecutionContext } from '@nestjs/common';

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
  roles: string[];
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest().user
);
