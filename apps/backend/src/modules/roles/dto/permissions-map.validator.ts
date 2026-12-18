import { registerDecorator, ValidationOptions } from 'class-validator';
import { AREAS, LEVELS } from '../../../common/permissions/permissions';

export function isPermissionsMap(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value as Record<string, unknown>).every(
    ([area, level]) =>
      (AREAS as readonly string[]).includes(area) &&
      (LEVELS as readonly unknown[]).includes(level)
  );
}

export function IsPermissionsMap(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isPermissionsMap',
      target: target.constructor,
      propertyName,
      options: {
        message: `permissions deve mapear áreas (${AREAS.join(', ')}) para níveis (${LEVELS.join(', ')})`,
        ...options,
      },
      validator: { validate: isPermissionsMap },
    });
}
