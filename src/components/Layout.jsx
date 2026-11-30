import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Bell, Clock3, FileText, Plus, Wallet, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import Sidebar from './Sidebar'
import { useToast } from './UI'

const titles = {
  '/app': ['Дашборд', 'Огляд фінансів і роботи вашого ФОП'],
  '/app/invoices': ['Інвойси', 'Створюйте рахунки та відстежуйте оплати'],
  '/app/clients': ['Клієнти', 'Управляйте клієнтами та ставками'],
  '/app/time': ['Трекер часу', 'Облік робочого часу по проєктах'],
  '/app/income': ['Доходи', 'Усі надходження в одному місці'],
  '/app/taxes': ['Податки', 'Плануйте податкові платежі заздалегідь'],
  '/app/reports': ['Аналітика та звіти', 'Фінансова аналітика й підсумки за період'],
  '/app/settings': ['Налаштування профілю', 'Керування особистими даними, реквізитами ФОП та інтеграціями'],
}
export default function Layout() {
  const app = useApp()
  const location = useLocation()
  const notify = useToast()
  const [quickOpen, setQuickOpen] = useState(false)
  useEffect(() => setQuickOpen(false), [location.pathname])
  const title = location.pathname.startsWith('/app/invoices/') && location.pathname !== '/app/invoices/new' ? ['Редагування інвойсу', 'Оновіть деталі рахунку'] : titles[location.pathname] || titles['/app/invoices']
  return <div className={`app-shell ${location.pathname === '/app/settings' ? 'settings-app-shell' : ''}`}><Sidebar profile={app.profile} /><main className="app-main"><header className="topbar"><div><div className="breadcrumbs">ФОПілот <span>/</span> {title[0]}</div><h1>{title[0]}</h1><p>{title[1]}</p></div><div className="topbar-actions">{app.runningTimer && <Link className="header-timer" to="/app/time"><span className={`timer-status-dot ${!app.runningTimer.pausedAt ? 'pulse' : ''}`} />{formatTimer(app.timerMs)}</Link>}<button className="icon-btn notification-btn" aria-label="Сповіщення" onClick={() => notify('У вас немає нових сповіщень')}><Bell size={19} /><i /></button><Link className="button button-primary" to="/app/invoices/new"><Plus size={17} /> Новий інвойс</Link></div></header><div className="page-content"><Outlet /></div></main><div className={`mobile-quick-actions ${quickOpen ? 'is-open' : ''}`}><div id="mobile-quick-menu" className="mobile-quick-menu" hidden={!quickOpen}><Link to="/app/invoices/new" onClick={() => setQuickOpen(false)}><FileText size={17} />Новий інвойс</Link><Link to="/app/time" onClick={() => setQuickOpen(false)}><Clock3 size={17} />{app.runningTimer ? 'Відкрити таймер' : 'Запустити таймер'}</Link><Link to="/app/income?action=new" onClick={() => setQuickOpen(false)}><Wallet size={17} />Додати дохід</Link></div><button className="mobile-quick-trigger" type="button" aria-label={quickOpen ? 'Закрити швидкі дії' : 'Швидкі дії'} aria-expanded={quickOpen} aria-controls="mobile-quick-menu" onClick={() => setQuickOpen((open) => !open)}>{quickOpen ? <X size={23} /> : <Plus size={23} />}</button></div></div>
}

function formatTimer(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000)
  return `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
