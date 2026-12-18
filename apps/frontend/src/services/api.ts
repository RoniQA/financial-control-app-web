import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios'
import toast from 'react-hot-toast'
import { useAuthStore } from '../stores/authStore'

/**
 * Same origin by default: in production the backend serves this SPA, and in
 * development Vite proxies /api to the backend (see vite.config.ts).
 */
export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api'

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const { accessToken } = useAuthStore.getState()
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

type RetriableRequest = InternalAxiosRequestConfig & { _retry?: boolean }

// Concurrent 401s share one refresh call instead of each sending their own.
let refreshing: Promise<string | null> | null = null

async function refreshAccessToken(): Promise<string | null> {
  const { refreshToken, updateTokens, logout } = useAuthStore.getState()
  if (!refreshToken) {
    logout()
    return null
  }
  try {
    const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken })
    updateTokens(data.accessToken, data.refreshToken)
    return data.accessToken
  } catch {
    logout()
    return null
  }
}

// At most one profile refresh in flight after a 403 (the role may have changed).
let refreshingProfile: Promise<void> | null = null

async function refreshProfileAfterForbidden(): Promise<void> {
  try {
    const { data } = await api.get('/auth/profile')
    useAuthStore.getState().setUser(data)
  } catch {
    // swallowed: a 401 is handled by the 401 flow
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetriableRequest | undefined
    const isAuthCall = original?.url?.startsWith('/auth/')

    if (error.response?.status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true
      refreshing ??= refreshAccessToken().finally(() => {
        refreshing = null
      })
      const token = await refreshing
      if (token) {
        original.headers.Authorization = `Bearer ${token}`
        return api(original)
      }
      // logout() flips isAuthenticated; the router then sends the user to /login.
    }

    if (error.response?.status === 403 && !isAuthCall) {
      toast.error('Seu perfil não permite esta ação')
      refreshingProfile ??= refreshProfileAfterForbidden().finally(() => {
        refreshingProfile = null
      })
    }

    return Promise.reject(error)
  },
)

/** Best human-readable message from an API error (Nest returns string or string[]). */
export function apiErrorMessage(error: unknown, fallback: string): string {
  const message = (error as AxiosError<{ message?: string | string[] }>)?.response?.data?.message
  if (Array.isArray(message)) return message.join('\n')
  return message || fallback
}

export default api
