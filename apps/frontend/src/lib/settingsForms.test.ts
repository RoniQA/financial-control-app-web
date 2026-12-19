import { describe, it, expect } from 'vitest'
import { buildPermissions, isGridLocked, newRolePayload, validatePasswordChange } from './settingsForms'

describe('validatePasswordChange', () => {
  it('exige senha atual', () => {
    expect(validatePasswordChange('', 'abcdefgh', 'abcdefgh')).toMatch(/atual/)
  })
  it('exige mínimo de 8 caracteres', () => {
    expect(validatePasswordChange('x', 'abc', 'abc')).toMatch(/8/)
  })
  it('exige confirmação igual', () => {
    expect(validatePasswordChange('x', 'abcdefgh', 'abcdefgi')).toMatch(/confirmação/)
  })
  it('aceita dados válidos', () => {
    expect(validatePasswordChange('x', 'abcdefgh', 'abcdefgh')).toBeNull()
  })
})

describe('buildPermissions', () => {
  it('preenche todas as áreas, com none por padrão', () => {
    const p = buildPermissions({ estoque: 'edit' })
    expect(p.estoque).toBe('edit')
    expect(p.produtos).toBe('none')
    expect(Object.keys(p)).toHaveLength(6)
  })
})

describe('newRolePayload', () => {
  it('perfil de administrador ignora o perfil base', () => {
    expect(newRolePayload('  Gerente ', 'r-1', true)).toEqual({ name: 'Gerente', isAdmin: true })
  })
  it('perfil comum parte do perfil escolhido', () => {
    expect(newRolePayload('Caixa', 'r-1', false)).toEqual({ name: 'Caixa', basedOn: 'r-1' })
    expect(newRolePayload('Caixa', '', false)).toEqual({ name: 'Caixa', basedOn: undefined })
  })
})

describe('isGridLocked', () => {
  it('trava a grade de perfis de administrador e do sistema', () => {
    expect(isGridLocked({ isAdmin: true, isSystem: false })).toBe(true)
    expect(isGridLocked({ isAdmin: false, isSystem: true })).toBe(true)
    expect(isGridLocked({ isAdmin: false, isSystem: false })).toBe(false)
  })
})
