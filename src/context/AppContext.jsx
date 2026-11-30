import { createContext, useContext, useMemo } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { useTimer } from '../hooks/useTimer'
import { invoiceTotal } from '../lib/invoices'
import { toDateInput } from '../lib/format'
import { createId } from '../lib/id'

const AppContext = createContext(null)
const thisYear = new Date().getFullYear()
const id = createId

function seedData(user) {
  let selectedPlan = user ? 'pro' : 'free'
  const trialEndsAt = user ? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString() : ''
  try {
    const pendingPlan = localStorage.getItem('fopilot:pending-plan')
    if (user && ['pro', 'business'].includes(pendingPlan)) selectedPlan = pendingPlan
  } catch (error) {
    console.error('Не вдалося прочитати обраний тариф', error)
  }
  const clients = [
    { id: id(), name: 'Stripe Inc.', country: 'США', currency: 'USD', contract: 'STR-2025-01', email: '', rate: 65, status: 'active' },
    { id: id(), name: 'Upwork Global', country: 'США', currency: 'USD', contract: '', email: '', rate: 50, status: 'active' },
    { id: id(), name: 'Toptal LLC', country: 'США', currency: 'USD', contract: 'TPL-2408', email: '', rate: 75, status: 'active' },
    { id: id(), name: 'Outsource Berlin GmbH', country: 'Німеччина', currency: 'EUR', contract: 'OB-12/25', email: '', rate: 60, status: 'active' },
    { id: id(), name: 'TechCorp UK', country: 'Велика Британія', currency: 'GBP', contract: '', email: '', rate: 55, status: 'active' },
    { id: id(), name: 'ТОВ «АйТі Лабс»', country: 'Україна', currency: 'UAH', contract: 'ITL-2025', email: '', rate: 1500, status: 'active' },
    { id: id(), name: 'Northstar Studio', country: 'Канада', currency: 'USD', contract: 'NS-008', email: '', rate: 58, status: 'active' },
    { id: id(), name: 'Pixelcraft OÜ', country: 'Естонія', currency: 'EUR', contract: '', email: '', rate: 52, status: 'archived' },
  ]
  const makeInvoice = (client, number, status, monthsAgo, amount) => {
    const date = new Date()
    date.setMonth(date.getMonth() - monthsAgo)
    const issueDate = toDateInput(date)
    const due = new Date(date)
    due.setDate(due.getDate() + 14)
    return {
      id: id(), number, clientId: client.id, currency: client.currency, lang: client.country === 'Україна' ? 'UA' : 'EN',
      status, issueDate, dueDate: toDateInput(due),
      items: [{ desc: 'Розробка програмного забезпечення', qty: 1, unit: 'проєкт', rate: amount }],
      discount: 0, taxRate: 0, bankAccountType: 'IBAN', bankAccount: '', paidAt: status === 'paid' ? issueDate : '',
    }
  }
  const invoices = [
    makeInvoice(clients[0], `INV-${thisYear}-001`, 'paid', 1, 4200),
    makeInvoice(clients[3], `INV-${thisYear}-002`, 'sent', 0, 3600),
    makeInvoice(clients[1], `INV-${thisYear}-003`, 'draft', 0, 1800),
    makeInvoice(clients[2], `INV-${thisYear}-004`, 'paid', 2, 5100),
    makeInvoice(clients[5], `INV-${thisYear}-005`, 'paid', 3, 78000),
    makeInvoice(clients[4], `INV-${thisYear}-006`, 'sent', 1, 2400),
  ]
  const incomes = Array.from({ length: 10 }, (_, index) => {
    const date = new Date(thisYear, Math.max(0, new Date().getMonth() - index), 12)
    const client = clients[index % 6]
    const amount = client.currency === 'UAH' ? 78000 : 1400 + (index % 4) * 350
    const nbuRate = client.currency === 'UAH' ? 1 : client.currency === 'EUR' ? 44.2 : client.currency === 'GBP' ? 51.3 : 41.5
    return {
      id: id(), date: toDateInput(date), clientId: client.id, description: 'Оплата за послуги розробки',
      amount, currency: client.currency, nbuRate, amountUAH: Math.round(amount * nbuRate),
      source: 'bank', invoiceId: '', document: '',
    }
  })
  const week = new Date()
  week.setDate(week.getDate() - (week.getDay() + 6) % 7)
  week.setHours(0, 0, 0, 0)
  const atHour = (dayOffset, hour, minute = 0) => {
    const date = new Date(week)
    date.setDate(date.getDate() + dayOffset)
    date.setHours(hour, minute, 0, 0)
    return date.toISOString()
  }
  const timeEntries = [
    { id: id(), clientId: clients[0].id, title: 'Інтеграція платіжного API', rate: 65, start: atHour(0, 9), end: atHour(0, 12, 30), invoiced: false },
    { id: id(), clientId: clients[3].id, title: 'Адаптивна верстка', rate: 60, start: atHour(1, 13), end: atHour(1, 16), invoiced: false },
    { id: id(), clientId: clients[2].id, title: 'Code review', rate: 75, start: atHour(2, 10), end: atHour(2, 11, 45), invoiced: true },
    { id: id(), clientId: clients[1].id, title: 'Планування спринту', rate: 50, start: atHour(3, 14), end: atHour(3, 17), invoiced: false },
  ]
  return {
    profile: {
      fullName: user?.displayName || '', email: user?.email || '', avatar: user?.photoURL || '', rnokpp: '', iban: '', swift: '',
      kved: '62.01', group: 3, activity: 'IT-фрилансер', currency: 'USD', bankName: '', syncMonobank: false, address: '',
      vatPayer: false, receivesFx: true, theme: 'dark', telegram: { username: '', connected: false },
      settings: { telegramTaxReminders: false, syncMonobank: false, autoNbuRate: true },
      plan: selectedPlan, trialEndsAt, onboarded: false,
    },
    clients, invoices, timeEntries, runningTimer: null, incomes, payments: [],
  }
}

export function AppProvider({ children, user }) {
  const storageKey = user?.uid ? `fopilot:${user.uid}:data-v1` : 'fopilot:guest:data-v1'
  const [state, setData] = useLocalStorage(storageKey, () => seedData(user))
  const timerMs = useTimer(state.runningTimer)
  const update = (patch) => setData((current) => ({ ...(current || state), ...patch }))

  const actions = {
    updateProfile: (profile) => update({ profile: { ...state.profile, ...profile } }),
    addClient: (client) => update({ clients: [{ ...client, id: id(), status: 'active' }, ...state.clients] }),
    updateClient: (clientId, patch) => update({ clients: state.clients.map((client) => client.id === clientId ? { ...client, ...patch } : client) }),
    addInvoice: (invoice) => update({ invoices: [invoice, ...state.invoices] }),
    updateInvoice: (invoiceId, invoice) => update({ invoices: state.invoices.map((item) => item.id === invoiceId ? invoice : item) }),
    saveInvoice: (invoice, nbuRate) => {
      const previous = state.invoices.find((item) => item.id === invoice.id)
      const recordPayment = invoice.status === 'paid' && previous?.status !== 'paid'
      const reversePayment = previous?.status === 'paid' && invoice.status !== 'paid'
      const amount = invoiceTotal(invoice)
      const savedInvoice = { ...invoice, paidAt: invoice.status === 'paid' ? (invoice.paidAt || toDateInput()) : '' }
      update({
        invoices: previous
          ? state.invoices.map((item) => item.id === invoice.id ? savedInvoice : item)
          : [savedInvoice, ...state.invoices],
        ...(reversePayment ? { incomes: state.incomes.filter((income) => income.invoiceId !== invoice.id) } : {}),
        ...(recordPayment ? {
          incomes: [{
            id: id(), date: savedInvoice.paidAt, clientId: invoice.clientId, description: `Оплата інвойсу ${invoice.number}`,
            amount, currency: invoice.currency, nbuRate, amountUAH: Math.round(amount * nbuRate),
            source: 'invoice', invoiceId: invoice.id, document: '',
          }, ...state.incomes],
        } : {}),
      })
    },
    deleteInvoice: (invoiceId) => update({ invoices: state.invoices.filter((invoice) => invoice.id !== invoiceId) }),
    addIncome: (income) => update({ incomes: [{ ...income, id: id() }, ...state.incomes] }),
    addIncomes: (incomes) => update({ incomes: [...incomes, ...state.incomes] }),
    deleteIncome: (incomeId) => update({ incomes: state.incomes.filter((income) => income.id !== incomeId) }),
    addPayment: (payment) => update({ payments: [{ ...payment, id: id() }, ...state.payments] }),
    startTimer: (clientId, title, rate) => update({ runningTimer: { startedAt: new Date().toISOString(), pausedMs: 0, pausedAt: null, clientId, title, rate } }),
    pauseTimer: () => {
      if (!state.runningTimer || state.runningTimer.pausedAt) return
      update({ runningTimer: { ...state.runningTimer, pausedAt: new Date().toISOString() } })
    },
    resumeTimer: () => {
      if (!state.runningTimer?.pausedAt) return
      const pausedMs = Number(state.runningTimer.pausedMs || 0)
        + Date.now() - new Date(state.runningTimer.pausedAt).getTime()
      update({ runningTimer: { ...state.runningTimer, pausedAt: null, pausedMs } })
    },
    stopTimer: () => {
      if (!state.runningTimer) return
      const stopAt = state.runningTimer.pausedAt ? new Date(state.runningTimer.pausedAt).getTime() : Date.now()
      const elapsed = Math.max(0, stopAt - new Date(state.runningTimer.startedAt).getTime() - (Number(state.runningTimer.pausedMs) || 0))
      update({
        runningTimer: null,
        timeEntries: [{
          id: id(), clientId: state.runningTimer.clientId, title: state.runningTimer.title, rate: state.runningTimer.rate,
          start: state.runningTimer.startedAt, end: new Date(stopAt).toISOString(),
          pausedMs: Number(state.runningTimer.pausedMs) || 0, durationMs: elapsed, invoiced: false,
        }, ...state.timeEntries],
      })
    },
    addTimeEntry: (entry) => update({ timeEntries: [{ ...entry, id: id(), invoiced: false }, ...state.timeEntries] }),
    markTimeInvoiced: (entryIds, invoiceId) => update({ timeEntries: state.timeEntries.map((entry) => entryIds.includes(entry.id) ? { ...entry, invoiced: true, invoiceId } : entry) }),
  }

  const value = useMemo(() => ({ ...state, ...actions, timerMs }), [state, timerMs])
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp має використовуватися всередині AppProvider')
  return context
}
