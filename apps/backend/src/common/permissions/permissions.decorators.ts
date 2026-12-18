import { SetMetadata } from '@nestjs/common';
import { Area, Level } from './permissions';

export const PERMISSION_KEY = 'permission';
export const ADMIN_KEY = 'requireAdmin';
export const ANY_AUTH_KEY = 'anyAuthenticated';

export interface PermissionRequirement {
  areas: Area[];
  level: Level;
}

/** An array of areas means "any of these areas". */
export const RequirePermission = (area: Area | Area[], level: Level) =>
  SetMetadata(PERMISSION_KEY, {
    areas: Array.isArray(area) ? area : [area],
    level,
  } satisfies PermissionRequirement);

export const RequireAdmin = () => SetMetadata(ADMIN_KEY, true);

/** Explicitly allows any authenticated user (overrides a class-level requirement). */
export const AnyAuthenticated = () => SetMetadata(ANY_AUTH_KEY, true);
