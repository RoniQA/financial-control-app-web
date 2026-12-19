import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-hot-toast'
import { Plus } from 'lucide-react'
import { Card, CardContent } from '../ui/Card'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { Modal, Field, inputClass } from './Modal'
import { rolesService, type CompanyRole, type UpdateRoleInput } from '../../services/rolesService'
import { apiErrorMessage } from '../../services/api'
import { usePermissions } from '../../hooks/usePermissions'
import { useAuthStore } from '../../stores/authStore'
import { authService } from '../../services/authService'
import { AREA_LABELS, LEVEL_LABELS, type Level, type Permissions } from '../../lib/permissions'
import { AREAS, LEVELS, buildPermissions, isGridLocked, newRolePayload } from '../../lib/settingsForms'

export function RolesTab() {
  const { isAdmin } = usePermissions()
  const myRoleId = useAuthStore((s) => s.user?.role?.id)
  const qc = useQueryClient()
  const [showNew, setShowNew] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const roles = useQuery({ queryKey: ['roles'], queryFn: rolesService.list, enabled: isAdmin })

  const remove = useMutation({
    mutationFn: (id: string) => rolesService.remove(id),
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: ['roles'] })
      if (selectedId === id) setSelectedId(null)
      toast.success('Perfil excluído')
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Erro ao excluir perfil')),
  })

  if (!isAdmin) return null

  const list = roles.data ?? []
  const selected = list.find((r) => r.id === selectedId) ?? null

  const confirmRemove = (r: CompanyRole) => {
    if (window.confirm(`Excluir o perfil "${r.name}"?`)) remove.mutate(r.id)
  }

  return (
    <div className="space-y-6">
      <Card variant="elevated">
        <CardContent className="space-y-4 pt-6">
          <div className="flex justify-end">
            <Button onClick={() => setShowNew(true)} icon={<Plus className="h-4 w-4" />}>
              Novo perfil
            </Button>
          </div>
          {roles.isLoading ? (
            <p className="text-sm text-secondary-600">Carregando...</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-secondary-600 border-b border-secondary-200">
                  <th className="py-2 pr-4">Perfil</th>
                  <th className="py-2 pr-4">Usuários</th>
                  <th className="py-2">Ações</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className="border-b border-secondary-100">
                    <td className="py-2 pr-4">
                      <span className="mr-2">{r.name}</span>
                      {r.isSystem && <Badge size="sm" variant="info">Sistema</Badge>}
                      {r.isAdmin && !r.isSystem && <Badge size="sm" variant="info">Admin</Badge>}
                    </td>
                    <td className="py-2 pr-4">{r.userCount}</td>
                    <td className="py-2">
                      <div className="flex gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setSelectedId(r.id)}>
                          {r.isSystem ? 'Ver permissões' : 'Editar'}
                        </Button>
                        {!r.isSystem && (
                          <Button size="sm" variant="danger" disabled={remove.isPending} onClick={() => confirmRemove(r)}>
                            Excluir
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {selected && (
        <RoleGrid
          key={selected.id}
          role={selected}
          isMyRole={selected.id === myRoleId}
          onClose={() => setSelectedId(null)}
        />
      )}
      {showNew && (
        <NewRoleModal
          roles={list}
          onClose={() => setShowNew(false)}
          onCreated={(r) => {
            setShowNew(false)
            setSelectedId(r.id)
          }}
        />
      )}
    </div>
  )
}

function RoleGrid({ role, isMyRole, onClose }: { role: CompanyRole; isMyRole: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const readOnly = role.isSystem
  const gridLocked = isGridLocked(role)
  const [draft, setDraft] = useState<Permissions>(() => buildPermissions(role.permissions))
  const [name, setName] = useState(role.name)
  const [description, setDescription] = useState(role.description ?? '')

  const save = useMutation({
    mutationFn: () => {
      const input: UpdateRoleInput = gridLocked ? {} : { permissions: buildPermissions(draft) }
      if (name.trim() !== role.name) input.name = name.trim()
      if (description.trim() !== (role.description ?? '')) input.description = description.trim()
      return rolesService.update(role.id, input)
    },
    onSuccess: async () => {
      qc.invalidateQueries({ queryKey: ['roles'] })
      toast.success('Perfil salvo')
      if (isMyRole) await authService.refreshProfile()
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Erro ao salvar perfil')),
  })

  return (
    <Card variant="elevated">
      <CardContent className="space-y-4 pt-6">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-secondary-900 dark:text-dark-text">Perfil: {role.name}</h3>
          <Button size="sm" variant="ghost" onClick={onClose}>Fechar</Button>
        </div>
        {readOnly && (
          <p className="text-sm text-secondary-600">O perfil do sistema não pode ser alterado.</p>
        )}
        {role.isAdmin && !role.isSystem && (
          <p className="text-sm text-secondary-600">Perfil de administrador: acesso total a todas as áreas, incluindo usuários e perfis.</p>
        )}
        {!readOnly && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome do perfil">
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Descrição">
              <input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
          </div>
        )}
        <table className="text-sm">
          <thead>
            <tr className="text-secondary-600">
              <th className="py-2 pr-6 text-left">Área</th>
              {LEVELS.map((l) => (
                <th key={l} className="py-2 px-4 font-medium">{LEVEL_LABELS[l]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {AREAS.map((area) => (
              <tr key={area} className="border-t border-secondary-100">
                <td className="py-2 pr-6">{AREA_LABELS[area]}</td>
                {LEVELS.map((l: Level) => (
                  <td key={l} className="py-2 px-4 text-center">
                    <input
                      type="radio"
                      name={`perm-${role.id}-${area}`}
                      aria-label={`${AREA_LABELS[area]}: ${LEVEL_LABELS[l]}`}
                      checked={draft[area] === l}
                      disabled={gridLocked}
                      onChange={() => setDraft((d) => ({ ...d, [area]: l }))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!readOnly && (
          <div className="flex justify-end">
            <Button onClick={() => (name.trim() ? save.mutate() : toast.error('Informe o nome do perfil'))} loading={save.isPending}>Salvar</Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function NewRoleModal({
  roles,
  onClose,
  onCreated,
}: {
  roles: CompanyRole[]
  onClose: () => void
  onCreated: (r: CompanyRole) => void
}) {
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [basedOn, setBasedOn] = useState('')
  const [isAdmin, setIsAdmin] = useState(false)

  const create = useMutation({
    mutationFn: () => rolesService.create(newRolePayload(name, basedOn, isAdmin)),
    onSuccess: (role) => {
      qc.invalidateQueries({ queryKey: ['roles'] })
      toast.success('Perfil criado')
      onCreated(role)
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Erro ao criar perfil')),
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    create.mutate()
  }

  return (
    <Modal title="Novo perfil" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nome">
          <input required className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 text-sm text-secondary-700 dark:text-dark-text">
          <input type="checkbox" checked={isAdmin} onChange={(e) => setIsAdmin(e.target.checked)} />
          Perfil de administrador (acesso total)
        </label>
        {isAdmin ? (
          <p className="text-sm text-secondary-600">Acesso total a todas as áreas, incluindo usuários e perfis.</p>
        ) : (
          <Field label="Partir de">
            <select className={inputClass} value={basedOn} onChange={(e) => setBasedOn(e.target.value)}>
              <option value="">Nenhum (tudo sem acesso)</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </Field>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={create.isPending}>Criar</Button>
        </div>
      </form>
    </Modal>
  )
}
