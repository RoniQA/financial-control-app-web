import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface User {
  id: string
  email: string
  firstName: string
  lastName: string
  companyId: string
}

interface AuthState {
  user: User | null
  accessToken: string | null
  refreshToken: string | null
  isAuthenticated: boolean
  login: (user: User, accessToken: string, refreshToken: string) => void
  logout: () => void
  updateTokens: (accessToken: string, refreshToken: string) => void
}

/**
 * Data from the frontend-only build. Kept on logout on purpose: the user may still
 * need to export it and import it through Settings > Backup.
 */
export const LEGACY_LOCAL_DB_KEY = 'gestus-local-db-v1'

const signedOut = { user: null, accessToken: null, refreshToken: null, isAuthenticated: false }

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      ...signedOut,
      login: (user, accessToken, refreshToken) => set({ user, accessToken, refreshToken, isAuthenticated: true }),
      logout: () => set(signedOut),
      updateTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
    }),
    {
      // New key: the frontend-only build stored a fake session under "auth-storage-v1".
      name: 'auth-storage-v2',
      partialize: ({ user, accessToken, refreshToken, isAuthenticated }) => ({
        user,
        accessToken,
        refreshToken,
        isAuthenticated,
      }),
    },
  ),
)
