import { describe, it, expect } from 'vitest'
import { buildPermissions, validatePasswordChange } from './settingsForms'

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
