import api from './api'
import type { Permissions } from '../lib/permissions'

export interface CompanyRole {
  id: string
  name: string
  description?: string | null
  permissions: Permissions
  isAdmin: boolean
  isSystem: boolean
  userCount: number
}

export interface CreateRoleInput {
  name: string
  description?: string
  basedOn?: string
  permissions?: Permissions
  isAdmin?: boolean
}

export interface UpdateRoleInput {
  name?: string
  description?: string
  permissions?: Permissions
}

export const rolesService = {
  list: async (): Promise<CompanyRole[]> => (await api.get('/roles')).data,
  create: async (data: CreateRoleInput): Promise<CompanyRole> => (await api.post('/roles', data)).data,
  update: async (id: string, data: UpdateRoleInput): Promise<CompanyRole> =>
    (await api.patch(`/roles/${id}`, data)).data,
  remove: async (id: string): Promise<void> => {
    await api.delete(`/roles/${id}`)
  },
}
