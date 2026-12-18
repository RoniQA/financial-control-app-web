import React, { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Download, Upload, AlertTriangle, HardDriveUpload } from 'lucide-react'
import { toast } from 'react-hot-toast'
import { backupService, ImportSummary } from '../services/backupService'
import { apiErrorMessage } from '../services/api'

const LABELS: Record<string, string> = {
  partners: 'parceiros',
  products: 'produtos',
  orders: 'pedidos',
  payments: 'lançamentos',
  stocks: 'saldos de estoque',
}

function describe(summary: ImportSummary) {
  const parts = Object.entries(LABELS)
    .filter(([key]) => summary.imported[key])
    .map(([key, label]) => `${summary.imported[key]} ${label}`)
  const skipped = summary.skipped ? ` (${summary.skipped} registro(s) ignorado(s) por referência inválida)` : ''
  return `Importado: ${parts.join(', ') || 'nenhum registro'}${skipped}`
}

function errorText(error: unknown, fallback: string) {
  return error instanceof Error && !('isAxiosError' in error) ? error.message : apiErrorMessage(error, fallback)
}

export function BackupComponent() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const queryClient = useQueryClient()
  const [isExporting, setIsExporting] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [hasLegacyData, setHasLegacyData] = useState(() => backupService.hasLegacyLocalData())

  const afterImport = (summary: ImportSummary) => {
    toast.success(describe(summary), { duration: 8000 })
    // Everything on screen may have changed.
    queryClient.invalidateQueries()
  }

  const handleExport = async () => {
    setIsExporting(true)
    try {
      await backupService.downloadBackup()
      toast.success('Backup exportado com sucesso!')
    } catch (error) {
      toast.error(errorText(error, 'Erro ao exportar backup'))
    } finally {
      setIsExporting(false)
    }
  }

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const confirmed = window.confirm(
      '⚠️ Importar um backup vai SUBSTITUIR todos os dados da empresa no servidor ' +
        '(produtos, parceiros, pedidos, estoque e financeiro).\n\n' +
        'Usuários e contas bancárias são mantidos.\n\n' +
        `Arquivo: ${file.name}\n\nDeseja continuar?`,
    )
    if (!confirmed) return

    setIsImporting(true)
    try {
      afterImport(await backupService.importBackup(file))
    } catch (error) {
      toast.error(errorText(error, 'Erro ao importar backup'))
    } finally {
      setIsImporting(false)
    }
  }

  const handleMigrateLocal = async () => {
    const confirmed = window.confirm(
      'Os dados salvos neste navegador pela versão anterior serão enviados ao servidor ' +
        'e vão SUBSTITUIR os dados atuais da empresa.\n\nDeseja continuar?',
    )
    if (!confirmed) return

    setIsImporting(true)
    try {
      afterImport(await backupService.importLegacyLocalData())
      if (window.confirm('Migração concluída. Remover os dados antigos deste navegador?')) {
        backupService.clearLegacyLocalData()
        setHasLegacyData(false)
      }
    } catch (error) {
      toast.error(errorText(error, 'Erro ao migrar dados locais'))
    } finally {
      setIsImporting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-medium text-gray-900 mb-4">Backup de Dados</h3>

        <div className="mb-6 bg-blue-50 border border-blue-200 rounded-lg p-4 flex gap-3">
          <AlertTriangle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-blue-800">
            <p>
              Os dados ficam no servidor. O backup gera uma cópia em JSON dos dados da sua empresa, que pode ser
              restaurada depois. Disponível apenas para administradores.
            </p>
          </div>
        </div>

        {hasLegacyData && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-6 mb-6">
            <h4 className="font-medium text-amber-900 mb-1">Dados da versão anterior encontrados</h4>
            <p className="text-sm text-amber-800 mb-4">
              Este navegador ainda guarda dados da versão que funcionava sem servidor. Envie-os para o servidor
              para continuar usando-os.
            </p>
            <button
              onClick={handleMigrateLocal}
              disabled={isImporting}
              className="inline-flex items-center gap-2 bg-amber-600 text-white px-4 py-2 rounded-md hover:bg-amber-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
            >
              <HardDriveUpload className="h-4 w-4" />
              {isImporting ? 'Migrando...' : 'Migrar dados deste navegador'}
            </button>
          </div>
        )}

        <div className="bg-white border border-gray-200 rounded-lg p-6 mb-6">
          <h4 className="font-medium text-gray-900 mb-1">Exportar Dados</h4>
          <p className="text-sm text-gray-600 mb-4">
            Baixe um backup com todos os dados da empresa em formato JSON.
          </p>
          <button
            onClick={handleExport}
            disabled={isExporting}
            className="inline-flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
          >
            <Download className="h-4 w-4" />
            {isExporting ? 'Exportando...' : 'Exportar Backup'}
          </button>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <h4 className="font-medium text-gray-900 mb-1">Importar Dados</h4>
          <p className="text-sm text-gray-600 mb-4">
            Restaure um backup exportado por esta aplicação (inclusive arquivos da versão anterior, sem servidor).
            Isso substitui os dados atuais da empresa.
          </p>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
          >
            <Upload className="h-4 w-4" />
            {isImporting ? 'Importando...' : 'Selecionar Arquivo'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileSelected}
            className="hidden"
            disabled={isImporting}
          />
        </div>
      </div>
    </div>
  )
}
