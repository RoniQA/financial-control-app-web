import type { ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
}

export function Modal({ title, onClose, children }: ModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-dark-surface p-6 shadow-large">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-secondary-900 dark:text-dark-text">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-secondary-500 hover:text-secondary-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export const inputClass =
  'w-full px-3 py-2 border border-secondary-200 dark:border-dark-border rounded-xl bg-white/60 dark:bg-dark-surface focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent'

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-secondary-700 dark:text-dark-text mb-1 block">{label}</span>
      {children}
    </label>
  )
}
