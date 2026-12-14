import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { X } from 'lucide-react'

const ToastContext = createContext(() => {})
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null)
  const notify = useCallback((message, type = 'success') => setToast({ message, type, id: Date.now() }), [])
  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])
  return <ToastContext.Provider value={notify}>{children}{toast && <div className={`toast toast-${toast.type}`} role="status">{toast.message}<button aria-label="Закрити" onClick={() => setToast(null)}><X size={16} /></button></div>}</ToastContext.Provider>
}
export const useToast = () => useContext(ToastContext)

export function Badge({ children, tone = 'neutral' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function StatCard({ label, value, detail, icon: Icon, tone = 'indigo' }) {
  return <article className="stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon ${tone}`}><Icon size={18} /></span></div><strong>{value}</strong>{detail && <small>{detail}</small>}</article>
}

export function EmptyState({ title, description, action }) {
  return <div className="empty-state"><div className="empty-icon">✦</div><h3>{title}</h3><p>{description}</p>{action}</div>
}

export function Modal({ title, onClose, children, wide = false, className = '', backdropClassName = '' }) {
  useEffect(() => {
    const closeOnEscape = (event) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])
  return <div className={`modal-backdrop ${backdropClassName}`} onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className={`modal ${wide ? 'modal-wide' : ''} ${className}`} role="dialog" aria-modal="true" aria-label={title}><header className="modal-header"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Закрити"><X size={19} /></button></header>{children}</section></div>
}

export function Skeleton({ className = '' }) {
  return <span className={`skeleton ${className}`} aria-hidden="true" />
}
