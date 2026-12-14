import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Download, Mail, Plus, Search, Check, Pencil } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useCurrency } from '../context/CurrencyContext'
import { Badge, EmptyState, useToast } from '../components/UI'
import RecurringInvoices from '../components/RecurringInvoices'
import { formatDate, formatMoney, toDateInput } from '../lib/format'
import { invoiceStatus, invoiceTotal } from '../lib/invoices'
import { getRateWithStatus } from '../lib/nbu'
import { getTaxConfigForGroup } from '../lib/taxes'
import { recommendReserveForIncome } from '../lib/finance'

const labels = { draft: 'Чернетка', sent: 'Надіслано', overdue: 'Прострочено', paid: 'Оплачено' }
const tones = { draft: 'neutral', sent: 'amber', overdue: 'coral', paid: 'green' }
export default function InvoiceList() {
  const app = useApp()
  const { formatDisplayMoney } = useCurrency()
  const navigate = useNavigate()
  const notify = useToast()
  const [filter, setFilter] = useState('all')
  const [clientFilter, setClientFilter] = useState('all')
  const [period, setPeriod] = useState('all')
  const [query, setQuery] = useState('')
  const [activeTab, setActiveTab] = useState('invoices')
  const today = toDateInput()
  const visible = useMemo(() => [...app.invoices]
    .filter((invoice) => filter === 'all' || invoiceStatus(invoice) === filter)
    .filter((invoice) => clientFilter === 'all' || invoice.clientId === clientFilter)
    .filter((invoice) => period === 'all' || invoice.issueDate?.slice(0, 7) === period)
    .filter((invoice) => `${invoice.number} ${app.clients.find((client) => client.id === invoice.clientId)?.name || ''}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate)), [app.invoices, app.clients, filter, clientFilter, period, query])
  const updateFilter = (setter, value) => setter(value)
  const remind = (invoice) => {
    const client = app.clients.find((item) => item.id === invoice.clientId)
    if (!client?.email) return notify('Додайте email клієнта в розділі «Клієнти»', 'error')
    const subject = encodeURIComponent(`Нагадування про оплату ${invoice.number}`)
    const body = encodeURIComponent(`Нагадую про оплату інвойсу ${invoice.number} на суму ${formatMoney(invoiceTotal(invoice), invoice.currency)} до ${invoice.dueDate}.`)
    window.location.href = `mailto:${client?.email || ''}?subject=${subject}&body=${body}`
  }
  const markPaid = async (invoice) => {
    let nbuRate = 1
    if (invoice.currency !== 'UAH') {
      try {
        const result = await getRateWithStatus(invoice.currency, new Date(`${today}T12:00:00`))
        nbuRate = result.rate
        if (result.stale) notify(`НБУ недоступний. Використано збережений курс від ${result.actualDate}.`, 'error')
      } catch (error) {
        return notify(`Не вдалося отримати курс НБУ: ${error.message}`, 'error')
      }
    }
    const income = {
      date: today,
      amount: invoiceTotal(invoice),
      amountUAH: Math.round(invoiceTotal(invoice) * nbuRate),
      currency: invoice.currency,
    }
    const recommended = recommendReserveForIncome(income, [income, ...app.incomes], getTaxConfigForGroup(app.profile.group))
    app.saveInvoice({ ...invoice, status: 'paid', paidAt: today }, nbuRate)
    notify(`Дохід зараховано! Рекомендуємо відкласти ${formatMoney(recommended)} у Скарбничку на податки`)
  }
  const periods = [...new Set(app.invoices.map((invoice) => invoice.issueDate?.slice(0, 7)).filter(Boolean))].sort().reverse()
  return <div className="invoice-list-page">
    <div className="invoice-list-tabs" role="tablist" aria-label="Види інвойсів">
      <button type="button" role="tab" aria-selected={activeTab === 'invoices'} className={activeTab === 'invoices' ? 'active' : ''} onClick={() => setActiveTab('invoices')}>Усі інвойси</button>
      {!app.isAccountantView && <button type="button" role="tab" aria-selected={activeTab === 'recurring'} className={activeTab === 'recurring' ? 'active' : ''} onClick={() => setActiveTab('recurring')}>Регулярні</button>}
    </div>
    {activeTab === 'recurring' ? <RecurringInvoices /> : <section className="panel table-panel">
    <div className="invoice-list-toolbar">
      <div className="invoice-filter-row">
        <select aria-label="Статус" value={filter} onChange={(e) => updateFilter(setFilter, e.target.value)}><option value="all">Усі статуси</option>{Object.entries(labels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>
        <select aria-label="Клієнт" value={clientFilter} onChange={(e) => updateFilter(setClientFilter, e.target.value)}><option value="all">Усі клієнти</option>{app.clients.map((client) => <option value={client.id} key={client.id}>{client.name}</option>)}</select>
        <select aria-label="Період" value={period} onChange={(e) => updateFilter(setPeriod, e.target.value)}><option value="all">Усі періоди</option>{periods.map((month) => <option value={month} key={month}>{new Intl.DateTimeFormat('uk-UA', { month: 'long', year: 'numeric' }).format(new Date(`${month}-01T12:00:00`))}</option>)}</select>
      </div>
      <div className="toolbar-right"><label className="search-field"><Search size={16} /><input placeholder="Пошук інвойсів" value={query} onChange={(e) => setQuery(e.target.value)} /></label>{!app.isAccountantView && <Link className="button button-primary" to="/app/invoices/new"><Plus size={16} /> Новий інвойс</Link>}</div>
    </div>
    {visible.length ? <div className="table-scroll"><table><thead><tr><th>Номер</th><th>Клієнт</th><th>Виставлено</th><th>Термін оплати</th><th>Сума</th><th>Статус</th><th>Дії</th></tr></thead><tbody>{visible.map((invoice) => {
      const status = invoiceStatus(invoice)
      const client = app.clients.find((item) => item.id === invoice.clientId)
      return <tr key={invoice.id}><td data-label="Номер"><Link className="table-link" to={`/app/invoices/${invoice.id}`}>{invoice.number}</Link></td><td data-label="Клієнт">{client?.name || '—'}</td><td data-label="Виставлено">{formatDate(invoice.issueDate, { short: true })}</td><td data-label="Термін оплати">{formatDate(invoice.dueDate, { short: true })}</td><td data-label="Сума" className="table-amount">{formatDisplayMoney(invoiceTotal(invoice), invoice.currency)}</td><td data-label="Статус"><Badge tone={tones[status]}>{labels[status]}</Badge></td><td data-label="Дії"><div className="row-actions">{!app.isAccountantView && status === 'draft' && <Link className="icon-btn" title="Редагувати" aria-label="Редагувати інвойс" to={`/app/invoices/${invoice.id}`}><Pencil size={15} /></Link>}{status === 'paid' && <button className="icon-btn" title="Завантажити PDF" aria-label="Завантажити PDF" onClick={() => navigate(`/app/invoices/${invoice.id}?print=1`)}><Download size={15} /></button>}{!app.isAccountantView && (status === 'sent' || status === 'overdue') && <><button className="icon-btn" title="Нагадати" aria-label="Нагадати клієнту" onClick={() => remind(invoice)}><Mail size={15} /></button><button className="button button-secondary button-small" onClick={() => markPaid(invoice)}><Check size={14} /> Позначити оплаченим</button></>}</div></td></tr>
    })}</tbody></table></div> : <EmptyState title={app.invoices.length ? 'Нічого не знайдено' : 'Інвойсів ще немає'} description={app.invoices.length ? 'Змініть фільтри або пошуковий запит.' : 'Створіть перший інвойс, щоб виставити рахунок клієнту.'} action={!app.invoices.length && <Link className="button button-primary" to="/app/invoices/new"><Plus size={16} /> Створити перший інвойс</Link>} />}
    </section>}
  </div>
}
