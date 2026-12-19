import api from './api'
import { useAuthStore, type User } from '../stores/authStore'

export interface LoginRequest {
  email: string
  password: string
}

export interface LoginResponse {
  accessToken: string
  refreshToken: string
  user: User
}

export const authService = {
  login: async (data: LoginRequest): Promise<LoginResponse> => {
    const response = await api.post('/auth/login', data)
    return response.data
  },

  refreshToken: async (refreshToken: string) => {
    const response = await api.post('/auth/refresh', { refreshToken })
    return response.data
  },

  getProfile: async () => {
    const response = await api.get('/auth/profile')
    return response.data
  },

  changePassword: async (currentPassword: string, newPassword: string): Promise<void> => {
    await api.patch('/auth/me/password', { currentPassword, newPassword })
  },

  /** Reloads the user (and role) from the server. Failures are swallowed: an expired token is refreshed and retried by the 401 interceptor. */
  refreshProfile: async (): Promise<void> => {
    try {
      const { data } = await api.get<User>('/auth/profile')
      useAuthStore.getState().setUser(data)
    } catch {
      // ignore
    }
  },
}

