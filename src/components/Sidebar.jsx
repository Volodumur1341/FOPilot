import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ArrowDownUp, BriefcaseBusiness, ChartNoAxesCombined, Clock3, DoorOpen, FileText, LayoutDashboard, MoreHorizontal, Pause, Play, ReceiptText, Settings2, UserRound, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useAuth, getAuthErrorMessage } from '../context/AuthContext'
import { useToast } from './UI'
import { formatDuration } from '../lib/format'

const primary = [
  { to: '/app', label: 'Дашборд', icon: LayoutDashboard, end: true },
  { to: '/app/invoices', label: 'Інвойси', icon: FileText },
  { to: '/app/clients', label: 'Клієнти', icon: BriefcaseBusiness },
  { to: '/app/time', label: 'Трекер часу', icon: Clock3 },
  { to: '/app/income', label: 'Доходи', icon: ArrowDownUp },
  { to: '/app/taxes', label: 'Податки', icon: ReceiptText },
  { to: '/app/reports', label: 'Звіти', icon: ChartNoAxesCombined },
]
const mobileItems = ['/app', '/app/invoices', '/app/time', '/app/taxes', '/app/income'].map((path) => {
  const item = primary.find((candidate) => candidate.to === path)
  return path === '/app/time' ? { ...item, label: 'Таймер' } : item
})
const moreItems = [
  { to: '/app/clients', label: 'Клієнти', icon: BriefcaseBusiness },
  { to: '/app/reports', label: 'Звіти', icon: ChartNoAxesCombined },
  { to: '/app/settings', label: 'Налаштування', icon: Settings2 },
  { to: '/app/settings?tab=billing', label: 'Тариф та оплата', icon: ReceiptText },
  { to: '/app/settings?tab=profile', label: 'Профіль', icon: UserRound },
]

function Brand() {
  return <NavLink className="brand" to="/"><span className="brand-mark"><img src="/fopilot-mark.svg" alt="" /></span><span>ФОПілот</span></NavLink>
}
function NavItems({ items, timerLabel }) {
  return items.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={19} /><span>{label}</span>{to === '/app/time' && timerLabel && <small className="nav-timer-label">{timerLabel}</small>}</NavLink>)
}
export default function Sidebar({ profile }) {
  const app = useApp()
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const notify = useToast()
  const [moreOpen, setMoreOpen] = useState(false)
  useEffect(() => setMoreOpen(false), [location.pathname, location.search])
  useEffect(() => {
    if (!moreOpen) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMoreOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [moreOpen])
  const timer = app.runningTimer
  const seconds = Math.floor(app.timerMs / 1000)
  const timerLabel = timer ? `${formatDuration(app.timerMs)}:${String(seconds % 60).padStart(2, '0')}` : ''
  const activeTab = new URLSearchParams(location.search).get('tab')
  const moreIsActive = moreItems.some(({ to }) => location.pathname === to.split('?')[0])
  const controls = timer && <div className="mini-timer"><span className={timer.pausedAt ? 'timer-status-dot' : 'timer-status-dot pulse'} /><b>{timer.title}</b><strong>{timerLabel}</strong><button className="mini-timer-control" aria-label={timer.pausedAt ? 'Продовжити таймер' : 'Пауза'} onClick={() => timer.pausedAt ? app.resumeTimer() : app.pauseTimer()}>{timer.pausedAt ? <Play size={13} /> : <Pause size={13} />}</button></div>
  const leave = async () => {
    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch (error) {
      notify(getAuthErrorMessage(error), 'error')
    }
  }
  return <><aside className="sidebar"><Brand /><div className="nav-caption">РОБОЧИЙ ПРОСТІР</div><nav><NavItems items={primary} /></nav><div className="sidebar-bottom">{controls}<NavLink to="/app/settings" className="nav-link"><Settings2 size={19} /><span>Налаштування</span></NavLink><div className="profile-chip"><div className="avatar">{profile.avatar ? <img src={profile.avatar} alt="" /> : profile.fullName?.trim()?.[0] || 'Ф'}</div><div><strong>{profile.fullName || 'Мій профіль'}</strong>  <small>ФОП · {profile.group} група</small></div></div><button className="nav-link signout-link" type="button" onClick={leave}><DoorOpen size={19} /><span>Вийти</span></button></div></aside><nav className="mobile-nav" aria-label="Основна навігація"><NavItems items={mobileItems} timerLabel={timerLabel} /><button className={`nav-link mobile-more ${moreOpen || moreIsActive ? 'active' : ''}`} type="button" aria-expanded={moreOpen} aria-controls="mobile-more-menu" onClick={() => setMoreOpen((open) => !open)}><MoreHorizontal size={19} /><span>Ще</span></button></nav>
    {moreOpen && <div className="mobile-more-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setMoreOpen(false)}><section id="mobile-more-menu" className="mobile-more-sheet" role="dialog" aria-modal="true" aria-label="Додаткове меню"><header><div><b>Ще у ФОПілот</b><small>{profile.fullName || 'Мій профіль'} · ФОП {profile.group} група</small></div><button className="icon-btn" type="button" aria-label="Закрити меню" onClick={() => setMoreOpen(false)}><X size={19} /></button></header>{controls}<nav>{moreItems.map(({ to, label, icon: Icon }) => {
      const active = to.includes('?')
        ? `${location.pathname}${location.search}` === to
        : location.pathname === to && !(location.pathname === '/app/settings' && ['billing', 'profile'].includes(activeTab))
      return <NavLink key={to} to={to} className={`mobile-more-link ${active ? 'active' : ''}`}><Icon size={18} /><span>{label}</span></NavLink>
    })}</nav><button className="mobile-more-signout" type="button" onClick={leave}><DoorOpen size={18} /><span>Вийти</span></button></section></div>}
  </>
}
