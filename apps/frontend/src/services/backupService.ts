/**
 * Backup and restore through the API (Settings > Backup, admins only).
 *
 * The server accepts its own export (v2) and the file produced by the former
 * frontend-only build (v1, a localStorage dump), so data kept in the browser can
 * be migrated to the server.
 */
import api from './api'
import { LEGACY_LOCAL_DB_KEY } from '../stores/authStore'

const BACKUP_FILE_NAME = 'gestus-backup'
const MAX_FILE_SIZE = 20 * 1024 * 1024 // must match the API body limit

export interface ImportSummary {
  source: 'backend' | 'legacy-local'
  imported: Record<string, number>
  skipped: number
}

function download(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

async function readJsonFile(file: File): Promise<unknown> {
  if (!file.name.toLowerCase().endsWith('.json')) throw new Error('O arquivo deve ser um JSON')
  if (file.size > MAX_FILE_SIZE) throw new Error('Arquivo muito grande (máximo 20 MB)')
  try {
    return JSON.parse(await file.text())
  } catch {
    throw new Error('Arquivo JSON inválido')
  }
}

export const backupService = {
  async downloadBackup(): Promise<void> {
    const { data } = await api.get('/backup/export')
    download(data, `${BACKUP_FILE_NAME}-${new Date().toISOString().slice(0, 10)}.json`)
  },

  /** Replaces the company's data on the server with the file's content. */
  async importBackup(file: File): Promise<ImportSummary> {
    const content = await readJsonFile(file)
    const { data } = await api.post<ImportSummary>('/backup/import', content)
    return data
  },

  /** True when this browser still holds data from the frontend-only build. */
  hasLegacyLocalData(): boolean {
    return localStorage.getItem(LEGACY_LOCAL_DB_KEY) !== null
  },

  /** Sends the browser's legacy data to the server, in the v1 backup format. */
  async importLegacyLocalData(): Promise<ImportSummary> {
    const raw = localStorage.getItem(LEGACY_LOCAL_DB_KEY)
    if (!raw) throw new Error('Nenhum dado local encontrado neste navegador')
    const payload = {
      version: '1.0',
      timestamp: new Date().toISOString(),
      data: { [LEGACY_LOCAL_DB_KEY]: JSON.parse(raw) },
    }
    const { data } = await api.post<ImportSummary>('/backup/import', payload)
    return data
  },

  /** Removes the legacy browser data once it is safely on the server. */
  clearLegacyLocalData(): void {
    localStorage.removeItem(LEGACY_LOCAL_DB_KEY)
  },
}
