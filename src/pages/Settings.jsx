import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Building2, Camera, Check, Copy, LockKeyhole, Moon, Monitor, Sun, UserRound } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getAuthErrorMessage, useAuth } from '../context/AuthContext'
import { useCurrency } from '../context/CurrencyContext'
import { useFop } from '../context/FopContext'
import { Modal, useToast } from '../components/UI'
import { getTaxConfigForGroup } from '../lib/taxes'
import { PasswordStrength } from '../components/auth/AuthComponents'
import PricingPlans from '../components/PricingPlans'
import AccountantAccess from '../components/AccountantAccess'
import { planName } from '../config/plans'
import '../settings.css'

const tabs = [
  { id: 'profile', label: 'Профіль та ФОП' },
  { id: 'banks', label: 'Банки та API' },
  { id: 'notifications', label: 'Сповіщення' },
  { id: 'billing', label: 'Тариф та оплата' },
  { id: 'accountant', label: 'Доступ бухгалтера' },
  { id: 'security', label: 'Безпека' },
]
const validTabs = new Set(tabs.map((tab) => tab.id))
const displayCurrencyOptions = [
  { code: 'UAH', symbol: '₴', name: 'Гривня' },
  { code: 'USD', symbol: '$', name: 'Долар США' },
  { code: 'EUR', symbol: '€', name: 'Євро' },
]
const kvedOptions = [
  ['62.01', 'Комп’ютерне програмування'],
  ['62.02', 'Консультування з питань інформатизації'],
  ['62.03', 'Керування комп’ютерним устаткуванням'],
  ['62.09', 'Інша діяльність у сфері ІТ'],
  ['63.11', 'Оброблення даних і розміщення інформації'],
  ['58.29', 'Видання іншого програмного забезпечення'],
]

function withProfileDefaults(profile, user) {
  return {
    ...profile,
    fullName: profile.fullName || '',
    email: profile.email || user?.email || '',
    avatar: profile.avatar || user?.photoURL || '',
    rnokpp: profile.rnokpp || '',
    iban: profile.iban || '',
    swift: profile.swift || '',
    kved: profile.kved || '62.01',
    group: Number(profile.group) || 3,
    theme: profile.theme || 'dark',
    telegram: {
      username: profile.telegram?.username || '',
      connected: Boolean(profile.telegram?.connected),
      ...profile.telegram,
    },
    settings: {
      ...profile.settings,
      telegramTaxReminders: profile.settings?.telegramTaxReminders ?? false,
      syncMonobank: profile.settings?.syncMonobank ?? Boolean(profile.syncMonobank),
      autoNbuRate: profile.settings?.autoNbuRate ?? true,
    },
  }
}

function formatIban(value) {
  return String(value || '').replace(/\s/g, '').toUpperCase().match(/.{1,4}/g)?.join(' ') || ''
}

function normalizedIban(value) {
  return String(value || '').replace(/\s/g, '').toUpperCase()
}

function getBankName(iban) {
  const compact = normalizedIban(iban)
  const mfo = compact.slice(4, 10)
  if (mfo === '322001') return 'Universal Bank · Monobank'
  if (mfo === '305299') return 'ПриватБанк'
  return ''
}

function formatLastSync(value) {
  if (!value) return 'Ще не синхронізовано'
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime())
  const minutes = Math.floor(elapsed / 60000)
  return minutes < 1 ? 'менше хвилини тому' : `${minutes} хв тому`
}

function initials(name) {
  return String(name || '').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'Ф'
}

function setTheme(theme, storageKey) {
  document.documentElement.setAttribute('data-theme', theme)
  try {
    localStorage.setItem(storageKey, theme)
  } catch (error) {
    console.error('Не вдалося зберегти тему інтерфейсу', error)
  }
}

function patchPath(source, path, value) {
  const [head, ...tail] = path.split('.')
  if (!tail.length) return { ...source, [head]: value }
  return { ...source, [head]: patchPath(source[head] || {}, tail.join('.'), value) }
}

function FormField({ id, label, error, children, className = '' }) {
  return <div className={`settings-field ${className}`}>
    <label htmlFor={id}>{label}</label>
    {children}
    {error && <span className="settings-field-error" id={`${id}-error`} role="alert">{error}</span>}
  </div>
}

function Toggle({ checked, onChange, label, description, disabled = false }) {
  return <div className={`settings-toggle-row ${disabled ? 'is-disabled' : ''}`}>
    <div><b>{label}</b>{description && <small>{description}</small>}</div>
    <button className="settings-toggle" type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}>
      <span />
    </button>
  </div>
}

function CopyButton({ value, notify }) {
  const copy = async () => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      notify('Скопійовано')
    } catch (error) {
      console.error('Не вдалося скопіювати реквізити', error)
      notify('Не вдалося скопіювати. Перевірте дозволи браузера.', 'error')
    }
  }
  return <button className="settings-copy" type="button" aria-label="Скопіювати" disabled={!value} onClick={copy}><Copy size={15} /></button>
}

function ImageUploader({ avatar, name, onChange, notify }) {
  const inputRef = useRef(null)
  const [processing, setProcessing] = useState(false)

  const upload = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) return notify('Оберіть файл зображення.', 'error')
    if (file.size > 2 * 1024 * 1024) return notify('Розмір фото має бути не більше 2 МБ.', 'error')
    setProcessing(true)
    try {
      const image = await createImageBitmap(file)
      const side = Math.min(image.width, image.height)
      const x = (image.width - side) / 2
      const y = (image.height - side) / 2
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 256
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Canvas недоступний у цьому браузері')
      context.drawImage(image, x, y, side, side, 0, 0, 256, 256)
      image.close()
      onChange(canvas.toDataURL('image/jpeg', 0.84))
    } catch (error) {
      console.error('Не вдалося обробити фото профілю', error)
      notify('Не вдалося обробити фото. Спробуйте інше зображення.', 'error')
    } finally {
      setProcessing(false)
    }
  }

  return <div className="settings-avatar-uploader">
    <div className="settings-avatar">
      {avatar ? <img src={avatar} alt={`Аватар ${name || 'користувача'}`} /> : <span>{initials(name)}</span>}
    </div>
    <div>
      <input ref={inputRef} className="settings-file-input" type="file" accept="image/*" aria-label="Завантажити фото профілю" onChange={upload} />
      <button className="button button-secondary" type="button" disabled={processing} onClick={() => inputRef.current?.click()}><Camera size={15} />{processing ? 'Оброблення…' : 'Змінити фото'}</button>
      <small>JPG, PNG або WebP · до 2 МБ</small>
    </div>
  </div>
}

function SettingsLayout({ children }) {
  return <div className="settings-page">{children}</div>
}

export default function Settings() {
  const app = useApp()
  const { user, signOut } = useAuth()
  const notify = useToast()
  const { displayCurrency, setDisplayCurrency } = useCurrency()
  const { userPlan } = useFop()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const savedProfile = useMemo(() => withProfileDefaults(app.profile, user), [app.profile, user])
  const [draft, setDraft] = useState(() => savedProfile)
  const [errors, setErrors] = useState({})
  const [pendingAction, setPendingAction] = useState(null)
  const [unsavedOpen, setUnsavedOpen] = useState(false)
  const fieldRefs = useRef({})
  const storageKey = `fopilot:${user?.uid || 'guest'}:theme`
  const isDirty = JSON.stringify(draft) !== JSON.stringify(savedProfile)
  const activeTab = validTabs.has(searchParams.get('tab')) ? searchParams.get('tab') : 'profile'
  const googleAccount = user?.provider === 'google'
    || user?.providerData?.some((provider) => provider.providerId === 'google.com')
  const taxSettings = getTaxConfigForGroup(draft.group)

  useEffect(() => {
    if (!validTabs.has(searchParams.get('tab'))) {
      const next = new URLSearchParams(searchParams)
      next.set('tab', 'profile')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  useEffect(() => {
    setTheme(draft.theme, storageKey)
    return () => setTheme(savedProfile.theme, storageKey)
  }, [draft.theme, savedProfile.theme, storageKey])

  useEffect(() => {
    const beforeUnload = (event) => {
      if (!isDirty) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [isDirty])

  useEffect(() => {
    const interceptNavigation = (event) => {
      if (!isDirty || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const signOutButton = event.target.closest?.('.signout-link')
      if (signOutButton) {
        event.preventDefault()
        event.stopImmediatePropagation()
        setPendingAction(() => async () => {
          try {
            await signOut()
            navigate('/login', { replace: true })
          } catch (error) {
            notify(getAuthErrorMessage(error), 'error')
          }
        })
        setUnsavedOpen(true)
        return
      }
      const anchor = event.target.closest?.('a[href]')
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return
      const destination = new URL(anchor.href, window.location.href)
      if (destination.origin !== window.location.origin) return
      if (`${destination.pathname}${destination.search}${destination.hash}` === `${location.pathname}${location.search}${location.hash}`) return
      event.preventDefault()
      event.stopImmediatePropagation()
      setPendingAction(() => () => navigate(`${destination.pathname}${destination.search}${destination.hash}`))
      setUnsavedOpen(true)
    }
    document.addEventListener('click', interceptNavigation, true)
    return () => document.removeEventListener('click', interceptNavigation, true)
  }, [isDirty, location.pathname, location.search, location.hash, navigate, signOut, notify])

  const setField = (path, value) => {
    setDraft((current) => patchPath(current, path, value))
    setErrors((current) => ({ ...current, [path]: '' }))
  }

  const changeTab = (nextTab) => {
    if (nextTab === activeTab) return
    const next = new URLSearchParams(searchParams)
    next.set('tab', nextTab)
    const destination = `${location.pathname}${next.size ? `?${next.toString()}` : ''}`
    if (isDirty) {
      setPendingAction(() => () => navigate(destination))
      setUnsavedOpen(true)
      return
    }
    setSearchParams(next)
  }

  const cancelChanges = () => {
    setDraft(savedProfile)
    setErrors({})
    setTheme(savedProfile.theme, storageKey)
  }

  const validate = () => {
    const next = {}
    if (draft.fullName.trim().length < 2) next.fullName = 'Вкажіть ім’я та прізвище (щонайменше 2 символи).'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) next.email = 'Введіть коректну електронну адресу.'
    if (!/^\d{10}$/.test(String(draft.rnokpp || '').trim())) next.rnokpp = 'РНОКПП має містити рівно 10 цифр.'
    const iban = normalizedIban(draft.iban)
    if (iban && (!/^UA/.test(iban) || iban.length !== 29)) next.iban = 'IBAN має починатися з UA та містити 29 символів.'
    const swift = String(draft.swift || '').trim().toUpperCase()
    if (swift && !/^[A-Z0-9]{8}(?:[A-Z0-9]{3})?$/.test(swift)) next.swift = 'SWIFT має містити 8 або 11 латинських літер чи цифр.'
    setErrors(next)
    const firstError = Object.keys(next)[0]
    if (firstError) fieldRefs.current[firstError]?.focus()
    return Object.keys(next).length === 0
  }

  const save = (event) => {
    event.preventDefault()
    if (!validate()) return
    const nextProfile = {
      ...draft,
      fullName: draft.fullName.trim(),
      email: draft.email.trim(),
      rnokpp: String(draft.rnokpp).trim(),
      iban: formatIban(normalizedIban(draft.iban)),
      swift: String(draft.swift || '').trim().toUpperCase(),
      syncMonobank: Boolean(draft.settings.syncMonobank),
    }
    app.updateProfile(nextProfile)
    setDraft(nextProfile)
    notify('Зміни збережено')
  }

  const setDemoPlan = (event) => {
    const plan = event.target.value
    app.updateProfile({ plan })
    setDraft((current) => ({ ...current, plan }))
    notify(`Демо-тариф змінено на ${planName(plan)}`)
  }

  const confirmLeave = () => {
    const action = pendingAction
    setUnsavedOpen(false)
    setPendingAction(null)
    action?.()
  }

  const groupDescription = {
    1: 'ФОП 1 група · максимальні базові ставки',
    2: 'ФОП 2 група · максимальні базові ставки',
    3: 'ФОП 3 група • 5% без ПДВ',
  }[draft.group]

  return <SettingsLayout>
    <nav className="settings-tabs" aria-label="Розділи налаштувань">
      {tabs.map((tab) => <button key={tab.id} type="button" className={activeTab === tab.id ? 'active' : ''} aria-current={activeTab === tab.id ? 'page' : undefined} onClick={() => changeTab(tab.id)}>{tab.id === 'accountant' && userPlan !== 'business' && <><LockKeyhole size={13} /><span className="fop-business-badge">Business</span></>}{tab.label}</button>)}
    </nav>

    <form className="settings-form" onSubmit={save} noValidate>
      {activeTab === 'profile' && <>
        <section className="panel settings-card">
          <div className="settings-card-heading"><div className="settings-section-icon"><UserRound size={17} /></div><div><h3>Особисті дані</h3><p>Інформація вашого облікового запису</p></div></div>
          <ImageUploader avatar={draft.avatar} name={draft.fullName} onChange={(value) => setField('avatar', value)} notify={notify} />
          <div className="settings-form-grid">
            <FormField id="settings-name" label="ПІБ" error={errors.fullName}>
              <input ref={(element) => { fieldRefs.current.fullName = element }} id="settings-name" value={draft.fullName} onChange={(event) => setField('fullName', event.target.value)} aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? 'settings-name-error' : undefined} autoComplete="name" />
            </FormField>
            <FormField id="settings-email" label="Email" error={errors.email}>
              <input ref={(element) => { fieldRefs.current.email = element }} id="settings-email" type="email" value={draft.email} onChange={(event) => setField('email', event.target.value)} readOnly={googleAccount} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'settings-email-error' : undefined} autoComplete="email" />
              {googleAccount && <small className="settings-field-note">Email керується обліковим записом Google.</small>}
            </FormField>
          </div>
          <div className="settings-telegram-row">
            <FormField id="settings-telegram" label="Telegram">
              <input id="settings-telegram" value={draft.telegram.username} onChange={(event) => setField('telegram.username', event.target.value)} placeholder="@username" autoComplete="off" />
            </FormField>
            <div className="settings-telegram-action">{draft.telegram.connected && <span className="settings-connected"><Check size={13} /> Підключено</span>}<button className="button button-secondary" type="button" onClick={() => { setField('telegram.connected', !draft.telegram.connected); notify('Демо-режим') }}>{draft.telegram.connected ? 'Відключити' : 'Підключити'}</button></div>
          </div>
          <FormField id="settings-theme" label="Тема інтерфейсу" className="settings-theme-field">
            <div className="settings-theme-select"><select id="settings-theme" value={draft.theme} onChange={(event) => setField('theme', event.target.value)}><option value="dark">Темна</option><option value="light">Світла</option><option value="system">Системна</option></select><span aria-hidden="true">{draft.theme === 'light' ? <Sun size={16} /> : draft.theme === 'dark' ? <Moon size={16} /> : <Monitor size={16} />}</span></div>
          </FormField>
          <fieldset className="settings-currency-field">
            <legend>Валюта відображення сум</legend>
            <div className="settings-currency-options" role="group" aria-label="Валюта відображення сум">
              {displayCurrencyOptions.map(({ code, symbol, name }) => <button key={code} type="button" aria-pressed={displayCurrency === code} className={displayCurrency === code ? 'active' : ''} onClick={() => setDisplayCurrency(code)}>
                <b>{code}</b><span>{symbol} · {name}</span>
              </button>)}
            </div>
            <small>Усі суми на дашборді, у звітах та інвойсах автоматично конвертуватимуться за актуальним курсом НБУ.</small>
          </fieldset>
        </section>

        <section className="panel settings-card">
          <div className="settings-card-heading"><div className="settings-section-icon"><Building2 size={17} /></div><div><h3>Реквізити ФОП</h3><p>Дані для рахунків і податкових розрахунків</p></div></div>
          <div className="settings-form-grid">
            <FormField id="settings-group" label="Група оподаткування">
              <select id="settings-group" value={draft.group} onChange={(event) => setField('group', Number(event.target.value))}><option value={1}>1 група · максимальні базові ставки</option><option value={2}>2 група · максимальні базові ставки</option><option value={3}>3 група · єдиний податок</option></select>
              <div className="settings-group-summary"><b>{groupDescription}</b><span>Спрощена система</span><small>Базова ставка ЄП: {taxSettings.singleTax.mode === 'fixed' ? `${taxSettings.singleTax.minWageRate * 100}% мінімальної зарплати на місяць` : `${taxSettings.singleTax.rate * 100}% доходу`}</small></div>
            </FormField>
            <FormField id="settings-rnokpp" label="РНОКПП" error={errors.rnokpp}>
              <input ref={(element) => { fieldRefs.current.rnokpp = element }} id="settings-rnokpp" value={draft.rnokpp} onChange={(event) => setField('rnokpp', event.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" autoComplete="off" aria-invalid={Boolean(errors.rnokpp)} aria-describedby={errors.rnokpp ? 'settings-rnokpp-error' : undefined} />
            </FormField>
            <FormField id="settings-kved" label="Основний КВЕД">
              <select id="settings-kved" value={draft.kved} onChange={(event) => setField('kved', event.target.value)}>{kvedOptions.map(([code, title]) => <option key={code} value={code}>{code} · {title}</option>)}</select>
            </FormField>
            <FormField id="settings-iban" label="IBAN" error={errors.iban}>
              <div className="settings-input-action">{getBankName(draft.iban) && <span className="settings-bank-mark" title={getBankName(draft.iban)} aria-label={getBankName(draft.iban)}><Building2 size={15} /></span>}<input ref={(element) => { fieldRefs.current.iban = element }} id="settings-iban" value={formatIban(draft.iban)} onChange={(event) => setField('iban', formatIban(event.target.value))} autoComplete="off" aria-invalid={Boolean(errors.iban)} aria-describedby={errors.iban ? 'settings-iban-error' : undefined} placeholder="UA00 0000 0000 0000 0000 0000 0000" /><CopyButton value={normalizedIban(draft.iban)} notify={notify} /></div>
            </FormField>
            <FormField id="settings-swift" label="SWIFT / BIC" error={errors.swift}>
              <div className="settings-input-action"><input ref={(element) => { fieldRefs.current.swift = element }} id="settings-swift" value={draft.swift} onChange={(event) => setField('swift', event.target.value.toUpperCase())} autoComplete="off" aria-invalid={Boolean(errors.swift)} aria-describedby={errors.swift ? 'settings-swift-error' : undefined} placeholder="Наприклад, EXAMPLED" /><CopyButton value={draft.swift.trim()} notify={notify} /></div>
            </FormField>
          </div>
        </section>

        <section className="panel settings-card">
          <div className="settings-card-heading"><div className="settings-section-icon"><Monitor size={17} /></div><div><h3>Інтеграції та нагадування</h3><p>Керуйте синхронізацією та автоматизацією</p></div></div>
          <div className="settings-integration-list">
            <Toggle label="Нагадування Telegram-бота про податки" description="За 7 та 1 день до дедлайну" checked={draft.settings.telegramTaxReminders} onChange={(value) => {
              if (value && !draft.telegram.connected) return notify('Спочатку підключіть Telegram', 'error')
              setField('settings.telegramTaxReminders', value)
            }} />
            <Toggle label="Синхронізація з Monobank API" description={draft.settings.syncMonobank ? `Активно · Останнє оновлення: ${formatLastSync(draft.lastSyncAt)}` : 'Демо-синхронізація банківських надходжень'} checked={draft.settings.syncMonobank} onChange={(value) => {
              setField('settings.syncMonobank', value)
              setField('syncMonobank', value)
              if (value) setField('lastSyncAt', new Date().toISOString())
            }} />
            <Toggle label="Автоматичний курс НБУ в інвойсах" description="Підставляти курс автоматично; ручний режим доступний у редакторі" checked={draft.settings.autoNbuRate} onChange={(value) => setField('settings.autoNbuRate', value)} />
          </div>
        </section>
      </>}

      {activeTab === 'billing' && <section className="panel settings-card settings-billing-card">
        <div className="settings-card-heading"><div className="settings-section-icon"><Building2 size={17} /></div><div><h3>Тариф та оплата</h3><p>Поточний тариф: <span className={`plan-badge plan-${planName(draft.plan).toLowerCase()}`}>{planName(draft.plan)}</span></p></div></div>
        <div className="settings-demo-plan">
          <label htmlFor="settings-demo-plan">План для тестування</label>
          <select id="settings-demo-plan" value={draft.plan || 'free'} onChange={setDemoPlan}><option value="free">Free</option><option value="pro">Pro</option><option value="business">Business</option></select>
          <small>Демо-перемикач тарифу для перевірки доступу до функцій. Не змінює платіжні дані.</small>
        </div>
        <PricingPlans />
      </section>}
      {activeTab === 'accountant' && <AccountantAccess />}
      {activeTab !== 'profile' && activeTab !== 'billing' && activeTab !== 'accountant' && <section className="panel settings-card settings-coming-soon"><div className="settings-section-icon"><Building2 size={18} /></div><h3>{tabs.find((tab) => tab.id === activeTab)?.label}</h3><p>Цей розділ буде доступний у наступному етапі налаштувань.</p></section>}
    </form>

    <footer className="settings-savebar">
      <button className="button button-secondary" type="button" onClick={cancelChanges} disabled={!isDirty}>Скасувати</button>
      <button className="button button-primary" type="button" onClick={save} disabled={!isDirty}>Зберегти зміни</button>
    </footer>

    {unsavedOpen && <Modal title="Є незбережені зміни" onClose={() => setUnsavedOpen(false)}>
      <div className="settings-confirm">
        <p>Вийти без збереження?</p>
        <div><button className="button button-secondary" type="button" onClick={() => setUnsavedOpen(false)}>Залишитися</button><button className="button button-danger" type="button" onClick={confirmLeave}>Вийти без збереження</button></div>
      </div>
    </Modal>}
  </SettingsLayout>
}
