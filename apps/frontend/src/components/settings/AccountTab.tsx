import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'react-hot-toast'
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card'
import { Button } from '../ui/Button'
import { Field, inputClass } from './Modal'
import { authService } from '../../services/authService'
import { apiErrorMessage } from '../../services/api'
import { validatePasswordChange } from '../../lib/settingsForms'

export function AccountTab() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')

  const change = useMutation({
    mutationFn: () => authService.changePassword(current, next),
    onSuccess: () => {
      toast.success('Senha alterada')
      setCurrent('')
      setNext('')
      setConfirm('')
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Erro ao alterar senha')),
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const error = validatePasswordChange(current, next, confirm)
    if (error) {
      toast.error(error)
      return
    }
    change.mutate()
  }

  return (
    <Card variant="elevated">
      <CardHeader>
        <CardTitle>Alterar senha</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-3 max-w-md">
          <Field label="Senha atual">
            <input type="password" autoComplete="current-password" className={inputClass} value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <Field label="Nova senha">
            <input type="password" autoComplete="new-password" className={inputClass} value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Field label="Confirmar nova senha">
            <input type="password" autoComplete="new-password" className={inputClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <Button type="submit" loading={change.isPending}>Alterar senha</Button>
        </form>
      </CardContent>
    </Card>
  )
}
