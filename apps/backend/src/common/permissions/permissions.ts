// Sem dependências de Nest ou Prisma: prisma/seed.ts também importa este arquivo.

export const AREAS = ['produtos', 'estoque', 'parceiros', 'pedidos', 'financeiro', 'relatorios'] as const;
export const LEVELS = ['none', 'view', 'edit'] as const;

export type Area = (typeof AREAS)[number];
export type Level = (typeof LEVELS)[number];
export type Permissions = Record<Area, Level>;

export const ADMIN_ROLE_NAME = 'Administrador';

export function parsePermissions(raw: unknown): Permissions {
  const result = {} as Permissions;
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  for (const area of AREAS) {
    const value = source[area];
    result[area] = (LEVELS as readonly unknown[]).includes(value) ? (value as Level) : 'none';
  }
  return result;
}

export function hasLevel(perms: Permissions, area: Area, level: Level): boolean {
  return LEVELS.indexOf(perms[area]) >= LEVELS.indexOf(level);
}

export const allAreasAt = (level: Level): Permissions => parsePermissions(Object.fromEntries(AREAS.map((a) => [a, level])));

export interface DefaultRole {
  name: string;
  description: string;
  permissions: Permissions;
  isAdmin: boolean;
  isSystem: boolean;
}

export const DEFAULT_ROLES: ReadonlyArray<DefaultRole> = [
  {
    name: ADMIN_ROLE_NAME,
    description: 'Acesso total, incluindo usuários, perfis e backup.',
    permissions: allAreasAt('edit'),
    isAdmin: true,
    isSystem: true,
  },
  {
    name: 'Financeiro',
    description: 'Gerencia o financeiro e consulta as demais áreas.',
    permissions: { ...allAreasAt('view'), financeiro: 'edit' },
    isAdmin: false,
    isSystem: false,
  },
  {
    name: 'Estoque',
    description: 'Gerencia produtos e estoque; consulta parceiros, pedidos e relatórios.',
    permissions: { ...allAreasAt('view'), produtos: 'edit', estoque: 'edit', financeiro: 'none' },
    isAdmin: false,
    isSystem: false,
  },
  {
    name: 'Vendas',
    description: 'Gerencia parceiros e pedidos; consulta produtos, estoque e relatórios.',
    permissions: { ...allAreasAt('view'), parceiros: 'edit', pedidos: 'edit', financeiro: 'none' },
    isAdmin: false,
    isSystem: false,
  },
  {
    name: 'Somente consulta',
    description: 'Apenas visualiza todas as áreas, sem alterar nada.',
    permissions: allAreasAt('view'),
    isAdmin: false,
    isSystem: false,
  },
];

export function defaultRolesData(companyId: string) {
  return DEFAULT_ROLES.map((role) => ({ ...role, permissions: { ...role.permissions }, companyId }));
}
