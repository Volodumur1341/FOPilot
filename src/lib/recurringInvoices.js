import { nextInvoiceNumber } from './invoices'
import { toDateInput } from './format'

export const recurringFrequencies = ['weekly', 'monthly', 'quarterly']

function dateAtNoon(year, month, day) {
  return new Date(year, month, day, 12)
}

export function getNextRecurringDate(schedule, fromDate = new Date()) {
  const current = new Date(fromDate)
  current.setHours(12, 0, 0, 0)
  if (schedule.frequency === 'weekly') {
    const targetDay = Number(schedule.dayOfWeek) || 0
    const daysAhead = (targetDay - current.getDay() + 7) % 7 || 7
    current.setDate(current.getDate() + daysAhead)
    return toDateInput(current)
  }

  const interval = schedule.frequency === 'quarterly' ? 3 : 1
  const day = Math.min(28, Math.max(1, Number(schedule.dayOfMonth) || 1))
  let year = current.getFullYear()
  let month = current.getMonth()
  let candidate = dateAtNoon(year, month, day)
  while (candidate <= current) {
    month += interval
    year += Math.floor(month / 12)
    month %= 12
    candidate = dateAtNoon(year, month, day)
  }
  return toDateInput(candidate)
}

export function advanceRecurringDate(dateValue, schedule) {
  if (schedule.frequency === 'weekly') {
    const date = new Date(`${dateValue}T12:00:00`)
    date.setDate(date.getDate() + 7)
    return toDateInput(date)
  }
  const date = new Date(`${dateValue}T12:00:00`)
  date.setMonth(date.getMonth() + (schedule.frequency === 'quarterly' ? 3 : 1))
  date.setDate(Math.min(28, Math.max(1, Number(schedule.dayOfMonth) || 1)))
  return toDateInput(date)
}

export function createInvoiceFromRecurring(recurring, invoices, issueDate = toDateInput()) {
  const template = recurring.invoice
  const originalIssue = new Date(`${template.issueDate}T12:00:00`)
  const originalDue = new Date(`${template.dueDate}T12:00:00`)
  const dueOffset = Number.isFinite(originalIssue.getTime()) && Number.isFinite(originalDue.getTime())
    ? Math.max(1, Math.ceil((originalDue - originalIssue) / 86400000))
    : 14
  const dueDate = new Date(`${issueDate}T12:00:00`)
  dueDate.setDate(dueDate.getDate() + dueOffset)
  return {
    ...template,
    id: `recurring-${recurring.id}-${issueDate}`,
    number: nextInvoiceNumber(invoices),
    recurringInvoiceId: recurring.id,
    recurringIssueDate: issueDate,
    issueDate,
    dueDate: toDateInput(dueDate),
    status: 'draft',
    paidAt: '',
    items: (template.items || []).map((item) => ({ ...item })),
  }
}

export function processDueRecurringInvoices(state, today = toDateInput()) {
  const recurringInvoices = state.recurringInvoices || []
  let invoices = state.invoices || []
  let changed = false
  const updatedRecurring = recurringInvoices.map((recurring) => {
    if (recurring.status !== 'active') return recurring
    let nextIssueDate = recurring.nextIssueDate
    let issuedCount = 0
    while (nextIssueDate && nextIssueDate <= today && (!recurring.endDate || nextIssueDate <= recurring.endDate) && issuedCount < 36) {
      invoices = [createInvoiceFromRecurring(recurring, invoices, nextIssueDate), ...invoices]
      nextIssueDate = advanceRecurringDate(nextIssueDate, recurring)
      issuedCount += 1
    }
    const completed = Boolean(recurring.endDate && nextIssueDate > recurring.endDate)
    if (!issuedCount && !completed) return recurring
    changed = true
    return { ...recurring, nextIssueDate, status: completed ? 'completed' : 'active' }
  })

  return changed
    ? { ...state, invoices, recurringInvoices: updatedRecurring }
    : state
}
