import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-hot-toast'
import { Plus } from 'lucide-react'
import { Card, CardContent } from '../ui/Card'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { Modal, Field, inputClass } from './Modal'
import { usersService, type CompanyUser, type UpdateUserInput } from '../../services/usersService'
import { rolesService } from '../../services/rolesService'
import { apiErrorMessage } from '../../services/api'
import { usePermissions } from '../../hooks/usePermissions'
import { useAuthStore } from '../../stores/authStore'
import { MIN_PASSWORD } from '../../lib/settingsForms'

export function UsersTab() {
  const { isAdmin } = usePermissions()
  const me = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  const [showAdd, setShowAdd] = useState(false)
  const [resetTarget, setResetTarget] = useState<CompanyUser | null>(null)

  const users = useQuery({ queryKey: ['users'], queryFn: usersService.list, enabled: isAdmin })
  const roles = useQuery({ queryKey: ['roles'], queryFn: rolesService.list, enabled: isAdmin })

  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateUserInput }) => usersService.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      qc.invalidateQueries({ queryKey: ['roles'] })
      toast.success('Usuário atualizado')
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Erro ao atualizar usuário')),
  })

  if (!isAdmin) return null

  return (
    <Card variant="elevated">
      <CardContent className="space-y-4 pt-6">
        <div className="flex justify-end">
          <Button onClick={() => setShowAdd(true)} icon={<Plus className="h-4 w-4" />}>
            Adicionar usuário
          </Button>
        </div>
        {users.isLoading ? (
          <p className="text-sm text-secondary-600">Carregando...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-secondary-600 border-b border-secondary-200">
                  <th className="py-2 pr-4">Nome</th>
                  <th className="py-2 pr-4">E-mail</th>
                  <th className="py-2 pr-4">Perfil</th>
                  <th className="py-2 pr-4">Situação</th>
                  <th className="py-2">Ações</th>
                </tr>
              </thead>
              <tbody>
                {(users.data ?? []).map((u) => {
                  const isMe = u.id === me?.id
                  return (
                    <tr key={u.id} className="border-b border-secondary-100">
                      <td className="py-2 pr-4">{u.firstName} {u.lastName}</td>
                      <td className="py-2 pr-4">{u.email}</td>
                      <td className="py-2 pr-4">
                        {isMe ? (
                          u.role?.name ?? '-'
                        ) : (
                          <select
                            aria-label={`Perfil de ${u.firstName}`}
                            className={inputClass}
                            value={u.role?.id ?? ''}
                            disabled={update.isPending}
                            onChange={(e) => update.mutate({ id: u.id, data: { roleId: e.target.value } })}
                          >
                            {!u.role && <option value="">-</option>}
                            {(roles.data ?? []).map((r) => (
                              <option key={r.id} value={r.id}>{r.name}</option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="py-2 pr-4">
                        <Badge variant={u.isActive ? 'success' : 'secondary'} size="sm">
                          {u.isActive ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </td>
                      <td className="py-2">
                        <div className="flex gap-2">
                          {!isMe && (
                            <Button size="sm" variant="ghost" onClick={() => setResetTarget(u)}>
                              Redefinir senha
                            </Button>
                          )}
                          {!isMe && (
                            <Button
                              size="sm"
                              variant={u.isActive ? 'danger' : 'success'}
                              disabled={update.isPending}
                              onClick={() => update.mutate({ id: u.id, data: { isActive: !u.isActive } })}
                            >
                              {u.isActive ? 'Desativar' : 'Reativar'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
      {showAdd && <AddUserModal roles={roles.data ?? []} onClose={() => setShowAdd(false)} />}
      {resetTarget && <ResetPasswordModal user={resetTarget} onClose={() => setResetTarget(null)} />}
    </Card>
  )
}

function AddUserModal({ roles, onClose }: { roles: { id: string; name: string }[]; onClose: () => void }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', roleId: '' })
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  const create = useMutation({
    mutationFn: usersService.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      qc.invalidateQueries({ queryKey: ['roles'] })
      toast.success('Usuário criado')
      onClose()
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Erro ao criar usuário')),
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (form.password.length < MIN_PASSWORD) {
      toast.error(`A senha deve ter no mínimo ${MIN_PASSWORD} caracteres`)
      return
    }
    if (!form.roleId) {
      toast.error('Selecione um perfil')
      return
    }
    create.mutate(form)
  }

  return (
    <Modal title="Adicionar usuário" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nome">
          <input required className={inputClass} value={form.firstName} onChange={set('firstName')} />
        </Field>
        <Field label="Sobrenome">
          <input required className={inputClass} value={form.lastName} onChange={set('lastName')} />
        </Field>
        <Field label="E-mail">
          <input required type="email" className={inputClass} value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Senha inicial">
          <input required type="password" autoComplete="new-password" className={inputClass} value={form.password} onChange={set('password')} />
        </Field>
        <Field label="Perfil">
          <select required className={inputClass} value={form.roleId} onChange={set('roleId')}>
            <option value="" disabled>Selecione um perfil…</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={create.isPending}>Adicionar</Button>
        </div>
      </form>
    </Modal>
  )
}

function ResetPasswordModal({ user, onClose }: { user: CompanyUser; onClose: () => void }) {
  const [password, setPassword] = useState('')

  const reset = useMutation({
    mutationFn: () => usersService.resetPassword(user.id, password),
    onSuccess: () => {
      toast.success('Senha redefinida')
      onClose()
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Erro ao redefinir senha')),
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (password.length < MIN_PASSWORD) {
      toast.error(`A senha deve ter no mínimo ${MIN_PASSWORD} caracteres`)
      return
    }
    reset.mutate()
  }

  return (
    <Modal title={`Redefinir senha de ${user.firstName}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nova senha">
          <input required type="password" autoComplete="new-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={reset.isPending}>Redefinir</Button>
        </div>
      </form>
    </Modal>
  )
}
