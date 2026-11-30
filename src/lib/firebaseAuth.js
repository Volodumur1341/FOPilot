import { initializeApp } from '@firebase/app'
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from '@firebase/auth'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const isFirebaseConfigured = Object.values(config).every(Boolean)
const auth = isFirebaseConfigured ? getAuth(initializeApp(config)) : null
const googleProvider = new GoogleAuthProvider()
let redirectResultPromise

function requireAuth() {
  if (!auth) throw new Error('firebase/not-configured')
  return auth
}

export const firebaseAuth = {
  get auth() {
    return auth
  },
  subscribe(callback, onError) {
    return onAuthStateChanged(requireAuth(), callback, onError)
  },
  async signInEmail(email, password, remember) {
    const currentAuth = requireAuth()
    await setPersistence(currentAuth, remember ? browserLocalPersistence : browserSessionPersistence)
    return (await signInWithEmailAndPassword(currentAuth, email, password)).user
  },
  async registerEmail(email, password, fullName, remember) {
    const currentAuth = requireAuth()
    await setPersistence(currentAuth, remember ? browserLocalPersistence : browserSessionPersistence)
    const credential = await createUserWithEmailAndPassword(currentAuth, email, password)
    if (fullName) await updateProfile(credential.user, { displayName: fullName })
    return credential.user
  },
  async signInGoogle(remember) {
    const currentAuth = requireAuth()
    await setPersistence(currentAuth, remember ? browserLocalPersistence : browserSessionPersistence)
    try {
      return (await signInWithPopup(currentAuth, googleProvider)).user
    } catch (error) {
      if (['auth/popup-blocked', 'auth/popup-unsupported-environment'].includes(error.code)) {
        sessionStorage.setItem('fopilot:firebase-callback', '1')
        await signInWithRedirect(currentAuth, googleProvider)
        return null
      }
      throw error
    }
  },
  async resetPassword(email) {
    return sendPasswordResetEmail(requireAuth(), email)
  },
  async signOut() {
    return signOut(requireAuth())
  },
  async completeRedirect() {
    if (!redirectResultPromise) {
      redirectResultPromise = getRedirectResult(requireAuth()).then((result) => result?.user || null)
    }
    return redirectResultPromise
  },
}
