import { createContext, useContext, useState, type ReactNode, useCallback } from 'react'
import { CheckCircle, XCircle, Info, AlertTriangle, X } from 'lucide-react'

type ToastType = 'success' | 'error' | 'info' | 'warning'
interface Toast { id: string; type: ToastType; message: string }
interface ToastCtx { toast: (type: ToastType, message: string) => void }

const Ctx = createContext<ToastCtx | null>(null)

function uid() { return Math.random().toString(36).slice(2) }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const toast = useCallback((type: ToastType, message: string) => {
    const id = uid()
    setToasts(p => [...p, { id, type, message }])
    setTimeout(() => setToasts(p => p.filter(t => t.id !== id)), 4000)
  }, [])

  const dismiss = (id: string) => setToasts(p => p.filter(t => t.id !== id))

  const icons = { success: <CheckCircle size={18} className="text-green-500" />, error: <XCircle size={18} className="text-red-500" />, info: <Info size={18} className="text-blue-500" />, warning: <AlertTriangle size={18} className="text-amber-500" /> }
  const borders = { success: 'border-green-200 bg-green-50', error: 'border-red-200 bg-red-50', info: 'border-blue-200 bg-blue-50', warning: 'border-amber-200 bg-amber-50' }

  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-80">
        {toasts.map(t => (
          <div key={t.id} className={`toast-enter flex items-start gap-3 p-3 rounded-lg border shadow-lg ${borders[t.type]}`}>
            <div className="mt-0.5">{icons[t.type]}</div>
            <p className="text-sm text-gray-800 flex-1">{t.message}</p>
            <button onClick={() => dismiss(t.id)} className="text-gray-400 hover:text-gray-600"><X size={14} /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

export function useToast() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useToast must be inside ToastProvider')
  return ctx
}
