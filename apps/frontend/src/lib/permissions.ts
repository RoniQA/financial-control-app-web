export type Area = 'produtos' | 'estoque' | 'parceiros' | 'pedidos' | 'financeiro' | 'relatorios'
export type Level = 'none' | 'view' | 'edit'
export type Permissions = Record<Area, Level>

export interface RoleInfo {
  id: string
  name: string
  isAdmin: boolean
  permissions: Permissions
}

export const AREA_LABELS: Record<Area, string> = {
  produtos: 'Produtos',
  estoque: 'Estoque',
  parceiros: 'Parceiros',
  pedidos: 'Pedidos',
  financeiro: 'Financeiro',
  relatorios: 'Relatórios',
}

export const LEVEL_LABELS: Record<Level, string> = {
  none: 'Nenhum',
  view: 'Ver',
  edit: 'Ver e editar',
}

const ORDER: Record<Level, number> = { none: 0, view: 1, edit: 2 }

/** Same level ordering as the backend: none < view < edit. The grid decides; isAdmin is not special-cased. */
export function can(role: RoleInfo | null | undefined, area: Area, level: Level): boolean {
  const granted = role?.permissions?.[area]
  if (!granted) return false
  return ORDER[granted] >= ORDER[level]
}
