import api from './api'

export interface CompanyUser {
  id: string
  email: string
  firstName: string
  lastName: string
  phone?: string | null
  isActive: boolean
  createdAt: string
  role: { id: string; name: string; isAdmin: boolean } | null
}

export interface CreateUserInput {
  email: string
  password: string
  firstName: string
  lastName: string
  phone?: string
  roleId: string
}

export interface UpdateUserInput {
  roleId?: string
  isActive?: boolean
  firstName?: string
  lastName?: string
  phone?: string
  email?: string
}

export const usersService = {
  list: async (): Promise<CompanyUser[]> => (await api.get('/users')).data,
  create: async (data: CreateUserInput): Promise<CompanyUser> => (await api.post('/users', data)).data,
  update: async (id: string, data: UpdateUserInput): Promise<CompanyUser> =>
    (await api.patch(`/users/${id}`, data)).data,
  resetPassword: async (id: string, password: string): Promise<void> => {
    await api.post(`/users/${id}/reset-password`, { password })
  },
}
