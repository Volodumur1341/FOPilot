import { CalendarClock, CirclePause, CirclePlay, FilePlus2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useCurrency } from '../context/CurrencyContext'
import { Badge, EmptyState, useToast } from './UI'
import { formatDate } from '../lib/format'
import { invoiceTotal } from '../lib/invoices'

const frequencyNames = { weekly: 'Щотижня', monthly: 'Щомісяця', quarterly: 'Щокварталу' }
const weekdays = ['неділю', 'понеділок', 'вівторок', 'середу', 'четвер', 'п’ятницю', 'суботу']

function scheduleDescription(recurring) {
  if (recurring.frequency === 'weekly') return `Щотижня · ${weekdays[Number(recurring.dayOfWeek) || 0]}`
  return `${frequencyNames[recurring.frequency]} · ${recurring.dayOfMonth}-го числа`
}

export default function RecurringInvoices() {
  const app = useApp()
  const navigate = useNavigate()
  const notify = useToast()
  const { formatDisplayMoney } = useCurrency()
  const recurringInvoices = app.recurringInvoices || []

  const toggleStatus = (recurring) => {
    try {
      app.setRecurringInvoiceStatus(recurring.id, recurring.status === 'active' ? 'paused' : 'active')
      notify(recurring.status === 'active' ? 'Регулярний інвойс призупинено' : 'Регулярний інвойс відновлено')
    } catch (error) {
      notify(error.message, 'error')
    }
  }
  const issueNow = (recurring) => {
    try {
      const invoice = app.issueRecurringInvoiceNow(recurring.id)
      notify(recurring.autoSendEmail
        ? `Інвойс ${invoice.number} створено як чернетку. У демо автоматичне надсилання недоступне.`
        : `Інвойс ${invoice.number} створено як чернетку`)
      navigate(`/app/invoices/${invoice.id}`)
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  return <section className="recurring-invoice-list">
    {recurringInvoices.length
      ? recurringInvoices.map((recurring) => {
        const client = app.clients.find((item) => item.id === recurring.invoice.clientId)
        const status = recurring.status === 'active' ? 'Активний' : recurring.status === 'paused' ? 'На паузі' : 'Завершено'
        const total = invoiceTotal(recurring.invoice)
        return <article className="panel recurring-invoice-card" key={recurring.id}>
          <div className="recurring-invoice-main">
            <span className="recurring-invoice-icon"><CalendarClock size={17} /></span>
            <div><h3>{client?.name || 'Клієнта не знайдено'}</h3><p>{recurring.invoice.items?.map((item) => item.desc).filter(Boolean).join(', ') || 'Регулярний інвойс'}</p><small>{scheduleDescription(recurring)}{recurring.endDate ? ` · до ${formatDate(recurring.endDate, { short: true })}` : ' · безстроково'}</small></div>
          </div>
          <div className="recurring-invoice-price"><span>Сума інвойсу</span><strong className="tabular-nums">{formatDisplayMoney(total, recurring.invoice.currency)}</strong></div>
          <div className="recurring-invoice-next"><span>Наступне виставлення</span><b>{recurring.status === 'completed' ? '—' : formatDate(recurring.nextIssueDate, { short: true })}</b></div>
          <Badge tone={recurring.status === 'active' ? 'green' : recurring.status === 'paused' ? 'amber' : 'neutral'}>{status}</Badge>
          {!app.isAccountantView && <div className="recurring-invoice-actions">
            <button className="button button-secondary button-small" type="button" disabled={recurring.status === 'completed'} onClick={() => toggleStatus(recurring)}>
              {recurring.status === 'active' ? <><CirclePause size={14} /> Пауза</> : <><CirclePlay size={14} /> Відновити</>}
            </button>
            <button className="button button-primary button-small" type="button" disabled={recurring.status === 'completed'} onClick={() => issueNow(recurring)}><FilePlus2 size={14} /> Виставити зараз</button>
          </div>}
        </article>
      })
      : <EmptyState title="Регулярних інвойсів ще немає" description="У формі нового інвойсу увімкніть «Зробити регулярним», щоб налаштувати розклад." />}
    <p className="recurring-demo-note">Розклад зберігається локально. У демо належні інвойси створюються як чернетки; автоматичне надсилання email потребує серверної інтеграції.</p>
  </section>
}
