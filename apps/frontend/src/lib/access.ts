import { can, type Area, type RoleInfo } from './permissions'

/** Keeps items with no area, or whose area the role can at least view. */
export function filterByViewAccess<T extends { area?: Area }>(items: T[], role: RoleInfo | null | undefined): T[] {
  return items.filter((item) => !item.area || can(role, item.area, 'view'))
}
