import { createContext, useContext, useEffect, useMemo } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { useTimer } from '../hooks/useTimer'
import { invoiceTotal } from '../lib/invoices'
import { toDateInput } from '../lib/format'
import { createId } from '../lib/id'
import { createInvoiceFromRecurring, getNextRecurringDate, processDueRecurringInvoices, recurringFrequencies } from '../lib/recurringInvoices'
import { getFopDataStorageKey, useFop } from './FopContext'

const AppContext = createContext(null)
const thisYear = new Date().getFullYear()
const id = createId
const teamTaskStatuses = ['todo', 'in_progress', 'done']
const teamMemberRoles = ['admin', 'member', 'viewer']

function assertBusinessPlan(profile) {
  if (profile?.plan !== 'business') throw new Error('Функції команди доступні лише в тарифі Business')
}

function requireTeam(teams, teamId) {
  const team = teams.find((item) => item.id === teamId)
  if (!team) throw new Error('Команду не знайдено')
  return team
}

function seedData(user, fopRecord, userPlan) {
  let selectedPlan = userPlan || (user ? 'pro' : 'free')
  const trialEndsAt = user ? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString() : ''
  try {
    const pendingPlan = localStorage.getItem('fopilot:pending-plan')
    if (!userPlan && user && ['pro', 'business'].includes(pendingPlan)) selectedPlan = pendingPlan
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
      bankRate: client.currency === 'UAH' ? 1 : nbuRate - (index % 2 ? 0.18 : 0.07),
      commissionType: 'percent',
      commissionValue: index % 2 ? 0.8 : 0.5,
    }
  })
  const expenses = [
    { id: id(), name: 'Cursor Pro', category: 'software', amount: 20, currency: 'USD', date: `${thisYear}-01-01`, recurringMonthly: true },
    { id: id(), name: 'ChatGPT Plus', category: 'software', amount: 20, currency: 'USD', date: `${thisYear}-01-01`, recurringMonthly: true },
    { id: id(), name: 'Figma Professional', category: 'software', amount: 15, currency: 'USD', date: `${thisYear}-01-01`, recurringMonthly: true },
    { id: id(), name: 'Хмарний хостинг', category: 'software', amount: 12, currency: 'USD', date: `${thisYear}-01-01`, recurringMonthly: true },
    { id: id(), name: 'Коворкінг', category: 'office', amount: 4500, currency: 'UAH', date: `${thisYear}-02-12`, recurringMonthly: false },
  ]
  const recurringInvoiceDate = getNextRecurringDate({ frequency: 'monthly', dayOfMonth: 1 })
  const recurringInvoices = [{
    id: id(),
    invoice: {
      id: id(),
      number: `REC-${thisYear}-001`,
      clientId: clients[0].id,
      currency: 'USD',
      lang: 'EN',
      status: 'draft',
      issueDate: toDateInput(),
      dueDate: toDateInput(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)),
      items: [{ desc: 'Щомісячна підтримка та розробка', qty: 20, unit: 'год', rate: 65 }],
      discount: 0,
      taxRate: 0,
      bankAccountType: 'IBAN',
      bankAccount: '',
      paidAt: '',
    },
    frequency: 'monthly',
    dayOfMonth: 1,
    dayOfWeek: 1,
    nextIssueDate: recurringInvoiceDate,
    endDate: '',
    autoSendEmail: true,
    status: 'active',
    createdAt: new Date().toISOString(),
  }]
  const currentQuarter = Math.floor(new Date().getMonth() / 3) + 1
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
      fullName: fopRecord?.fullName || user?.displayName || '', email: user?.email || '', avatar: user?.photoURL || '', rnokpp: fopRecord?.rnokpp || '', iban: fopRecord?.iban || '', swift: '',
      kved: fopRecord?.kved || '62.01', group: Number(fopRecord?.group) || 3, activity: 'IT-фрилансер', currency: fopRecord?.currency || 'USD', bankName: '', syncMonobank: false, address: '',
      vatPayer: false, receivesFx: true, theme: 'dark', telegram: { username: '', connected: false },
      settings: { telegramTaxReminders: false, syncMonobank: false, autoNbuRate: true },
      plan: selectedPlan, trialEndsAt, onboarded: Boolean(fopRecord && fopRecord.id !== 'primary'),
    },
    clients, invoices, timeEntries, runningTimer: null, incomes, payments: [], teams: [],
    recurringInvoices,
    expenses,
    taxReserveContributions: [{
      id: id(),
      period: `${thisYear}-Q${currentQuarter}`,
      amount: 12000,
      createdAt: new Date().toISOString(),
      note: 'Демо-відкладання',
    }],
  }
}

export function AppProvider({ children, user, fopId = 'primary' }) {
  const fopContext = useFop()
  const fopRecord = fopContext.fops.find((fop) => fop.id === fopId) || fopContext.activeFop
  const storageKey = getFopDataStorageKey(user?.uid, fopId)
  const [state, setData] = useLocalStorage(storageKey, () => seedData(user, fopRecord, fopContext.userPlan))
  const timerMs = useTimer(state.runningTimer)
  const assertOwnerMode = () => {
    if (fopContext.isAccountantView) throw new Error('Недоступно в режимі бухгалтера')
  }
  const update = (patch) => {
    assertOwnerMode()
    setData((current) => ({ ...(current || state), ...patch }))
  }

  useEffect(() => {
    if (fopContext.isAccountantView) return
    setData((current) => {
      const normalized = {
        ...(current || seedData(user, fopRecord, fopContext.userPlan)),
        recurringInvoices: current?.recurringInvoices || [],
        expenses: current?.expenses || [],
        taxReserveContributions: current?.taxReserveContributions || [],
      }
      return processDueRecurringInvoices(normalized)
    })
  }, [storageKey, fopContext.isAccountantView])

  useEffect(() => {
    fopContext.syncActiveFop(state.profile)
  }, [state.profile, fopContext.syncActiveFop])

  const actions = {
    updateProfile: (profile) => {
      if (profile.plan) fopContext.setUserPlan(profile.plan)
      update({ profile: { ...state.profile, ...profile, plan: profile.plan || fopContext.userPlan } })
    },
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
            bankRate: nbuRate, commissionType: 'fixed', commissionValue: 0,
            source: 'invoice', invoiceId: invoice.id, document: '',
          }, ...state.incomes],
        } : {}),
      })
    },
    deleteInvoice: (invoiceId) => update({ invoices: state.invoices.filter((invoice) => invoice.id !== invoiceId) }),
    addIncome: (income) => update({ incomes: [{ ...income, id: id() }, ...state.incomes] }),
    addIncomes: (incomes) => update({ incomes: [...incomes, ...state.incomes] }),
    deleteIncome: (incomeId) => update({ incomes: state.incomes.filter((income) => income.id !== incomeId) }),
    addExpense: (expense) => update({ expenses: [{ ...expense, id: id() }, ...(state.expenses || [])] }),
    deleteExpense: (expenseId) => update({ expenses: (state.expenses || []).filter((expense) => expense.id !== expenseId) }),
    addTaxReserveContribution: (period, amount, note = '') => {
      const numericAmount = Number(amount)
      if (!/^\d{4}-Q[1-4]$/.test(period)) throw new Error('Вкажіть коректний квартал')
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) throw new Error('Вкажіть суму більше нуля')
      const contribution = { id: id(), period, amount: numericAmount, createdAt: new Date().toISOString(), note }
      update({ taxReserveContributions: [contribution, ...(state.taxReserveContributions || [])] })
      return contribution
    },
    createRecurringInvoice: (recurringData) => {
      if (!recurringFrequencies.includes(recurringData.frequency)) throw new Error('Оберіть періодичність інвойсу')
      if (!recurringData.invoice?.clientId || !recurringData.invoice?.items?.length) throw new Error('Для регулярного інвойсу потрібен клієнт і позиція')
      if (recurringData.frequency === 'weekly'
        ? !Number.isInteger(Number(recurringData.dayOfWeek)) || Number(recurringData.dayOfWeek) < 0 || Number(recurringData.dayOfWeek) > 6
        : !Number.isInteger(Number(recurringData.dayOfMonth)) || Number(recurringData.dayOfMonth) < 1 || Number(recurringData.dayOfMonth) > 28) {
        throw new Error('Вкажіть коректний день виставлення')
      }
      if (recurringData.endDate && (!/^\d{4}-\d{2}-\d{2}$/.test(recurringData.endDate)
        || Number.isNaN(new Date(`${recurringData.endDate}T12:00:00`).getTime()))) throw new Error('Вкажіть коректну дату завершення')
      const duplicate = (state.recurringInvoices || []).some((item) => item.invoice?.id === recurringData.invoice.id)
      if (duplicate) throw new Error('Для цього інвойсу вже створено регулярний розклад')
      const schedule = {
        ...recurringData,
        id: id(),
        nextIssueDate: getNextRecurringDate(recurringData),
        status: 'active',
        createdAt: new Date().toISOString(),
      }
      if (schedule.endDate && schedule.nextIssueDate > schedule.endDate) throw new Error('Дата завершення має бути після наступного виставлення')
      update({ recurringInvoices: [schedule, ...(state.recurringInvoices || [])] })
      return schedule.id
    },
    setRecurringInvoiceStatus: (recurringId, status) => {
      if (!['active', 'paused'].includes(status)) throw new Error('Оберіть коректний статус регулярного інвойсу')
      const recurring = (state.recurringInvoices || []).find((item) => item.id === recurringId)
      if (!recurring) throw new Error('Регулярний інвойс не знайдено')
      if (recurring.status === 'completed') throw new Error('Розклад регулярного інвойсу вже завершено')
      update({
        recurringInvoices: (state.recurringInvoices || []).map((item) => item.id === recurringId ? { ...item, status } : item),
      })
    },
    issueRecurringInvoiceNow: (recurringId) => {
      const recurring = (state.recurringInvoices || []).find((item) => item.id === recurringId)
      if (!recurring) throw new Error('Регулярний інвойс не знайдено')
      if (recurring.status === 'completed') throw new Error('Розклад регулярного інвойсу вже завершено')
      const today = toDateInput()
      if (recurring.endDate && today > recurring.endDate) throw new Error('Термін дії регулярного інвойсу завершився')
      if (state.invoices.some((invoice) => invoice.recurringInvoiceId === recurringId && invoice.recurringIssueDate === today)) {
        throw new Error('Інвойс за сьогодні вже створено')
      }
      const invoice = createInvoiceFromRecurring(recurring, state.invoices, today)
      let nextIssueDate = recurring.nextIssueDate
      if (nextIssueDate <= today) nextIssueDate = getNextRecurringDate(recurring)
      const completed = Boolean(recurring.endDate && nextIssueDate > recurring.endDate)
      update({
        invoices: [invoice, ...state.invoices],
        recurringInvoices: (state.recurringInvoices || []).map((item) => item.id === recurringId
          ? { ...item, nextIssueDate, status: completed ? 'completed' : item.status }
          : item),
      })
      return invoice
    },
    addPayment: (payment) => update({ payments: [{ ...payment, id: id() }, ...state.payments] }),
    createTeam: (teamData) => {
      assertBusinessPlan({ plan: fopContext.userPlan })
      const team = {
        ...teamData,
        id: id(),
        members: [{
          id: id(),
          name: state.profile.fullName || 'Власник',
          email: state.profile.email || '',
          role: 'admin',
          status: 'active',
        }],
        tasks: [],
        createdAt: new Date().toISOString(),
      }
      update({ teams: [team, ...(state.teams || [])] })
      return team.id
    },
    inviteTeamMember: (teamId, email, role) => {
      assertBusinessPlan({ plan: fopContext.userPlan })
      const teams = state.teams || []
      const team = requireTeam(teams, teamId)
      const normalizedEmail = String(email || '').trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw new Error('Введіть коректну email-адресу')
      if (!teamMemberRoles.includes(role)) throw new Error('Оберіть коректну роль учасника')
      if (team.members.length >= 5) throw new Error('Досягнуто ліміт тарифу Business (5 осіб)')
      if (team.members.some((member) => member.email.toLowerCase() === normalizedEmail)) throw new Error('Цю email-адресу вже додано до команди')
      const member = {
        id: id(),
        name: normalizedEmail.split('@')[0],
        email: normalizedEmail,
        role,
        status: 'invited',
      }
      update({ teams: teams.map((item) => item.id === teamId ? { ...item, members: [...item.members, member] } : item) })
      return member
    },
    addTeamTask: (teamId, taskData) => {
      assertBusinessPlan({ plan: fopContext.userPlan })
      const teams = state.teams || []
      const team = requireTeam(teams, teamId)
      if (!team.members.some((member) => member.id === taskData.assigneeId)) throw new Error('Оберіть учасника цієї команди')
      if (!teamTaskStatuses.includes(taskData.status)) throw new Error('Оберіть коректний статус завдання')
      const estimatedHours = Number(taskData.estimatedHours)
      if (!Number.isFinite(estimatedHours) || estimatedHours < 0) throw new Error('Оцінка часу має бути невід’ємним числом')
      const task = { ...taskData, estimatedHours, id: id(), createdAt: new Date().toISOString() }
      update({ teams: teams.map((item) => item.id === teamId ? { ...item, tasks: [task, ...item.tasks] } : item) })
      return task
    },
    updateTeamTaskStatus: (teamId, taskId, status) => {
      assertBusinessPlan({ plan: fopContext.userPlan })
      if (!teamTaskStatuses.includes(status)) throw new Error('Оберіть коректний статус завдання')
      const teams = state.teams || []
      const team = requireTeam(teams, teamId)
      if (!team.tasks.some((task) => task.id === taskId)) throw new Error('Завдання не знайдено')
      update({ teams: teams.map((item) => item.id === teamId
        ? { ...item, tasks: item.tasks.map((task) => task.id === taskId ? { ...task, status } : task) }
        : item) })
    },
    startTimer: (clientId, title, rate, teamTimer = {}) => update({
      runningTimer: { startedAt: new Date().toISOString(), pausedMs: 0, pausedAt: null, clientId, title, rate, ...teamTimer },
    }),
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
          teamId: state.runningTimer.teamId, teamTaskId: state.runningTimer.teamTaskId, teamMemberId: state.runningTimer.teamMemberId,
          start: state.runningTimer.startedAt, end: new Date(stopAt).toISOString(),
          pausedMs: Number(state.runningTimer.pausedMs) || 0, durationMs: elapsed, invoiced: false,
        }, ...state.timeEntries],
      })
    },
    addTimeEntry: (entry) => update({ timeEntries: [{ ...entry, id: id(), invoiced: false }, ...state.timeEntries] }),
    markTimeInvoiced: (entryIds, invoiceId) => update({ timeEntries: state.timeEntries.map((entry) => entryIds.includes(entry.id) ? { ...entry, invoiced: true, invoiceId } : entry) }),
  }

  const value = useMemo(() => ({
    ...state,
    profile: { ...state.profile, plan: fopContext.userPlan },
    ...actions,
    timerMs,
    isAccountantView: fopContext.isAccountantView,
  }), [state, timerMs, fopContext.userPlan, fopContext.isAccountantView])
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp має використовуватися всередині AppProvider')
  return context
}
