import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Mail } from 'lucide-react'
import { useAuth, getAuthErrorMessage } from '../context/AuthContext'
import { useApp } from '../context/AppContext'
import { Modal, useToast } from '../components/UI'
import {
  AuthHeading,
  AuthLayout,
  Button,
  Checkbox,
  Divider,
  FormError,
  PasswordField,
  PasswordStrength,
  SocialButton,
  TextField,
} from '../components/auth/AuthComponents'
import { demoProviderAccounts } from '../lib/mockAuth'

function safeNext(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return ''
  try {
    const destination = new URL(value, window.location.origin)
    if (destination.origin !== window.location.origin) return ''
    return `${destination.pathname}${destination.search}${destination.hash}`
  } catch {
    return ''
  }
}

function nextFromSearch(search) {
  return safeNext(new URLSearchParams(search).get('next'))
}

function savePendingPlan(search) {
  const plan = new URLSearchParams(search).get('plan')
  if (['pro', 'business'].includes(plan)) localStorage.setItem('fopilot:pending-plan', plan)
  else localStorage.removeItem('fopilot:pending-plan')
}

function clearPendingPlan() {
  try {
    localStorage.removeItem('fopilot:pending-plan')
  } catch (error) {
    console.error('Не вдалося очистити обраний тариф', error)
  }
}

function SocialActions({ remember = true, onError, beforeSignIn }) {
  const { signInGoogle, authMode } = useAuth()
  const [pendingProvider, setPendingProvider] = useState('')
  const [modalProvider, setModalProvider] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  const next = nextFromSearch(location.search)

  const finishSignIn = async (provider, account) => {
    if (pendingProvider) return
    if (provider === 'github' && authMode === 'firebase') {
      onError('Вхід через GitHub буде доступний після підключення цього провайдера.')
      return
    }
    setPendingProvider(provider)
    onError('')
    try {
      beforeSignIn?.()
      if (next) sessionStorage.setItem('fopilot:auth-next', next)
      const signedIn = await signInGoogle(account, remember)
      setModalProvider('')
      if (signedIn) navigate(next || '/app', { replace: true })
    } catch (error) {
      if (error?.code !== 'auth/popup-closed-by-user' && error?.message !== 'auth/popup-closed-by-user') {
        onError(getAuthErrorMessage(error))
      }
      setModalProvider('')
    } finally {
      setPendingProvider('')
    }
  }

  const startProvider = (provider) => {
    onError('')
    if (authMode === 'mock') setModalProvider(provider)
    else finishSignIn(provider)
  }

  return <>
    <div className="auth-social-row">
      {['google', 'github'].map((provider) => <SocialButton
        key={provider}
        provider={provider}
        onClick={() => startProvider(provider)}
        loading={pendingProvider === provider}
        disabled={Boolean(pendingProvider)}
      />)}
    </div>
    {modalProvider && <Modal title="Демо-режим: оберіть акаунт" onClose={() => setModalProvider('')}>
      <p className="auth-modal-note">Оберіть тестовий акаунт {modalProvider === 'google' ? 'Google' : 'GitHub'} для локальної демо-сесії.</p>
      <div className="google-accounts">{demoProviderAccounts[modalProvider].map((account) => <button key={account.uid} className="google-account" type="button" disabled={Boolean(pendingProvider)} onClick={() => finishSignIn(modalProvider, account)}>
        <span className="google-avatar">{account.displayName.slice(0, 1)}</span>
        <span><b>{account.displayName}{account.plan === 'business' && <em className="auth-business-plan-badge">Business</em>}</b><small>{account.email}</small></span>
      </button>)}</div>
      <p className="auth-modal-note">Це тестові локальні акаунти; вхід не звертається до провайдера.</p>
    </Modal>}
    {authMode === 'firebase' && <span className="sr-only">Google доступний через Firebase; GitHub буде підключено окремо.</span>}
  </>
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

function getEmailError(email) {
  if (!email.trim()) return 'Вкажіть email.'
  if (!isValidEmail(email)) return 'Введіть коректну адресу email.'
  return ''
}

function isCredentialError(error) {
  return ['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/user-not-found', 'auth/wrong-password'].includes(error?.code || error?.message)
}

function readAttempts(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}')
    return {
      count: Number.isInteger(saved.count) && saved.count >= 0 ? saved.count : 0,
      blockedUntil: Number.isFinite(saved.blockedUntil) ? saved.blockedUntil : 0,
    }
  } catch (error) {
    console.error('Не вдалося прочитати лічильник входу', error)
    throw new Error('auth/attempt-storage')
  }
}

export function Login() {
  const { user, loading, signInEmail, configurationError } = useAuth()
  const app = useApp()
  const location = useLocation()
  const navigate = useNavigate()
  const emailRef = useRef(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [pending, setPending] = useState(false)
  const [blockedUntil, setBlockedUntil] = useState(0)
  const [secondsRemaining, setSecondsRemaining] = useState(0)

  useEffect(() => {
    if (!loading && user) navigate(app.profile.onboarded ? '/app' : '/onboarding', { replace: true })
  }, [loading, user, app.profile.onboarded, navigate])
  useEffect(() => {
    if (!loading) emailRef.current?.focus()
  }, [loading])
  useEffect(() => {
    if (!blockedUntil) return undefined
    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((blockedUntil - Date.now()) / 1000))
      setSecondsRemaining(remaining)
      if (!remaining) setBlockedUntil(0)
    }
    updateRemaining()
    const interval = window.setInterval(updateRemaining, 250)
    return () => window.clearInterval(interval)
  }, [blockedUntil])

  const validate = () => {
    const nextErrors = { email: getEmailError(email) }
    if (!password) nextErrors.password = 'Введіть пароль.'
    setFieldErrors(nextErrors)
    return Object.values(nextErrors).every((message) => !message)
  }

  const handleBlur = (field) => {
    const message = field === 'email' ? getEmailError(email) : !password ? 'Введіть пароль.' : ''
    setFieldErrors((current) => ({ ...current, [field]: message }))
  }

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    if (!validate() || pending) return
    const attemptKey = `fopilot:login-attempts:${email.trim().toLowerCase()}`
    let attempts
    try {
      attempts = readAttempts(attemptKey)
    } catch (error) {
      setFormError('Не вдалося перевірити ліміт спроб. Оновіть сторінку та спробуйте ще раз.')
      return
    }
    if (attempts.blockedUntil > Date.now()) {
      setBlockedUntil(attempts.blockedUntil)
      setFormError('Забагато спроб входу. Спробуйте пізніше.')
      return
    }

    setPending(true)
    try {
      await signInEmail(email.trim().toLowerCase(), password, true)
      localStorage.removeItem(attemptKey)
      const next = nextFromSearch(location.search)
      if (next && next !== '/onboarding') sessionStorage.setItem('fopilot:auth-next', next)
      navigate(next || '/app', { replace: true })
    } catch (error) {
      if (isCredentialError(error)) {
        attempts.count += 1
        if (attempts.count >= 5) {
          attempts = { count: 0, blockedUntil: Date.now() + 30_000 }
          setBlockedUntil(attempts.blockedUntil)
          setFormError('Забагато спроб входу. Спробуйте пізніше.')
        } else {
          setFormError(getAuthErrorMessage(error))
        }
        try {
          localStorage.setItem(attemptKey, JSON.stringify(attempts))
        } catch (storageError) {
          console.error('Не вдалося зберегти ліміт входу', storageError)
          setFormError('Не вдалося зберегти ліміт спроб. Перевірте налаштування браузера.')
        }
      } else {
        setFormError(getAuthErrorMessage(error))
      }
    } finally {
      setPending(false)
    }
  }

  if (loading) return <AuthLoading />
  const locked = secondsRemaining > 0
  return <AuthLayout>
    <AuthHeading title="З поверненням!" subtitle="Увійди, щоб керувати інвойсами та податками" />
    {configurationError && <FormError>{configurationError}</FormError>}
    <SocialActions onError={setFormError} />
    <Divider />
    <form className="auth-form" onSubmit={submit} noValidate>
      <TextField id="login-email" ref={emailRef} label="Email" type="email" autoComplete="email" placeholder="name@example.com" value={email} onChange={(event) => setEmail(event.target.value)} onBlur={() => handleBlur('email')} error={fieldErrors.email} />
      <PasswordField id="login-password" label="Пароль" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(event) => setPassword(event.target.value)} onBlur={() => handleBlur('password')} error={fieldErrors.password} labelAction={<Link className="auth-inline-link" to={`/forgot-password${location.search}`}>Забули пароль?</Link>} />
      <FormError>{formError}</FormError>
      <Button loading={pending} disabled={locked}>{locked ? `Спробуйте через ${secondsRemaining} с` : 'Увійти'}</Button>
    </form>
    <p className="auth-footer-copy">Немає акаунта? <Link to={`/register${location.search}`}>Зареєструватися</Link></p>
  </AuthLayout>
}

export function Register() {
  const { user, loading, registerEmail, configurationError } = useAuth()
  const app = useApp()
  const location = useLocation()
  const navigate = useNavigate()
  const nameRef = useRef(null)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!loading && user) navigate(app.profile.onboarded ? '/app' : '/onboarding', { replace: true })
  }, [loading, user, app.profile.onboarded, navigate])
  useEffect(() => {
    if (!loading) nameRef.current?.focus()
  }, [loading])

  const validate = () => {
    const nextErrors = {}
    if (fullName.trim().length < 2) nextErrors.fullName = 'Вкажіть ім’я та прізвище.'
    const emailError = getEmailError(email)
    if (emailError) nextErrors.email = emailError
    if (password.length < 8) nextErrors.password = 'Пароль має містити щонайменше 8 символів.'
    else if (!/\d/.test(password) || !/[A-Z]/.test(password)) nextErrors.password = 'Додайте до пароля цифру та велику літеру.'
    setFieldErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleBlur = (field) => {
    const message = field === 'fullName'
      ? fullName.trim().length < 2 ? 'Вкажіть ім’я та прізвище.' : ''
      : field === 'email'
        ? getEmailError(email)
        : password.length < 8
          ? 'Пароль має містити щонайменше 8 символів.'
          : !/\d/.test(password) || !/[A-Z]/.test(password)
            ? 'Додайте до пароля цифру та велику літеру.'
            : ''
    setFieldErrors((current) => ({ ...current, [field]: message }))
  }

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    if (!validate() || pending) return
    if (!termsAccepted) {
      setFormError('Погодьтеся з умовами використання та політикою конфіденційності.')
      return
    }
    setPending(true)
    try {
      savePendingPlan(location.search)
      await registerEmail(email.trim().toLowerCase(), password, fullName.trim(), true)
      const next = nextFromSearch(location.search)
      if (next && next !== '/onboarding') sessionStorage.setItem('fopilot:auth-next', next)
      navigate(next || '/onboarding', { replace: true })
    } catch (error) {
      clearPendingPlan()
      setFormError(getAuthErrorMessage(error))
    } finally {
      setPending(false)
    }
  }

  if (loading) return <AuthLoading />
  return <AuthLayout>
    <AuthHeading title="Створити акаунт" subtitle="14 днів Pro-тарифу безкоштовно, без прив’язки картки" />
    {configurationError && <FormError>{configurationError}</FormError>}
    <SocialActions onError={setFormError} beforeSignIn={() => savePendingPlan(location.search)} />
    <Divider />
    <form className="auth-form" onSubmit={submit} noValidate>
      <TextField id="register-name" ref={nameRef} label="Ім’я та прізвище" autoComplete="name" placeholder="Ваше ім’я" value={fullName} onChange={(event) => setFullName(event.target.value)} onBlur={() => handleBlur('fullName')} error={fieldErrors.fullName} />
      <TextField id="register-email" label="Email" type="email" autoComplete="email" placeholder="name@example.com" value={email} onChange={(event) => setEmail(event.target.value)} onBlur={() => handleBlur('email')} error={fieldErrors.email} />
      <div className="auth-field">
        <PasswordField id="register-password" label="Пароль" autoComplete="new-password" placeholder="Створіть надійний пароль" value={password} onChange={(event) => setPassword(event.target.value)} onBlur={() => handleBlur('password')} error={fieldErrors.password} />
        <PasswordStrength password={password} />
      </div>
      <Checkbox id="register-terms" checked={termsAccepted} onChange={setTermsAccepted}>
        <span className="auth-terms-copy">Погоджуюсь з <a href="/terms" target="_blank" rel="noreferrer">умовами використання</a> та <a href="/privacy" target="_blank" rel="noreferrer">політикою конфіденційності</a></span>
      </Checkbox>
      <FormError>{formError}</FormError>
      <Button loading={pending} disabled={!termsAccepted}>Створити акаунт</Button>
    </form>
    <p className="auth-footer-copy">Вже є акаунт? <Link to={`/login${location.search}`}>Увійти</Link></p>
  </AuthLayout>
}

export function ForgotPassword() {
  const { resetPassword, authMode, configurationError } = useAuth()
  const emailRef = useRef(null)
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState('')
  const [formError, setFormError] = useState('')
  const [sent, setSent] = useState(false)
  const [pending, setPending] = useState(false)

  useEffect(() => emailRef.current?.focus(), [])

  const submit = async (event) => {
    event.preventDefault()
    const validationError = getEmailError(email)
    setEmailError(validationError)
    setFormError('')
    if (validationError) return
    setPending(true)
    try {
      await resetPassword(email.trim().toLowerCase())
      setSent(true)
    } catch (error) {
      setFormError(getAuthErrorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return <AuthLayout>
    <AuthHeading title={sent ? 'Перевір пошту' : 'Забули пароль?'} subtitle={sent ? `Якщо акаунт існує, посилання для скидання надіслано на ${email.trim()}.` : 'Вкажи email, і ми надішлемо посилання для скидання'} />
    {sent ? <div className="auth-reset-success"><Mail size={24} /><p>{authMode === 'mock' ? 'У демо-режимі листи не надсилаються. Для справжнього скидання пароля увімкніть Firebase Auth.' : `Перевірте папку «Вхідні» та спам у пошті ${email.trim()}.`}</p></div> : <>
      {configurationError && <FormError>{configurationError}</FormError>}
      <form className="auth-form" onSubmit={submit} noValidate>
        <TextField id="reset-email" ref={emailRef} label="Email" type="email" autoComplete="email" placeholder="name@example.com" value={email} onChange={(event) => setEmail(event.target.value)} onBlur={() => setEmailError(getEmailError(email))} error={emailError} />
        <FormError>{formError}</FormError>
        <Button loading={pending}>Надіслати посилання</Button>
      </form>
    </>}
    <p className="auth-footer-copy"><Link to="/login"><ArrowLeft size={15} /> Назад до входу</Link></p>
  </AuthLayout>
}

export function AuthCallback() {
  const { completeRedirect, user, loading } = useAuth()
  const app = useApp()
  const navigate = useNavigate()
  const notify = useToast()
  useEffect(() => {
    let active = true
    completeRedirect().then((redirectedUser) => {
      if (!active) return
      if (redirectedUser || user) {
        let next = ''
        try {
          next = safeNext(sessionStorage.getItem('fopilot:auth-next'))
          if (app.profile.onboarded) sessionStorage.removeItem('fopilot:auth-next')
        } catch (error) {
          console.error('Не вдалося прочитати наступний маршрут', error)
        }
        navigate(app.profile.onboarded ? (next || '/app') : '/onboarding', { replace: true })
      } else if (!loading) {
        notify('Не вдалося підтвердити вхід. Спробуйте увійти ще раз.', 'error')
        navigate('/login', { replace: true })
      }
    }).catch((error) => {
      if (!active) return
      notify(getAuthErrorMessage(error), 'error')
      navigate('/login', { replace: true })
    })
    return () => { active = false }
  }, [completeRedirect, user, loading, app.profile.onboarded, navigate, notify])
  return <AuthLoading />
}

export function AuthLoading() {
  return <AuthLayout><div className="auth-loading" role="status"><span className="auth-spinner" /><b>Перевіряємо сесію…</b></div></AuthLayout>
}
