import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { mockAuth } from '../lib/mockAuth'

const AuthContext = createContext(null)
const authMode = import.meta.env.VITE_AUTH_MODE === 'firebase' ? 'firebase' : 'mock'

export function getAuthErrorMessage(error) {
  const code = error?.code || error?.message
  const messages = {
    'firebase/not-configured': 'Firebase не налаштовано. Перевірте файл .env.local та налаштування Firebase.',
    'mock/crypto-unavailable': 'Браузер не підтримує безпечне хешування паролів. Відкрийте сайт через HTTPS або localhost.',
    'mock/storage-error': 'Не вдалося отримати демо-акаунти з локального сховища.',
    'auth/email-already-in-use': 'Ця електронна адреса вже зареєстрована.',
    'auth/account-exists-with-different-credential': 'Цей email уже зареєстровано іншим способом (наприклад, через Google). Увійдіть ним.',
    'auth/invalid-email': 'Введіть коректну електронну адресу.',
    'auth/invalid-credential': 'Неправильна електронна адреса або пароль.',
    'auth/invalid-login-credentials': 'Неправильна електронна адреса або пароль.',
    'auth/user-not-found': 'Неправильна електронна адреса або пароль.',
    'auth/wrong-password': 'Неправильна електронна адреса або пароль.',
    'auth/weak-password': 'Пароль має містити щонайменше 8 символів.',
    'auth/too-many-requests': 'Забагато спроб. Зачекайте та спробуйте ще раз.',
    'auth/network-request-failed': 'Немає з’єднання. Перевірте інтернет і спробуйте ще раз.',
    'auth/popup-closed-by-user': 'Вхід через Google було скасовано.',
    'auth/popup-blocked': 'Спливаюче вікно заблоковано. Дозвольте його для цього сайту.',
    'auth/unauthorized-domain': 'Домен не дозволений у Firebase Authentication.',
    'auth/operation-not-allowed': 'Увімкніть цей спосіб входу в Firebase Console.',
  }
  return messages[code] || 'Не вдалося виконати дію. Перевірте дані та спробуйте ще раз.'
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [configurationError, setConfigurationError] = useState('')

  useEffect(() => {
    if (authMode === 'mock') {
      try {
        setUser(mockAuth.getCurrentUser())
      } finally {
        setLoading(false)
      }
      return undefined
    }

    let active = true
    let unsubscribe
    const initializeFirebase = async () => {
      try {
        const { firebaseAuth, isFirebaseConfigured } = await import('../lib/firebaseAuth')
        if (!active) return
        if (!isFirebaseConfigured) {
          setConfigurationError('Firebase не налаштовано. Перевірте файл .env.local та налаштування Firebase.')
          setLoading(false)
          return
        }
        unsubscribe = firebaseAuth.subscribe((firebaseUser) => {
          setUser(firebaseUser)
          setLoading(false)
        }, (error) => {
          console.error('Firebase authentication state error', error)
          setConfigurationError(getAuthErrorMessage(error))
          setLoading(false)
        })
        const firebaseUser = await firebaseAuth.completeRedirect()
        if (!active || !firebaseUser) return
        setUser(firebaseUser)
        if (sessionStorage.getItem('fopilot:firebase-callback')) {
          sessionStorage.removeItem('fopilot:firebase-callback')
          window.location.replace('/auth/callback')
        }
      } catch (error) {
        console.error('Firebase authentication initialization failed', error)
        if (!active) return
        setConfigurationError(getAuthErrorMessage(error))
        setLoading(false)
      }
    }
    initializeFirebase()
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  const clearConfigurationError = useCallback(() => setConfigurationError(''), [])
  const signInEmail = useCallback(async (email, password, remember = true) => {
    clearConfigurationError()
    const signedIn = authMode === 'firebase'
      ? await (await import('../lib/firebaseAuth')).firebaseAuth.signInEmail(email, password, remember)
      : await mockAuth.signInEmail(email, password, remember)
    setUser(signedIn)
    return signedIn
  }, [clearConfigurationError])
  const registerEmail = useCallback(async (email, password, fullName, remember = true) => {
    clearConfigurationError()
    const registered = authMode === 'firebase'
      ? await (await import('../lib/firebaseAuth')).firebaseAuth.registerEmail(email, password, fullName, remember)
      : await mockAuth.registerEmail(email, password, fullName, remember)
    setUser(registered)
    return registered
  }, [clearConfigurationError])
  const signInGoogle = useCallback(async (account = null, remember = true) => {
    clearConfigurationError()
    const signedIn = authMode === 'firebase'
      ? await (await import('../lib/firebaseAuth')).firebaseAuth.signInGoogle(remember)
      : await mockAuth.signInGoogle(account, remember)
    if (signedIn) setUser(signedIn)
    return signedIn
  }, [clearConfigurationError])
  const resetPassword = useCallback(async (email) => {
    if (authMode === 'firebase') return (await import('../lib/firebaseAuth')).firebaseAuth.resetPassword(email)
    return mockAuth.resetPassword(email)
  }, [])
  const signOut = useCallback(async () => {
    if (authMode === 'firebase') await (await import('../lib/firebaseAuth')).firebaseAuth.signOut()
    else await mockAuth.signOut()
    setUser(null)
  }, [])
  const completeRedirect = useCallback(async () => {
    if (authMode !== 'firebase') return null
    const redirectedUser = await (await import('../lib/firebaseAuth')).firebaseAuth.completeRedirect()
    if (redirectedUser) setUser(redirectedUser)
    return redirectedUser
  }, [])

  const value = useMemo(() => ({
    user, loading, authMode, configurationError, clearConfigurationError,
    signInEmail, registerEmail, signInGoogle, resetPassword, signOut, completeRedirect,
  }), [user, loading, configurationError, clearConfigurationError, signInEmail, registerEmail, signInGoogle, resetPassword, signOut, completeRedirect])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth має використовуватися всередині AuthProvider')
  return context
}
