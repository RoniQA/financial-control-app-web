import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { Card, CardContent } from '../components/ui/Card'
import { Button } from '../components/ui/Button'

export function NoAccessPage() {
  return (
    <div className="flex justify-center py-12">
      <Card className="max-w-md w-full">
        <CardContent className="flex flex-col items-center text-center gap-4 py-10">
          <Lock className="h-10 w-10 text-slate-400" />
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Você não tem acesso a esta área
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Peça ao administrador da empresa para liberar o seu perfil.
          </p>
          <Link to="/dashboard">
            <Button>Ir para o Dashboard</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}
