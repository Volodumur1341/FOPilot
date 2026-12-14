import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Clock3, Download, Mail, Plus, Trash2 } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useCurrency } from '../context/CurrencyContext'
import { Badge, EmptyState, Modal, useToast } from '../components/UI'
import { formatDate, formatMoney, toDateInput } from '../lib/format'
import { createInvoiceDraft, invoiceSubtotal, invoiceTax, invoiceTotal } from '../lib/invoices'
import { getRateWithStatus } from '../lib/nbu'
import { useNbuRate } from '../hooks/useNbuRate'

const blankItem = () => ({ desc: '', qty: 1, unit: 'год', rate: 0 })
const weekdays = ['Неділя', 'Понеділок', 'Вівторок', 'Середа', 'Четвер', 'П’ятниця', 'Субота']
const recurrenceFrequencies = [
  { value: 'weekly', label: 'Щотижня' },
  { value: 'monthly', label: 'Щомісяця' },
  { value: 'quarterly', label: 'Щокварталу' },
]
const translations = {
  UA: { invoice: 'РАХУНОК-ФАКТУРА', billTo: 'РАХУНОК ДЛЯ', number: 'Номер', issue: 'Дата виставлення', due: 'Сплатити до', description: 'Опис послуги', quantity: 'Кількість', rate: 'Ціна', amount: 'Сума', subtotal: 'Проміжний підсумок', discount: 'Знижка', tax: 'Податок', total: 'До сплати', bank: 'Банківські реквізити', thanks: 'Дякуємо за співпрацю!' },
  EN: { invoice: 'INVOICE', billTo: 'BILL TO', number: 'Invoice number', issue: 'Issue date', due: 'Due date', description: 'Description', quantity: 'Quantity', rate: 'Rate', amount: 'Amount', subtotal: 'Subtotal', discount: 'Discount', tax: 'Tax', total: 'Total due', bank: 'Bank details', thanks: 'Thank you for your business!' },
}

function InvoicePreview({ invoice, profile, client, nbuRate, rateSource = 'НБУ' }) {
  const { displayCurrency, formatDisplayMoney } = useCurrency()
  const text = translations[invoice.lang] || translations.EN
  const invoiceCurrency = invoice.currency || 'UAH'
  const subtotal = invoiceSubtotal(invoice)
  const displayEquivalent = (amount) => displayCurrency !== invoiceCurrency
    ? <small className="display-currency-equivalent">≈ {formatDisplayMoney(amount, invoiceCurrency)}</small>
    : null
  return <article className="invoice-paper print-invoice">
    <header className="paper-header"><div><div className="paper-brand">{profile.fullName || 'ФОП'}</div><p>{profile.address}</p><p>{profile.rnokpp && `РНОКПП ${profile.rnokpp}`}</p></div><h2>{text.invoice}</h2></header>
    <div className="paper-billto"><div><span>{text.billTo}</span><b>{client?.name || '—'}</b><small>{client?.country || ''}{client?.email ? ` · ${client.email}` : ''}</small></div><div className="paper-invoice-meta"><div><span>{text.number}</span><b>{invoice.number}</b></div><div><span>{text.issue}</span><b>{formatDate(invoice.issueDate, { short: true })}</b></div><div><span>{text.due}</span><b>{formatDate(invoice.dueDate, { short: true })}</b></div></div></div>
    <table className="paper-table"><thead><tr><th>{text.description}</th><th>{text.quantity}</th><th>{text.rate}</th><th>{text.amount}</th></tr></thead><tbody>{invoice.items.map((item, index) => {
      const amount = Number(item.qty || 0) * Number(item.rate || 0)
      return <tr key={index}><td>{item.desc || '—'}</td><td>{item.qty} {item.unit}</td><td>{formatMoney(item.rate, invoiceCurrency)}{displayEquivalent(item.rate)}</td><td>{formatMoney(amount, invoiceCurrency)}{displayEquivalent(amount)}</td></tr>
    })}</tbody></table>
    <div className="paper-summary"><div><span>{text.subtotal}</span><b>{formatMoney(subtotal, invoiceCurrency)}{displayEquivalent(subtotal)}</b></div>{Number(invoice.discount) > 0 && <div><span>{text.discount}</span><b>−{formatMoney(invoice.discount, invoiceCurrency)}{displayEquivalent(invoice.discount)}</b></div>}{Number(invoice.taxRate) > 0 && <div><span>{text.tax} ({invoice.taxRate}%)</span><b>{formatMoney(invoiceTax(invoice), invoiceCurrency)}{displayEquivalent(invoiceTax(invoice))}</b></div>}<div className="paper-total"><span>{text.total}</span><b>{formatMoney(invoiceTotal(invoice), invoiceCurrency)}{displayEquivalent(invoiceTotal(invoice))}</b></div>{Number.isFinite(nbuRate) && invoiceCurrency !== 'UAH' && <small>≈ {formatMoney(invoiceTotal(invoice) * nbuRate)} · курс {rateSource} {nbuRate.toFixed(4)} UAH/{invoiceCurrency}</small>}</div>
    <footer className="paper-footer"><span>{text.bank}</span><b>{invoice.bankAccountType}: {invoice.bankAccount || '—'}</b><p>{text.thanks}</p></footer>
  </article>
}

export default function InvoiceEditor() {
  const { id } = useParams()
  const app = useApp()
  const { displayCurrency, formatDisplayMoney } = useCurrency()
  const location = useLocation()
  const navigate = useNavigate()
  const notify = useToast()
  const existing = app.invoices.find((invoice) => invoice.id === id)
  const params = new URLSearchParams(location.search)
  const requestedClientId = params.get('clientId') || ''
  const requestedTeamId = params.get('teamId') || ''
  const periodParam = params.get('period')
  const currentMonth = toDateInput().slice(0, 7)
  const autoNbuRate = app.profile.settings?.autoNbuRate !== false
  const [invoice, setInvoice] = useState(() => {
    if (existing) return { taxRate: 0, bankAccountType: 'IBAN', ...existing, items: existing.items.map((item) => ({ ...item })) }
    const draft = createInvoiceDraft(app.invoices, requestedClientId)
    const client = app.clients.find((item) => item.id === requestedClientId)
    return { taxRate: 0, bankAccountType: 'IBAN', ...draft, currency: client?.currency || draft.currency, bankAccount: app.profile.iban || '' }
  })
  const [timeMonth, setTimeMonth] = useState(periodParam || currentMonth)
  const [overLimitOpen, setOverLimitOpen] = useState(false)
  const [mobilePane, setMobilePane] = useState('edit')
  const [recurringEnabled, setRecurringEnabled] = useState(false)
  const [recurringForm, setRecurringForm] = useState({
    frequency: 'monthly',
    dayOfMonth: '1',
    dayOfWeek: '1',
    endDate: '',
    indefinite: true,
    autoSendEmail: false,
  })
  const draftCountThisMonth = app.invoices.filter((item) => item.issueDate?.slice(0, 7) === currentMonth).length
  const isLimitReached = !id && !['pro', 'business'].includes(app.profile.plan) && draftCountThisMonth >= 3
  useEffect(() => {
    if (existing) setInvoice({ taxRate: 0, bankAccountType: 'IBAN', ...existing, items: existing.items.map((item) => ({ ...item })) })
  }, [id])
  useEffect(() => {
    if (isLimitReached) setOverLimitOpen(true)
  }, [isLimitReached])
  useEffect(() => {
    if (!existing || existing.status !== 'paid' || !paramsPrint(location.search)) return undefined
    const timer = window.setTimeout(() => window.print(), 350)
    return () => window.clearTimeout(timer)
  }, [location.search, existing])
  const set = (key, value) => setInvoice((current) => ({ ...current, [key]: value }))
  const setItem = (index, key, value) => setInvoice((current) => ({
    ...current,
    items: current.items.map((item, i) => i === index ? { ...item, [key]: value } : item),
  }))
  const selectedClient = app.clients.find((client) => client.id === invoice.clientId)
  const rateDate = invoice.status === 'paid' ? (invoice.paidAt || toDateInput()) : invoice.issueDate
  const { rate: fetchedRate } = useNbuRate(invoice.currency, rateDate, notify, autoNbuRate)
  const previewRate = autoNbuRate
    ? fetchedRate
    : invoice.currency === 'UAH' ? 1 : Number(invoice.manualNbuRate) || null
  const monthEntries = useMemo(() => app.timeEntries.filter((entry) => {
    const date = new Date(entry.start)
    const entryMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    return entry.clientId === invoice.clientId && !entry.invoiced && entryMonth === timeMonth
      && (!requestedTeamId || entry.teamId === requestedTeamId)
  }), [app.timeEntries, invoice.clientId, requestedTeamId, timeMonth])
  const addTrackedTime = () => {
    if (!monthEntries.length) return notify('За цей місяць немає неінвойсованих записів для клієнта', 'error')
    const durations = monthEntries.map((entry) => Number.isFinite(Number(entry.durationMs)) && entry.durationMs !== undefined
      ? Number(entry.durationMs)
      : Math.max(0, new Date(entry.end).getTime() - new Date(entry.start).getTime() - (Number(entry.pausedMs) || 0)))
    const totalHours = durations.reduce((sum, duration) => sum + duration / 3600000, 0)
    const amount = monthEntries.reduce((sum, entry, index) => sum + durations[index] / 3600000 * Number(entry.rate || 0), 0)
    const weightedRate = totalHours ? amount / totalHours : 0
    const labels = [...new Set(monthEntries.map((entry) => entry.title).filter(Boolean))]
    setInvoice((current) => ({
      ...current,
      currency: selectedClient?.currency || current.currency,
      items: [...current.items, {
        desc: labels.length ? labels.join(', ') : `Робочі години · ${timeMonth}`,
        qty: Number(totalHours.toFixed(2)),
        unit: 'год',
        rate: Number(weightedRate.toFixed(2)),
      }],
    }))
    setInvoice((current) => ({
      ...current,
      items: current.items.map((item, index) => index === current.items.length - 1
        ? { ...item, timeEntryIds: monthEntries.map((entry) => entry.id) }
        : item),
    }))
    notify(`Додано ${totalHours.toFixed(2)} годин`)
  }
  const save = async (event, status = invoice.status) => {
    event?.preventDefault()
    if (!invoice.clientId) return notify('Спочатку оберіть клієнта', 'error')
    if (status === 'sent' && !selectedClient?.email) return notify('Додайте email клієнта перед надсиланням інвойсу', 'error')
    if (!invoice.items.some((item) => item.desc.trim() && Number(item.rate) > 0)) return notify('Додайте позицію з описом і сумою', 'error')
    if (!invoice.number.trim()) return notify('Вкажіть номер інвойсу', 'error')
    const toSave = { ...invoice, status }
    let nbuRate = 1
    if (status === 'paid' && existing?.status !== 'paid' && toSave.currency !== 'UAH') {
      if (!autoNbuRate) {
        nbuRate = Number(toSave.manualNbuRate)
        if (!Number.isFinite(nbuRate) || nbuRate <= 0) return notify('Вкажіть коректний ручний курс до гривні', 'error')
      } else {
        try {
          const result = await getRateWithStatus(toSave.currency, new Date(`${(toSave.paidAt || toDateInput())}T12:00:00`))
          nbuRate = result.rate
          if (result.stale) notify(`НБУ недоступний. Використано збережений курс від ${result.actualDate}.`, 'error')
        } catch (error) {
          return notify(`Не вдалося отримати курс НБУ: ${error.message}`, 'error')
        }
      }
    }
    if (status === 'paid') toSave.paidAt = toSave.paidAt || toDateInput()
    else toSave.paidAt = ''
    if (!existing && recurringEnabled) {
      try {
        app.createRecurringInvoice({
          invoice: toSave,
          frequency: recurringForm.frequency,
          dayOfMonth: Number(recurringForm.dayOfMonth),
          dayOfWeek: Number(recurringForm.dayOfWeek),
          endDate: recurringForm.indefinite ? '' : recurringForm.endDate,
          autoSendEmail: recurringForm.autoSendEmail,
        })
      } catch (error) {
        return notify(error.message, 'error')
      }
    }
    app.saveInvoice(toSave, nbuRate)
    const timeEntryIds = [...new Set(toSave.items.flatMap((item) => item.timeEntryIds || []))]
    if (timeEntryIds.length) app.markTimeInvoiced(timeEntryIds, toSave.id)
    setInvoice(toSave)
    notify(status === 'paid' ? 'Інвойс оплачено, дохід додано в книгу обліку' : status === 'sent' ? 'Інвойс надіслано' : existing ? 'Чернетку збережено' : 'Інвойс створено')
    if (status !== 'draft') {
      const email = selectedClient?.email || ''
      const subject = encodeURIComponent(`${invoice.lang === 'EN' ? 'Invoice' : 'Рахунок'} ${toSave.number}`)
      const body = encodeURIComponent(`${invoice.lang === 'EN' ? 'Please find the invoice details below:' : 'Надсилаю рахунок'}\n${toSave.number}\n${formatMoney(invoiceTotal(toSave), toSave.currency)}\n${invoice.lang === 'EN' ? 'Due date' : 'Сплатити до'}: ${toSave.dueDate}`)
      window.location.href = `mailto:${email}?subject=${subject}&body=${body}`
    } else navigate('/app/invoices')
  }
  if (id && !existing) return <div className="panel not-found"><h2>Інвойс не знайдено</h2><Link className="text-link" to="/app/invoices">Повернутися до інвойсів</Link></div>
  if (isLimitReached) return <Modal title="Безкоштовний тариф" onClose={() => { setOverLimitOpen(false); navigate('/app/invoices') }}><div className="modal-form"><p>У тарифі Free можна створити не більше 3 інвойсів на місяць. Перейдіть на Pro, щоб працювати без обмежень.</p><div className="onboarding-actions"><button className="button button-secondary" onClick={() => navigate('/app/invoices')}>Повернутися</button><Link className="button button-primary" to="/pricing">Дізнатись про Pro</Link></div></div></Modal>
  if (app.isAccountantView || existing?.status === 'paid') return <div className="invoice-editor-page"><div className="editor-actions"><Link className="button button-quiet" to="/app/invoices"><ArrowLeft size={16} /> До інвойсів</Link><button className="button button-secondary" onClick={() => window.print()}><Download size={15} /> Завантажити PDF</button></div><div className="paid-invoice-view"><InvoicePreview invoice={invoice} profile={app.profile} client={selectedClient} nbuRate={previewRate} rateSource={autoNbuRate ? 'НБУ' : 'вручну'} /></div></div>

  return <div className={`invoice-editor-page mobile-pane-${mobilePane}`}><div className="editor-actions"><Link className="button button-quiet" to="/app/invoices"><ArrowLeft size={16} /> До інвойсів</Link><button className="button button-secondary" type="button" onClick={() => window.print()}><Download size={15} /> Завантажити PDF</button></div><div className="mobile-editor-tabs" role="tablist" aria-label="Режим редактора інвойсу"><button type="button" role="tab" aria-selected={mobilePane === 'edit'} className={mobilePane === 'edit' ? 'active' : ''} onClick={() => setMobilePane('edit')}>Редагування</button><button type="button" role="tab" aria-selected={mobilePane === 'preview'} className={mobilePane === 'preview' ? 'active' : ''} onClick={() => setMobilePane('preview')}>Перегляд PDF</button></div><div className="editor-grid"><form className="panel editor-main" onSubmit={(event) => save(event, existing?.status || 'draft')}><div className="panel-heading"><div><h3>{existing ? 'Редагування інвойсу' : 'Новий інвойс'}</h3><p>Заповніть деталі та перегляньте готовий документ</p></div>{existing && <Badge tone={invoice.status === 'paid' ? 'green' : invoice.status === 'sent' ? 'amber' : 'neutral'}>{({ draft: 'Чернетка', sent: 'Надіслано', paid: 'Оплачено' })[invoice.status]}</Badge>}</div><div className="form-grid"><label>Номер інвойсу<input required value={invoice.number} onChange={(e) => set('number', e.target.value)} /></label><label>Клієнт<select required value={invoice.clientId} onChange={(e) => { const client = app.clients.find((item) => item.id === e.target.value); setInvoice((current) => ({ ...current, clientId: e.target.value, currency: client?.currency || current.currency, items: current.items.map((item) => ({ ...item, rate: client?.rate || item.rate })) })) }}><option value="">Оберіть клієнта</option>{app.clients.filter((client) => client.status === 'active').map((client) => <option value={client.id} key={client.id}>{client.name}</option>)}</select></label><label>Дата виставлення<input type="date" required value={invoice.issueDate} onChange={(e) => set('issueDate', e.target.value)} /></label><label>Сплатити до<input type="date" required value={invoice.dueDate} onChange={(e) => set('dueDate', e.target.value)} /></label><label>Валюта<select value={invoice.currency} onChange={(e) => set('currency', e.target.value)}>{['USD', 'EUR', 'GBP', 'UAH'].map((currency) => <option key={currency}>{currency}</option>)}</select></label><label>Мова інвойсу<select value={invoice.lang} onChange={(e) => set('lang', e.target.value)}><option value="UA">Українська</option><option value="EN">English</option></select></label><label>Податок, %<input type="number" min="0" max="100" step="0.01" value={invoice.taxRate || 0} onChange={(e) => set('taxRate', Number(e.target.value))} /></label><label>Знижка<input type="number" min="0" step="0.01" value={invoice.discount || 0} onChange={(e) => set('discount', Number(e.target.value))} /></label></div>
      <div className="line-items-heading"><div><h3>Позиції</h3><p>Послуги та виконані роботи</p></div><button className="button button-secondary button-small" type="button" onClick={() => set('items', [...invoice.items, blankItem()])}><Plus size={15} /> Додати позицію</button></div>
      <div className="line-items">{invoice.items.map((item, index) => <div className="line-item" key={index}><label>Опис<input required value={item.desc} onChange={(e) => setItem(index, 'desc', e.target.value)} placeholder="Опис послуги" /></label><label>К-сть<input type="number" min="0.01" step="0.01" value={item.qty} onChange={(e) => setItem(index, 'qty', Number(e.target.value))} /></label><label>Од.<input value={item.unit} onChange={(e) => setItem(index, 'unit', e.target.value)} /></label><label>Ціна<input type="number" min="0" step="0.01" value={item.rate} onChange={(e) => setItem(index, 'rate', Number(e.target.value))} /></label><button className="icon-btn delete-line" type="button" aria-label="Видалити позицію" disabled={invoice.items.length === 1} onClick={() => set('items', invoice.items.filter((_, i) => i !== index))}><Trash2 size={16} /></button></div>)}</div>
      <div className="tracked-time-tools"><label>Місяць обліку часу<input type="month" value={timeMonth} onChange={(e) => setTimeMonth(e.target.value)} /></label><button type="button" className="button button-secondary" disabled={!invoice.clientId || !monthEntries.length} onClick={addTrackedTime}><Clock3 size={15} /> Підтягнути з обліку часу ({monthEntries.length})</button></div>
      {!existing && <section className="recurring-invoice-form">
        <label className="recurring-toggle"><input type="checkbox" checked={recurringEnabled} onChange={(event) => setRecurringEnabled(event.target.checked)} /><span>Зробити регулярним</span></label>
        {recurringEnabled && <>
          <div className="form-grid">
            <label>Періодичність<select value={recurringForm.frequency} onChange={(event) => setRecurringForm({ ...recurringForm, frequency: event.target.value })}>{recurrenceFrequencies.map((frequency) => <option key={frequency.value} value={frequency.value}>{frequency.label}</option>)}</select></label>
            {recurringForm.frequency === 'weekly'
              ? <label>День виставлення<select value={recurringForm.dayOfWeek} onChange={(event) => setRecurringForm({ ...recurringForm, dayOfWeek: event.target.value })}>{weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>
              : <label>День виставлення<input type="number" min="1" max="28" value={recurringForm.dayOfMonth} onChange={(event) => setRecurringForm({ ...recurringForm, dayOfMonth: event.target.value })} /></label>}
          </div>
          <label className="recurring-toggle"><input type="checkbox" checked={recurringForm.indefinite} onChange={(event) => setRecurringForm({ ...recurringForm, indefinite: event.target.checked })} /><span>Безстроково</span></label>
          {!recurringForm.indefinite && <label>Дата завершення<input required type="date" min={toDateInput()} value={recurringForm.endDate} onChange={(event) => setRecurringForm({ ...recurringForm, endDate: event.target.value })} /></label>}
          <label className="recurring-toggle"><input type="checkbox" checked={recurringForm.autoSendEmail} onChange={(event) => setRecurringForm({ ...recurringForm, autoSendEmail: event.target.checked })} /><span>Автоматично надсилати на email клієнту</span></label>
          {recurringForm.autoSendEmail && <small className="recurring-form-note">У локальному прототипі надсилання email не виконується автоматично — створений інвойс потрібно перевірити й надіслати вручну.</small>}
        </>}
      </section>}
      {!autoNbuRate && invoice.currency !== 'UAH' && <label className="manual-nbu-rate">Ручний курс до гривні<input type="number" min="0.0001" step="0.0001" value={invoice.manualNbuRate || ''} onChange={(event) => set('manualNbuRate', event.target.value)} placeholder="Наприклад, 41.5000" /><small>Курс буде використано для попереднього перегляду та обліку доходу.</small></label>}
      <div className="form-grid bank-fields"><label>Рахунок для оплати<select value={invoice.bankAccountType || 'IBAN'} onChange={(e) => { const type = e.target.value; setInvoice((current) => ({ ...current, bankAccountType: type, bankAccount: type === 'IBAN' ? app.profile.iban || '' : app.profile.swift || '' })) }}><option value="IBAN">IBAN</option><option value="SWIFT">SWIFT</option></select></label><label>{invoice.bankAccountType || 'IBAN'} реквізити<input value={invoice.bankAccount || ''} onChange={(e) => set('bankAccount', e.target.value)} placeholder={invoice.bankAccountType === 'SWIFT' ? 'SWIFT / BIC' : 'UA00 0000 0000 0000 0000 0000 0000'} /></label></div>
      {invoice.status !== 'paid' && <div className="invoice-save-actions"><button type="submit" className="button button-secondary"><Check size={15} />{existing?.status === 'sent' ? 'Зберегти зміни' : 'Зберегти як чернетку'}</button><button type="button" className="button button-primary" onClick={(event) => save(event, 'sent')}><Mail size={15} /> Надіслати клієнту</button></div>}
    </form><div className="invoice-preview-column"><div className="preview-toolbar"><span>Попередній перегляд</span><button className="button button-secondary button-small" onClick={() => window.print()}><Download size={14} /> PDF / Друк</button></div><InvoicePreview invoice={invoice} profile={app.profile} client={selectedClient} nbuRate={previewRate} rateSource={autoNbuRate ? 'НБУ' : 'вручну'} /><div className="preview-total-card"><span>Підсумок · {displayCurrency}</span><b>{formatDisplayMoney(invoiceTotal(invoice), invoice.currency || 'UAH')}</b><small>{formatMoney(invoiceTotal(invoice), invoice.currency)} · валюта інвойсу</small></div></div></div>
  </div>
}

function paramsPrint(search) {
  return new URLSearchParams(search).get('print') === '1'
}
