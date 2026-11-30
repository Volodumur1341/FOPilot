import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Archive, BriefcaseBusiness, FileText, Mail, Pencil, Plus, Search, RotateCcw } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { Badge, EmptyState, Modal, useToast } from '../components/UI'
import { formatCurrencyTotals, formatDate, formatMoney } from '../lib/format'
import { invoiceStatus, invoiceTotal } from '../lib/invoices'

const blank = { name: '', country: '', currency: 'USD', contract: '', email: '', rate: 50 }
const pageSize = 6
const statusNames = { draft: 'Чернетка', sent: 'Надіслано', overdue: 'Прострочено', paid: 'Оплачено' }
const statusTones = { draft: 'neutral', sent: 'amber', overdue: 'coral', paid: 'green' }

export default function Clients() {
  const { clients, addClient, updateClient, invoices, timeEntries } = useApp()
  const location = useLocation()
  const [dialog, setDialog] = useState(false)
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('active')
  const [country, setCountry] = useState('all')
  const [currency, setCurrency] = useState('all')
  const [sort, setSort] = useState('name')
  const [page, setPage] = useState(1)
  const [historyClientId, setHistoryClientId] = useState(new URLSearchParams(location.search).get('clientId') || '')
  const notify = useToast()
  const countries = [...new Set(clients.map((client) => client.country).filter(Boolean))].sort()
  const visible = useMemo(() => clients.filter((client) => {
    const debt = invoices.some((invoice) => invoice.clientId === client.id && invoiceStatus(invoice) === 'overdue')
    return (filter === 'all' || (filter === 'debt' ? debt : client.status === filter))
      && (country === 'all' || client.country === country)
      && (currency === 'all' || client.currency === currency)
      && `${client.name} ${client.country} ${client.contract} ${client.email}`.toLowerCase().includes(query.toLowerCase())
  }).sort((a, b) => sort === 'rate' ? Number(b.rate) - Number(a.rate) : sort === 'country' ? a.country.localeCompare(b.country) : a.name.localeCompare(b.name)), [clients, invoices, filter, country, currency, query, sort])
  const totalPages = Math.ceil(visible.length / pageSize)
  const pageItems = visible.slice((page - 1) * pageSize, page * pageSize)
  const historyClient = clients.find((client) => client.id === historyClientId)
  const historyInvoices = historyClient ? invoices.filter((invoice) => invoice.clientId === historyClient.id).sort((a, b) => b.issueDate.localeCompare(a.issueDate)) : []

  const save = (event) => {
    event.preventDefault()
    const client = { ...form, rate: Number(form.rate) }
    if (editing) {
      updateClient(editing.id, client)
      notify('Дані клієнта оновлено')
    } else {
      addClient(client)
      notify('Клієнта додано')
    }
    setDialog(false)
    setEditing(null)
    setForm(blank)
    setPage(1)
  }
  const edit = (client) => {
    setEditing(client)
    setForm({ ...blank, ...client })
    setDialog(true)
  }
  const remind = (client) => {
    if (!client.email) return notify('Додайте email клієнта перед надсиланням нагадування', 'error')
    const overdue = invoices.filter((invoice) => invoice.clientId === client.id && invoiceStatus(invoice) === 'overdue')
    const body = encodeURIComponent(`Вітаю! Нагадую про оплату інвойсу${overdue.length === 1 ? '' : 'ів'}: ${overdue.map((invoice) => invoice.number).join(', ') || 'за надані послуги'}.`)
    window.location.href = `mailto:${client.email}?subject=${encodeURIComponent('Нагадування про оплату')}&body=${body}`
    notify('Відкриваю поштовий клієнт')
  }
  const clientInvoices = (client) => invoices.filter((invoice) => invoice.clientId === client.id)
  const totals = (items, currencyCode = 'UAH') => items.length ? formatCurrencyTotals(items, invoiceTotal) : formatMoney(0, currencyCode)
  const amountFor = (items) => items.map((invoice) => ({ ...invoice, currency: invoice.currency || 'UAH' }))
  const toggleArchive = (client) => {
    const status = client.status === 'active' ? 'archived' : 'active'
    updateClient(client.id, { status })
    setPage(1)
    notify(status === 'active' ? 'Клієнта відновлено' : 'Клієнта переміщено в архів')
  }

  return <section className="panel table-panel clients-panel">
    <div className="list-toolbar">
      <div className="filter-tabs">{[['all', 'Всі'], ['active', 'Активні'], ['archived', 'Архів'], ['debt', 'З заборгованістю']].map(([key, label]) => <button key={key} className={filter === key ? 'selected' : ''} onClick={() => { setFilter(key); setPage(1) }}>{label}<span>{clients.filter((client) => key === 'all' || (key === 'debt' ? invoices.some((invoice) => invoice.clientId === client.id && invoiceStatus(invoice) === 'overdue') : client.status === key)).length}</span></button>)}</div>
      <div className="toolbar-right client-toolbar"><label className="search-field"><Search size={14} /><input aria-label="Пошук клієнта" placeholder="Пошук клієнта" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} /></label><select aria-label="Фільтр за країною" value={country} onChange={(event) => { setCountry(event.target.value); setPage(1) }}><option value="all">Усі країни</option>{countries.map((item) => <option key={item}>{item}</option>)}</select><select aria-label="Фільтр за валютою" value={currency} onChange={(event) => { setCurrency(event.target.value); setPage(1) }}><option value="all">Усі валюти</option>{['USD', 'EUR', 'GBP', 'UAH'].map((item) => <option key={item}>{item}</option>)}</select><select aria-label="Сортування клієнтів" value={sort} onChange={(event) => setSort(event.target.value)}><option value="name">За назвою</option><option value="country">За країною</option><option value="rate">За ставкою</option></select><button className="button button-primary" onClick={() => { setEditing(null); setForm(blank); setDialog(true) }}><Plus size={16} /> Додати клієнта</button></div>
    </div>
    {historyClient && <section className="client-history"><div><h3>Історія інвойсів · {historyClient.name}</h3><button className="button button-quiet button-small" onClick={() => setHistoryClientId('')}>Закрити</button></div>{historyInvoices.length ? historyInvoices.map((invoice) => <Link key={invoice.id} to={`/app/invoices/${invoice.id}`}><span>{invoice.number} · {formatDate(invoice.issueDate, { short: true })}</span><b>{formatMoney(invoiceTotal(invoice), invoice.currency)}</b><Badge tone={statusTones[invoiceStatus(invoice)]}>{statusNames[invoiceStatus(invoice)]}</Badge></Link>) : <p className="empty-inline">У клієнта ще немає інвойсів.</p>}</section>}
    {pageItems.length ? <div className="table-scroll"><table className="client-table"><thead><tr><th>Клієнт</th><th>Країна / валюта</th><th>Ставка</th><th>Виставлено</th><th>Оплачено</th><th>Очікує</th><th>Середній термін</th><th></th></tr></thead><tbody>{pageItems.map((client) => {
      const related = clientInvoices(client)
      const paid = related.filter((invoice) => invoice.status === 'paid')
      const outstanding = related.filter((invoice) => ['sent', 'overdue'].includes(invoiceStatus(invoice)))
      const late = related.filter((invoice) => invoiceStatus(invoice) === 'overdue')
      const averageDays = paid.filter((invoice) => invoice.paidAt).length
        ? paid.filter((invoice) => invoice.paidAt).reduce((sum, invoice) => sum + Math.max(0, (new Date(`${invoice.paidAt}T12:00:00`) - new Date(`${invoice.issueDate}T12:00:00`)) / 86400000), 0) / paid.filter((invoice) => invoice.paidAt).length
        : null
      const overdueDays = late.length ? Math.max(...late.map((invoice) => Math.max(0, Math.floor((Date.now() - new Date(`${invoice.dueDate}T12:00:00`).getTime()) / 86400000)))) : 0
      return <tr key={client.id}>
        <td><div className="client-name"><span className="client-avatar">{client.name[0]}</span><div><b>{client.name}</b><small>{client.contract || client.email || 'Без номера контракту'}</small></div></div>{late.length > 0 && <small className="client-overdue">{late.length} прострочено · до {overdueDays} дн.</small>}</td>
        <td>{client.country || '—'}<small className="client-subline">{client.currency}</small></td>
        <td>{formatMoney(client.rate, client.currency)} / год</td>
        <td>{totals(amountFor(related), client.currency)}</td>
        <td>{totals(amountFor(paid), client.currency)}</td>
        <td>{totals(amountFor(outstanding), client.currency)}</td>
        <td>{averageDays === null ? '—' : `${averageDays.toFixed(0)} дн.`}</td>
        <td><div className="client-actions"><button className="icon-btn" title="Редагувати" aria-label={`Редагувати ${client.name}`} onClick={() => edit(client)}><Pencil size={14} /></button><button className="icon-btn" title={client.status === 'active' ? 'В архів' : 'Відновити'} aria-label={client.status === 'active' ? 'Архівувати клієнта' : 'Відновити клієнта'} onClick={() => toggleArchive(client)}>{client.status === 'active' ? <Archive size={14} /> : <RotateCcw size={14} />}</button><Link className="icon-btn" title="Створити інвойс" aria-label="Створити інвойс" to={`/app/invoices/new?clientId=${encodeURIComponent(client.id)}`}><Plus size={14} /></Link><button className="icon-btn" title="Історія" aria-label="Історія інвойсів" onClick={() => setHistoryClientId(client.id)}><FileText size={14} /></button><button className="icon-btn" title="Нагадати" aria-label="Нагадати про оплату" onClick={() => remind(client)}><Mail size={14} /></button></div></td>
      </tr>
    })}</tbody></table>
      <div className="client-cards">{pageItems.map((client) => {
        const related = clientInvoices(client)
        const paid = related.filter((invoice) => invoice.status === 'paid')
        const unpaid = related.filter((invoice) => ['sent', 'overdue'].includes(invoiceStatus(invoice)))
        const late = related.filter((invoice) => invoiceStatus(invoice) === 'overdue')
        const paidWithDate = paid.filter((invoice) => invoice.paidAt)
        const averageDays = paidWithDate.length
          ? paidWithDate.reduce((sum, invoice) => sum + Math.max(0, (new Date(`${invoice.paidAt}T12:00:00`) - new Date(`${invoice.issueDate}T12:00:00`)) / 86400000), 0) / paidWithDate.length
          : null
        const overdueDays = late.length ? Math.max(...late.map((invoice) => Math.max(0, Math.floor((Date.now() - new Date(`${invoice.dueDate}T12:00:00`).getTime()) / 86400000)))) : 0
        return <article className="client-card" key={client.id}><div className="client-card-head"><span className="client-avatar">{client.name[0]}</span><div><b>{client.name}</b><small>{client.country} · {client.currency} · {formatMoney(client.rate, client.currency)}/год</small><small>{client.contract || client.email || 'Без номера контракту'}</small></div><Badge tone={client.status === 'active' ? 'green' : 'neutral'}>{client.status === 'active' ? 'Активний' : 'Архів'}</Badge></div><div className="client-card-summary"><span>Виставлено <b>{totals(amountFor(related), client.currency)}</b></span><span>Оплачено <b>{totals(amountFor(paid), client.currency)}</b></span><span>Очікує <b>{totals(amountFor(unpaid), client.currency)}</b></span></div><div className="client-card-extra"><span>Середній термін оплати <b>{averageDays === null ? '—' : `${averageDays.toFixed(0)} дн.`}</b></span>{late.length > 0 && <span className="client-overdue">{late.length} прострочено · до {overdueDays} дн.</span>}</div><div className="client-actions"><button className="icon-btn" aria-label={`Редагувати ${client.name}`} onClick={() => edit(client)}><Pencil size={14} /></button><Link className="icon-btn" aria-label="Створити інвойс" to={`/app/invoices/new?clientId=${encodeURIComponent(client.id)}`}><Plus size={14} /></Link><button className="icon-btn" aria-label="Історія інвойсів" onClick={() => setHistoryClientId(client.id)}><FileText size={14} /></button><button className="icon-btn" aria-label="Нагадати про оплату" onClick={() => remind(client)}><Mail size={14} /></button><button className="icon-btn" aria-label={client.status === 'active' ? 'Архівувати клієнта' : 'Відновити клієнта'} onClick={() => toggleArchive(client)}>{client.status === 'active' ? <Archive size={14} /> : <RotateCcw size={14} />}</button></div></article>
      })}</div>
      {totalPages > 1 && <div className="pagination"><span>Показано {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, visible.length)} з {visible.length}</span><div><button className="button button-secondary button-small" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>Назад</button><span>Сторінка {page} / {totalPages}</span><button className="button button-secondary button-small" disabled={page === totalPages} onClick={() => setPage((value) => value + 1)}>Далі</button></div></div>}
    </div> : <EmptyState title="Клієнтів не знайдено" description="Змініть фільтри або додайте нового клієнта." action={<button className="button button-primary" onClick={() => { setEditing(null); setForm(blank); setDialog(true) }}><Plus size={16} /> Додати клієнта</button>} />}
    {dialog && <Modal title={editing ? 'Редагувати клієнта' : 'Новий клієнт'} onClose={() => setDialog(false)}><form className="modal-form" onSubmit={save}><label>Назва компанії<input autoFocus required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Назва клієнта" /></label><div className="form-grid"><label>Країна<input required value={form.country} onChange={(event) => setForm({ ...form, country: event.target.value })} placeholder="Україна" /></label><label>Валюта<select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>{['USD', 'EUR', 'GBP', 'UAH'].map((item) => <option key={item}>{item}</option>)}</select></label></div><label>Email для рахунків<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="finance@example.com" /></label><label>Номер контракту<input value={form.contract} onChange={(event) => setForm({ ...form, contract: event.target.value })} /></label><label>Погодинна ставка<input required type="number" min="0" step="0.01" value={form.rate} onChange={(event) => setForm({ ...form, rate: event.target.value })} /></label><button className="button button-primary full-width"><BriefcaseBusiness size={16} /> Зберегти клієнта</button></form></Modal>}
  </section>
}
