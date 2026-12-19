import { describe, it, expect } from 'vitest'
import { isCredentialCall } from './api'

describe('isCredentialCall', () => {
  it('true para endpoints de credencial', () => {
    expect(isCredentialCall('/auth/login')).toBe(true)
    expect(isCredentialCall('/auth/refresh')).toBe(true)
  })
  it('false para endpoints autenticados', () => {
    expect(isCredentialCall('/auth/profile')).toBe(false)
    expect(isCredentialCall('/auth/register')).toBe(false)
    expect(isCredentialCall('/auth/me/password')).toBe(false)
    expect(isCredentialCall('/products')).toBe(false)
    expect(isCredentialCall(undefined)).toBe(false)
  })
})
