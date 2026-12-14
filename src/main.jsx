import React, { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppProvider, useApp } from './context/AppContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import { CurrencyProvider } from './context/CurrencyContext'
import { FopProvider, useFop } from './context/FopContext'
import { ToastProvider } from './components/UI'
import Layout from './components/Layout'
import Landing from './pages/Landing'
import Pricing from './pages/Pricing'
import Onboarding from './pages/Onboarding'
import { AuthCallback, AuthLoading, ForgotPassword, Login, Register } from './pages/AuthPages'
import LegalPage from './pages/LegalPages'
import Dashboard from './pages/Dashboard'
import InvoiceList from './pages/InvoiceList'
import InvoiceEditor from './pages/InvoiceEditor'
import Clients from './pages/Clients'
import TimeTracker from './pages/TimeTracker'
import Income from './pages/Income'
import Taxes from './pages/Taxes'
import Reports from './pages/Reports'
import Settings from './pages/Settings'
import Teams from './pages/Teams'
import './styles.css'
import './auth.css'
import './mobile.css'
import './teams.css'
import './finance.css'

function AppDataBoundary({ children }) {
  const { user } = useAuth()
  const { activeFopId } = useFop()
  return <AppProvider key={`${user?.uid || 'guest'}:${activeFopId}`} user={user} fopId={activeFopId}><AppThemeSync />{children}</AppProvider>
}

function AppThemeSync() {
  const { user } = useAuth()
  const { profile } = useApp()
  useEffect(() => {
    const theme = profile.theme || 'dark'
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem(`fopilot:${user?.uid || 'guest'}:theme`, theme)
    } catch (error) {
      console.error('Не вдалося зберегти тему інтерфейсу', error)
    }
  }, [profile.theme, user?.uid])
  return null
}

function ProtectedApp() {
  const { user, loading } = useAuth()
  const { profile } = useApp()
  const { isAccountantView } = useFop()
  const location = useLocation()
  if (loading) return <AuthLoading />
  if (!user) {
    const next = `${location.pathname}${location.search}${location.hash}`
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }
  if (!profile.onboarded) return <Navigate to="/onboarding" replace />
  const accountantAllowed = location.pathname === '/app'
    || location.pathname === '/app/invoices'
    || (/^\/app\/invoices\/[^/]+$/.test(location.pathname) && location.pathname !== '/app/invoices/new')
    || ['/app/income', '/app/taxes', '/app/reports'].some((path) => location.pathname.startsWith(path))
  if (isAccountantView && !accountantAllowed) return <Navigate to="/app" replace />
  return <Layout />
}

function OnboardingRoute() {
  const { user, loading } = useAuth()
  const { profile } = useApp()
  if (loading) return <AuthLoading />
  if (!user) return <Navigate to="/login?next=%2Fonboarding" replace />
  if (profile.onboarded) return <Navigate to="/app" replace />
  return <Onboarding />
}

function AuthRoute({ children }) {
  const { user, loading } = useAuth()
  const { profile } = useApp()
  if (loading) return <AuthLoading />
  if (user) return <Navigate to={profile.onboarded ? '/app' : '/onboarding'} replace />
  return children
}

function AppRoutes() {
  return <Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/pricing" element={<Pricing />} />
    <Route path="/onboarding" element={<OnboardingRoute />} />
    <Route path="/login" element={<AuthRoute><Login /></AuthRoute>} />
    <Route path="/register" element={<AuthRoute><Register /></AuthRoute>} />
    <Route path="/forgot-password" element={<AuthRoute><ForgotPassword /></AuthRoute>} />
    <Route path="/auth/callback" element={<AuthCallback />} />
    <Route path="/terms" element={<LegalPage />} />
    <Route path="/privacy" element={<LegalPage />} />
    <Route path="/app" element={<ProtectedApp />}>
      <Route index element={<Dashboard />} />
      <Route path="invoices" element={<InvoiceList />} />
      <Route path="invoices/new" element={<InvoiceEditor />} />
      <Route path="invoices/:id" element={<InvoiceEditor />} />
      <Route path="clients" element={<Clients />} />
      <Route path="time" element={<TimeTracker />} />
      <Route path="income" element={<Income />} />
      <Route path="taxes" element={<Taxes />} />
      <Route path="reports" element={<Reports />} />
      <Route path="settings" element={<Settings />} />
      <Route path="team" element={<Teams />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode><AuthProvider><BrowserRouter><ToastProvider><FopProvider><AppDataBoundary><CurrencyProvider><AppRoutes /></CurrencyProvider></AppDataBoundary></FopProvider></ToastProvider></BrowserRouter></AuthProvider></React.StrictMode>,
)
