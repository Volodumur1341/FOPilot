import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { createId } from '../lib/id'
import { useAuth } from './AuthContext'

const FopContext = createContext(null)
const plans = ['free', 'pro', 'business']
const currencies = ['UAH', 'USD', 'EUR', 'GBP']

const demoFops = [
  {
    id: 'demo-olena',
    fullName: 'Олена Коваленко',
    rnokpp: '0000000001',
    group: 3,
    kved: '62.01',
    iban: `UA${'0'.repeat(27)}`,
    currency: 'USD',
  },
  {
    id: 'demo-andrii',
    fullName: 'Андрій Бондар',
    rnokpp: '0000000002',
    group: 2,
    kved: '62.02',
    iban: `UA${'1'.repeat(27)}`,
    currency: 'UAH',
  },
]

export function getFopDataStorageKey(userId, fopId) {
  const accountId = userId || 'guest'
  return fopId === 'primary'
    ? `fopilot:${accountId}:data-v1`
    : `fopilot:${accountId}:fop:${fopId}:data-v1`
}

function readLegacyProfile(user) {
  try {
    return JSON.parse(localStorage.getItem(getFopDataStorageKey(user?.uid, 'primary')) || '{}').profile || {}
  } catch (error) {
    console.error('Не вдалося прочитати основний профіль ФОП', error)
    return {}
  }
}

function createInitialState(user) {
  const legacyProfile = readLegacyProfile(user)
  let pendingPlan = ''
  try {
    pendingPlan = localStorage.getItem('fopilot:pending-plan') || ''
  } catch (error) {
    console.error('Не вдалося прочитати обраний тариф', error)
  }
  const userPlan = plans.includes(legacyProfile.plan)
    ? legacyProfile.plan
    : plans.includes(pendingPlan)
      ? pendingPlan
      : user ? 'pro' : 'free'

  return {
    userPlan,
    activeFopId: 'primary',
    fops: [{
      id: 'primary',
      fullName: legacyProfile.fullName || user?.displayName || '',
      rnokpp: legacyProfile.rnokpp || '',
      group: Number(legacyProfile.group) || 3,
      kved: legacyProfile.kved || '62.01',
      iban: legacyProfile.iban || '',
      currency: currencies.includes(legacyProfile.currency) ? legacyProfile.currency : 'USD',
    }, ...demoFops],
    accountantAccess: { email: '', active: false, token: '', fopIds: ['primary'] },
  }
}

function profileLabel(profile) {
  const parts = String(profile.fullName || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'Мій ФОП'
  const surname = parts.length > 1 ? parts[parts.length - 1] : parts[0]
  const initials = parts.slice(0, -1).map((part) => `${part[0]}.`).join('')
  return `ФОП ${surname}${initials ? ` ${initials}` : ''}`
}

export function FopProvider({ children }) {
  const { user } = useAuth()
  return <FopProviderState key={user?.uid || 'guest'} user={user}>{children}</FopProviderState>
}

function FopProviderState({ children, user }) {
  const storageKey = `fopilot:${user?.uid || 'guest'}:fops-v1`
  const initialState = useRef(null)
  if (!initialState.current) initialState.current = createInitialState(user)
  const [state, setState] = useLocalStorage(storageKey, () => initialState.current)
  const [isAccountantView, setIsAccountantView] = useState(false)
  const fops = Array.isArray(state.fops) && state.fops.length ? state.fops.slice(0, 5) : initialState.current.fops
  const activeFop = fops.find((fop) => fop.id === state.activeFopId) || fops[0]
  const accountantAccess = {
    ...initialState.current.accountantAccess,
    ...(state.accountantAccess || {}),
    fopIds: Array.isArray(state.accountantAccess?.fopIds) ? state.accountantAccess.fopIds : ['primary'],
  }
  const allowedFops = fops.filter((fop) => accountantAccess.fopIds.includes(fop.id))
  const isBusiness = state.userPlan === 'business'
  const assertOwnerMode = useCallback(() => {
    if (isAccountantView) throw new Error('Недоступно в режимі бухгалтера')
  }, [isAccountantView])

  const setUserPlan = useCallback((plan) => {
    assertOwnerMode()
    if (!plans.includes(plan)) throw new Error('Оберіть коректний тариф')
    setState((current) => ({ ...current, userPlan: plan }))
  }, [assertOwnerMode, setState])

  const switchFop = useCallback((fopId) => {
    if (!isBusiness) throw new Error('Кілька профілів ФОП доступні лише в тарифі Business')
    if (!fops.some((fop) => fop.id === fopId)) throw new Error('Профіль ФОП не знайдено')
    if (isAccountantView && !accountantAccess.fopIds.includes(fopId)) throw new Error('Бухгалтеру не надано доступ до цього ФОП')
    setState((current) => ({ ...current, activeFopId: fopId }))
  }, [accountantAccess.fopIds, fops, isAccountantView, isBusiness, setState])

  const addFop = useCallback((details) => {
    assertOwnerMode()
    if (!isBusiness) throw new Error('Кілька профілів ФОП доступні лише в тарифі Business')
    if (fops.length >= 5) throw new Error('Досягнуто ліміт тарифу Business (5 ФОП)')
    const fullName = String(details.fullName || '').trim()
    const rnokpp = String(details.rnokpp || '').trim()
    const group = Number(details.group)
    const kved = String(details.kved || '').trim()
    const iban = String(details.iban || '').replace(/\s/g, '').toUpperCase()
    const currency = details.currency
    if (fullName.length < 2) throw new Error('Вкажіть ПІБ ФОП')
    if (!/^\d{10}$/.test(rnokpp)) throw new Error('РНОКПП має містити рівно 10 цифр')
    if (![2, 3].includes(group)) throw new Error('Оберіть 2 або 3 групу оподаткування')
    if (!kved) throw new Error('Вкажіть основний КВЕД')
    if (iban && (!/^UA[A-Z0-9]{27}$/.test(iban))) throw new Error('IBAN має починатися з UA та містити 29 символів')
    if (!currencies.includes(currency)) throw new Error('Оберіть коректну валюту')
    const fop = { id: createId(), fullName, rnokpp, group, kved, iban, currency }
    setState((current) => ({ ...current, fops: [...current.fops, fop], activeFopId: fop.id }))
    return fop
  }, [assertOwnerMode, fops.length, isBusiness, setState])

  const syncActiveFop = useCallback((profile) => {
    setState((current) => ({
      ...current,
      fops: current.fops.map((fop) => fop.id === current.activeFopId
        ? {
          ...fop,
          fullName: profile.fullName || '',
          rnokpp: profile.rnokpp || '',
          group: Number(profile.group) || 3,
          kved: profile.kved || '62.01',
          iban: profile.iban || '',
          currency: currencies.includes(profile.currency) ? profile.currency : 'USD',
        }
        : fop),
    }))
  }, [setState])

  const setAccountantAccess = useCallback((patch) => {
    assertOwnerMode()
    setState((current) => ({
      ...current,
      accountantAccess: {
        ...(current.accountantAccess || {}),
        ...patch,
        fopIds: patch.fopIds
          ? patch.fopIds.filter((id) => (current.fops || []).some((fop) => fop.id === id))
          : current.accountantAccess?.fopIds || ['primary'],
      },
    }))
  }, [assertOwnerMode, setState])

  const generateGuestLink = useCallback(() => {
    assertOwnerMode()
    if (!isBusiness) throw new Error('Доступ бухгалтера доступний лише в тарифі Business')
    if (!accountantAccess.fopIds.some((id) => fops.some((fop) => fop.id === id))) throw new Error('Оберіть ФОП для доступу бухгалтера')
    if (!globalThis.crypto?.getRandomValues) throw new Error('Криптографічний генератор недоступний у цьому браузері')
    const bytes = new Uint8Array(24)
    globalThis.crypto.getRandomValues(bytes)
    const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
    setState((current) => ({ ...current, accountantAccess: { ...current.accountantAccess, token } }))
    return `${window.location.origin}/app?accountant=${token}`
  }, [accountantAccess.fopIds, assertOwnerMode, fops, isBusiness, setState])

  const startAccountantView = useCallback(() => {
    assertOwnerMode()
    if (!isBusiness) throw new Error('Режим бухгалтера доступний лише в тарифі Business')
    const selected = [...new Set([...accountantAccess.fopIds, activeFop.id])]
    if (!accountantAccess.fopIds.includes(activeFop.id)) setState((current) => ({
      ...current,
      accountantAccess: { ...current.accountantAccess, fopIds: selected },
    }))
    setIsAccountantView(true)
  }, [accountantAccess.fopIds, activeFop.id, assertOwnerMode, isBusiness, setState])

  const exitAccountantView = useCallback(() => setIsAccountantView(false), [])

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('accountant')
    if (!token || !isBusiness || !accountantAccess.active || token !== accountantAccess.token || !allowedFops.length) return
    setIsAccountantView(true)
    if (!accountantAccess.fopIds.includes(state.activeFopId)) {
      setState((current) => ({ ...current, activeFopId: allowedFops[0].id }))
    }
  }, [accountantAccess.active, accountantAccess.fopIds, accountantAccess.token, allowedFops, isBusiness, setState, state.activeFopId])

  const value = useMemo(() => ({
    fops,
    activeFop,
    activeFopId: activeFop.id,
    userPlan: state.userPlan,
    isBusiness,
    isAccountantView,
    accountantAccess,
    allowedFops,
    profileLabel,
    switchFop,
    addFop,
    syncActiveFop,
    setUserPlan,
    setAccountantAccess,
    generateGuestLink,
    startAccountantView,
    exitAccountantView,
  }), [
    fops, activeFop, state.userPlan, isBusiness, isAccountantView, accountantAccess,
    allowedFops, switchFop, addFop, syncActiveFop, setUserPlan, setAccountantAccess,
    generateGuestLink, startAccountantView, exitAccountantView,
  ])

  return <FopContext.Provider value={value}>{children}</FopContext.Provider>
}

export function useFop() {
  const context = useContext(FopContext)
  if (!context) throw new Error('useFop має використовуватися всередині FopProvider')
  return context
}
