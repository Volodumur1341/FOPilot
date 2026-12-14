import { createId } from './id'

const usersKey = 'fopilot:mock-users'
const localSessionKey = 'fopilot:mock-session'
const sessionKey = 'fopilot:mock-session-tab'

export const demoProviderAccounts = {
  google: [
  { uid: 'demo-google-olena', email: 'olena@example.com', displayName: 'Олена Демченко', photoURL: '', provider: 'google' },
  { uid: 'demo-google-andrii', email: 'andrii@example.com', displayName: 'Андрій Коваленко', photoURL: '', provider: 'google' },
  { uid: 'demo-google-business', email: 'business@example.com', displayName: 'Бізнес акаунт · Олена Коваленко', photoURL: '', provider: 'google', plan: 'business' },
  ],
  github: [
    { uid: 'demo-github-marta', email: 'marta@example.com', displayName: 'Марта Іваненко', photoURL: '', provider: 'github' },
    { uid: 'demo-github-taras', email: 'taras@example.com', displayName: 'Тарас Бондар', photoURL: '', provider: 'github' },
  ],
}

function readUsers() {
  try {
    return JSON.parse(localStorage.getItem(usersKey) || '[]')
  } catch (error) {
    console.error('Не вдалося прочитати mock-акаунти', error)
    throw new Error('mock/storage-error')
  }
}

function readSession() {
  try {
    const saved = localStorage.getItem(localSessionKey) || sessionStorage.getItem(sessionKey)
    return saved ? JSON.parse(saved) : null
  } catch (error) {
    console.error('Не вдалося прочитати mock-сесію', error)
    return null
  }
}

function saveSession(user, remember) {
  localStorage.removeItem(localSessionKey)
  sessionStorage.removeItem(sessionKey)
  const storage = remember ? localStorage : sessionStorage
  storage.setItem(remember ? localSessionKey : sessionKey, JSON.stringify(user))
}

async function hashPassword(password, salt) {
  if (!globalThis.crypto?.subtle) throw new Error('mock/crypto-unavailable')
  const bytes = new TextEncoder().encode(`${salt}:${password}`)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function normalizeEmail(email) {
  return email.trim().toLowerCase()
}

export const mockAuth = {
  getCurrentUser: readSession,
  async registerEmail(email, password, fullName, remember = true) {
    const normalizedEmail = normalizeEmail(email)
    const users = readUsers()
    if (users.some((user) => user.email === normalizedEmail)) throw new Error('auth/email-already-in-use')
    const salt = createId()
    const user = {
      uid: createId(),
      email: normalizedEmail,
      displayName: fullName.trim(),
      photoURL: '',
      provider: 'password',
      salt,
      passwordHash: await hashPassword(password, salt),
    }
    localStorage.setItem(usersKey, JSON.stringify([...users, user]))
    const sessionUser = { uid: user.uid, email: user.email, displayName: user.displayName, photoURL: '', provider: user.provider }
    saveSession(sessionUser, remember)
    return sessionUser
  },
  async signInEmail(email, password, remember = true) {
    const normalizedEmail = normalizeEmail(email)
    const user = readUsers().find((item) => item.email === normalizedEmail && item.passwordHash)
    if (!user || (await hashPassword(password, user.salt)) !== user.passwordHash) {
      throw new Error('auth/invalid-credential')
    }
    const sessionUser = { uid: user.uid, email: user.email, displayName: user.displayName, photoURL: '', provider: user.provider }
    saveSession(sessionUser, remember)
    return sessionUser
  },
  async signInGoogle(account, remember = true) {
    if (!account?.uid) throw new Error('auth/invalid-credential')
    if (['free', 'pro', 'business'].includes(account.plan)) {
      try {
        localStorage.setItem('fopilot:pending-plan', account.plan)
      } catch (error) {
        console.error('Не вдалося зберегти демо-тариф акаунта', error)
      }
    }
    const users = readUsers()
    const existing = users.find((user) => user.uid === account.uid)
    if (!existing) localStorage.setItem(usersKey, JSON.stringify([...users, account]))
    saveSession(account, remember)
    return account
  },
  async resetPassword() {
    return true
  },
  async signOut() {
    localStorage.removeItem(localSessionKey)
    sessionStorage.removeItem(sessionKey)
  },
  async completeRedirect() {
    return null
  },
}
