import type { Area, Level, Permissions } from './permissions'

export const AREAS: Area[] = ['produtos', 'estoque', 'parceiros', 'pedidos', 'financeiro', 'relatorios']
export const LEVELS: Level[] = ['none', 'view', 'edit']
export const MIN_PASSWORD = 8

/** Returns a Portuguese error message, or null when the password change is valid. */
export function validatePasswordChange(current: string, next: string, confirm: string): string | null {
  if (!current) return 'Informe a senha atual'
  if (next.length < MIN_PASSWORD) return `A nova senha deve ter no mínimo ${MIN_PASSWORD} caracteres`
  if (next !== confirm) return 'A confirmação não confere com a nova senha'
  return null
}

/** Full permissions map for a PATCH: every area, defaulting to 'none' when the draft lacks it. */
export function buildPermissions(draft: Partial<Permissions>): Permissions {
  const result = {} as Permissions
  for (const area of AREAS) result[area] = draft[area] ?? 'none'
  return result
}
