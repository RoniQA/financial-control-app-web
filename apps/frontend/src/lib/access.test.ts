import { describe, it, expect } from 'vitest'
import { filterByViewAccess } from './access'
import type { RoleInfo } from './permissions'

const role: RoleInfo = {
  id: 'r1',
  name: 'Vendedor',
  isAdmin: false,
  permissions: { produtos: 'view', estoque: 'none', parceiros: 'edit', pedidos: 'edit', financeiro: 'none', relatorios: 'none' },
}
const items = [
  { name: 'Dashboard' },
  { name: 'Produtos', area: 'produtos' as const },
  { name: 'Estoque', area: 'estoque' as const },
  { name: 'Parceiros', area: 'parceiros' as const },
  { name: 'Financeiro', area: 'financeiro' as const },
]

describe('filterByViewAccess', () => {
  it('keeps arealess items and areas with view or edit', () => {
    expect(filterByViewAccess(items, role).map((i) => i.name)).toEqual(['Dashboard', 'Produtos', 'Parceiros'])
  })
  it('keeps only arealess items while role is not loaded', () => {
    expect(filterByViewAccess(items, null).map((i) => i.name)).toEqual(['Dashboard'])
  })
})
