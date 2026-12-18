import { describe, it, expect } from 'vitest'
import { can, type RoleInfo, type Permissions } from './permissions'

const base: Permissions = {
  produtos: 'none',
  estoque: 'none',
  parceiros: 'none',
  pedidos: 'none',
  financeiro: 'none',
  relatorios: 'none',
}

const role = (permissions: Partial<Permissions>, isAdmin = false): RoleInfo => ({
  id: 'r1',
  name: 'Teste',
  isAdmin,
  permissions: { ...base, ...permissions },
})

describe('can', () => {
  it('nega quando não há perfil', () => {
    expect(can(null, 'produtos', 'view')).toBe(false)
    expect(can(undefined, 'produtos', 'view')).toBe(false)
  })

  it('edit inclui view', () => {
    expect(can(role({ produtos: 'edit' }), 'produtos', 'view')).toBe(true)
    expect(can(role({ produtos: 'edit' }), 'produtos', 'edit')).toBe(true)
  })

  it('view não inclui edit', () => {
    expect(can(role({ estoque: 'view' }), 'estoque', 'edit')).toBe(false)
    expect(can(role({ estoque: 'view' }), 'estoque', 'view')).toBe(true)
  })

  it('none nega view', () => {
    expect(can(role({ pedidos: 'none' }), 'pedidos', 'view')).toBe(false)
  })

  it('isAdmin não muda o resultado: a grade manda', () => {
    expect(can(role({ financeiro: 'none' }, true), 'financeiro', 'view')).toBe(false)
    expect(can(role({ financeiro: 'edit' }, false), 'financeiro', 'edit')).toBe(true)
  })
})
