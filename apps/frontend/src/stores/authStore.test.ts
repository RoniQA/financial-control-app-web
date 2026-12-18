import { describe, it, expect, beforeEach } from 'vitest'
import { queryClient } from '../lib/queryClient'
import { useAuthStore, type User } from './authStore'

const anotherCompanyUser: User = {
  id: 'u2',
  email: 'b@b.com',
  firstName: 'B',
  lastName: 'B',
  companyId: 'company-b',
}

// Cached lists belong to whoever was signed in; the next account must never see them.
describe('authStore clears cached API data when the account changes', () => {
  beforeEach(() => {
    queryClient.clear()
    queryClient.setQueryData(['partners'], [{ id: 'partner-of-company-a' }])
  })

  it('on logout', () => {
    useAuthStore.getState().logout()
    expect(queryClient.getQueryData(['partners'])).toBeUndefined()
  })

  it('on login', () => {
    useAuthStore.getState().login(anotherCompanyUser, 'access', 'refresh')
    expect(queryClient.getQueryData(['partners'])).toBeUndefined()
  })

  it('keeps the cache when only the profile is refreshed', () => {
    useAuthStore.getState().setUser(anotherCompanyUser)
    expect(queryClient.getQueryData(['partners'])).toEqual([{ id: 'partner-of-company-a' }])
  })
})
