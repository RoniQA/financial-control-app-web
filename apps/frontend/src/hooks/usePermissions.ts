import { useAuthStore } from '../stores/authStore'
import { can as canDo, type Area, type Level } from '../lib/permissions'

export function usePermissions() {
  const role = useAuthStore((s) => s.user?.role ?? null)
  return {
    role,
    isAdmin: role?.isAdmin ?? false,
    can: (area: Area, level: Level) => canDo(role, area, level),
  }
}
