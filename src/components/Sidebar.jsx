import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ArrowDownUp, BriefcaseBusiness, ChartNoAxesCombined, Clock3, DoorOpen, FileText, LayoutDashboard, LockKeyhole, MoreHorizontal, Pause, Play, ReceiptText, Settings2, UserRound, Users, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useAuth, getAuthErrorMessage } from '../context/AuthContext'
import { useFop } from '../context/FopContext'
import { useToast } from './UI'
import { formatDuration } from '../lib/format'
import { planName } from '../config/plans'
import Logo from './Logo'
import FopSwitcher from './FopSwitcher'

const primary = [
  { to: '/app', label: 'Дашборд', icon: LayoutDashboard, end: true },
  { to: '/app/invoices', label: 'Інвойси', icon: FileText },
  { to: '/app/clients', label: 'Клієнти', icon: BriefcaseBusiness },
  { to: '/app/team', label: 'Команда', icon: Users, businessOnly: true },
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
  { to: '/app/team', label: 'Команда', icon: Users, businessOnly: true },
  { to: '/app/clients', label: 'Клієнти', icon: BriefcaseBusiness },
  { to: '/app/reports', label: 'Звіти', icon: ChartNoAxesCombined },
  { to: '/app/settings', label: 'Налаштування', icon: Settings2 },
  { to: '/app/settings?tab=billing', label: 'Тариф та оплата', icon: ReceiptText },
  { to: '/app/settings?tab=profile', label: 'Профіль', icon: UserRound },
]

function Brand() {
  return <NavLink className="brand" to="/"><Logo /></NavLink>
}
function NavItems({ items, timerLabel, userPlan }) {
  return items.map(({ to, label, icon: Icon, end, businessOnly }) => {
    const locked = businessOnly && userPlan !== 'business'
    return <NavLink key={to} to={to} end={end} title={locked ? 'Доступно в тарифі Business' : undefined} aria-label={locked ? `${label}, доступно в тарифі Business` : undefined} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
      <Icon size={19} /><span>{label}</span>
      {locked && <><LockKeyhole className="nav-plan-lock" size={13} /><small className="business-nav-badge">Business</small></>}
      {to === '/app/time' && timerLabel && <small className="nav-timer-label">{timerLabel}</small>}
    </NavLink>
  })
}
export default function Sidebar({ profile }) {
  const app = useApp()
  const { isAccountantView } = useFop()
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
  const timer = isAccountantView ? null : app.runningTimer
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
  const currentPlanName = planName(profile.plan)
  const accountPrimary = isAccountantView ? primary.filter((item) => ['/app', '/app/invoices', '/app/income', '/app/taxes', '/app/reports'].includes(item.to)) : primary
  const accountMobile = isAccountantView ? mobileItems.filter((item) => ['/app', '/app/invoices', '/app/taxes', '/app/income'].includes(item.to)) : mobileItems
  const accountMore = isAccountantView ? moreItems.filter((item) => item.to === '/app/reports') : moreItems
  return <><aside className="sidebar"><Brand /><FopSwitcher placement="sidebar" /><div className="nav-caption">РОБОЧИЙ ПРОСТІР</div><nav><NavItems items={accountPrimary} userPlan={profile.plan} /></nav><div className="sidebar-bottom">{controls}{!isAccountantView && <NavLink to="/app/settings" className="nav-link"><Settings2 size={19} /><span>Налаштування</span></NavLink>}<div className="profile-chip"><div className="avatar">{profile.avatar ? <img src={profile.avatar} alt="" /> : profile.fullName?.trim()?.[0] || 'Ф'}</div><div><strong>{profile.fullName || 'Мій профіль'}</strong><small>{isAccountantView ? 'Режим бухгалтера' : `ФОП · ${profile.group} група`}</small><span className={`plan-badge plan-${currentPlanName.toLowerCase()}`}>{currentPlanName}</span></div></div><button className="nav-link signout-link" type="button" onClick={leave}><DoorOpen size={19} /><span>Вийти</span></button></div></aside><nav className="mobile-nav" aria-label="Основна навігація"><NavItems items={accountMobile} timerLabel={timerLabel} userPlan={profile.plan} /><button className={`nav-link mobile-more ${moreOpen || moreIsActive ? 'active' : ''}`} type="button" aria-expanded={moreOpen} aria-controls="mobile-more-menu" onClick={() => setMoreOpen((open) => !open)}><MoreHorizontal size={19} /><span>Ще</span></button></nav>
    {moreOpen && <div className="mobile-more-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setMoreOpen(false)}><section id="mobile-more-menu" className="mobile-more-sheet" role="dialog" aria-modal="true" aria-label="Додаткове меню"><header><div><b>Ще у onlyFOP</b><small>{profile.fullName || 'Мій профіль'} · ФОП {profile.group} група <span className={`plan-badge plan-${currentPlanName.toLowerCase()}`}>{currentPlanName}</span></small></div><button className="icon-btn" type="button" aria-label="Закрити меню" onClick={() => setMoreOpen(false)}><X size={19} /></button></header>{controls}<nav>{accountMore.map(({ to, label, icon: Icon, businessOnly }) => {
      const active = to.includes('?')
        ? `${location.pathname}${location.search}` === to
        : location.pathname === to && !(location.pathname === '/app/settings' && ['billing', 'profile'].includes(activeTab))
      const locked = businessOnly && profile.plan !== 'business'
      return <NavLink key={to} to={to} title={locked ? 'Доступно в тарифі Business' : undefined} className={`mobile-more-link ${active ? 'active' : ''}`}><Icon size={18} /><span>{label}</span>{locked && <><LockKeyhole size={13} /><small className="business-nav-badge">Business</small></>}</NavLink>
    })}</nav>{!isAccountantView && <button className="mobile-more-signout" type="button" onClick={leave}><DoorOpen size={18} /><span>Вийти</span></button>}</section></div>}
  </>
}
