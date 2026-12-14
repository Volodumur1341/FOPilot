import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDownRight, ArrowRight, Clock3, FileText, Plus, ReceiptText, Search, Wallet } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useApp } from '../context/AppContext'
import { useCurrency } from '../context/CurrencyContext'
import { Badge, EmptyState, useToast } from '../components/UI'
import { formatDate, formatMoney, formatNumber } from '../lib/format'
import { invoiceStatus, invoiceTotal } from '../lib/invoices'
import { calcMonth, calcQuarter, getQuarter, getTaxConfigForGroup, getYearIncome } from '../lib/taxes'
import { getTaxDeadlines } from '../lib/deadlines'
import { taxConfig } from '../config/taxConfig'
import { sumExpensesForPeriod } from '../lib/finance'
import TaxReserveCard from '../components/TaxReserveCard'

const statusNames = { draft: 'Чернетка', sent: 'Надіслано', overdue: 'Прострочено', paid: 'Оплачено' }
const statusTones = { draft: 'neutral', sent: 'amber', overdue: 'coral', paid: 'green' }
const periodNames = { month: 'Місяць', quarter: 'Квартал', year: 'Рік' }

function sumIncome(incomes, year, month) {
  return incomes.filter((income) => {
    const date = new Date(`${income.date}T12:00:00`)
    return date.getFullYear() === year && date.getMonth() === month
  }).reduce((sum, income) => sum + Number(income.amountUAH || 0), 0)
}

function DashboardChart({ incomes, period, group }) {
  const { convertCurrency, displayCurrency, formatDisplayMoney } = useCurrency()
  const rawData = useMemo(() => {
    const now = new Date()
    const taxSettings = getTaxConfigForGroup(group)
    if (period === 'month') {
      const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
      const fixedMonthly = calcMonth(0, taxSettings)
      return Array.from({ length: days }, (_, index) => {
        const day = index + 1
        const income = incomes.filter((item) => {
          const date = new Date(`${item.date}T12:00:00`)
          return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === day
        }).reduce((sum, item) => sum + Number(item.amountUAH || 0), 0)
        const single = taxSettings.singleTax.mode === 'fixed' ? fixedMonthly.single / days : income * taxSettings.singleTax.rate
        const war = taxSettings.warTax.mode === 'fixed' ? fixedMonthly.war / days : income * taxSettings.warTax.rate
        return { label: String(day), income, taxes: single + war + fixedMonthly.esv / days }
      })
    }
    const firstMonth = period === 'quarter' ? (getQuarter(now) - 1) * 3 : 0
    const monthCount = period === 'quarter' ? 3 : 12
    return Array.from({ length: monthCount }, (_, index) => {
      const month = firstMonth + index
      const date = new Date(taxConfig.year, month, 1)
      const income = sumIncome(incomes, date.getFullYear(), month)
      return {
        label: new Intl.DateTimeFormat('uk-UA', { month: 'short' }).format(date),
        income,
        taxes: calcMonth(income, taxSettings).total,
      }
    })
  }, [incomes, period, group])
  const data = useMemo(() => rawData.map((item) => ({
    ...item,
    income: convertCurrency(item.income, 'UAH'),
    taxes: convertCurrency(item.taxes, 'UAH'),
  })), [rawData, convertCurrency])
  return <div className="dashboard-chart-scroll"><ResponsiveContainer width="100%" height={235}><BarChart data={data} margin={{ left: 3, right: 12, top: 10, bottom: 4 }}><CartesianGrid stroke="#243044" vertical={false} /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#8290a6', fontSize: 10 }} /><YAxis axisLine={false} tickLine={false} tickFormatter={(value) => `${Math.round(value / 1000)}k`} width={35} /><Tooltip formatter={(value) => formatDisplayMoney(value, displayCurrency)} contentStyle={{ background: '#172236', border: '1px solid #29374d', borderRadius: 10 }} /><Bar dataKey="income" name="Дохід" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={24} /><Bar dataKey="taxes" name="Податки" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={24} /></BarChart></ResponsiveContainer></div>
}

export default function Dashboard() {
  const app = useApp()
  const navigate = useNavigate()
  const notify = useToast()
  const { displayCurrency, formatDisplayMoney, formatDisplayTotals, convertCurrency } = useCurrency()
  const [period, setPeriod] = useState('year')
  const [query, setQuery] = useState('')
  const taxSettings = getTaxConfigForGroup(app.profile.group)
  const now = new Date()
  const currentMonthIncome = sumIncome(app.incomes, now.getFullYear(), now.getMonth())
  const previousDate = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const previousMonthIncome = sumIncome(app.incomes, previousDate.getFullYear(), previousDate.getMonth())
  const monthChange = previousMonthIncome ? (currentMonthIncome - previousMonthIncome) / previousMonthIncome * 100 : null
  const yearIncome = getYearIncome(app.incomes, taxConfig.year)
  const annualTaxes = [1, 2, 3, 4].reduce((sum, quarter) => {
    const quarterIncome = app.incomes.filter((income) => {
      const date = new Date(`${income.date}T12:00:00`)
      return date.getFullYear() === taxConfig.year && Math.floor(date.getMonth() / 3) + 1 === quarter
    }).reduce((total, income) => total + Number(income.amountUAH || 0), 0)
    return sum + calcQuarter(quarterIncome, taxSettings).total
  }, 0)
  const annualExpenses = sumExpensesForPeriod(
    app.expenses || [],
    taxConfig.year,
    'year',
    1,
    1,
    (amount, currency) => convertCurrency(amount, currency, 'UAH'),
  )
  const realNetProfit = yearIncome - annualTaxes - annualExpenses
  const currentQuarter = getQuarter(now)
  const quarterPeriod = `${taxConfig.year}-Q${currentQuarter}`
  const quarterIncomes = app.incomes.filter((income) => {
    const date = new Date(`${income.date}T12:00:00`)
    return date.getFullYear() === taxConfig.year && Math.floor(date.getMonth() / 3) + 1 === currentQuarter
  })
  const taxEstimate = calcQuarter(quarterIncomes.reduce((sum, income) => sum + Number(income.amountUAH || 0), 0), taxSettings)
  const quarterMonths = [1, 2, 3].map((index) => (currentQuarter - 1) * 3 + index)
  const paidQuarter = app.payments.filter((payment) => payment.period === quarterPeriod || quarterMonths.some((month) => payment.period === `${taxConfig.year}-${String(month).padStart(2, '0')}`))
    .reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
  const taxOwed = Math.max(0, taxEstimate.total - paidQuarter)
  const unpaidInvoices = app.invoices.filter((invoice) => ['sent', 'overdue'].includes(invoiceStatus(invoice)))
  const unpaid = formatDisplayTotals(unpaidInvoices, invoiceTotal)
  const nextInvoiceDue = unpaidInvoices.map((invoice) => invoice.dueDate).filter((date) => date >= now.toISOString().slice(0, 10)).sort()[0]
  const limitPercent = yearIncome / taxSettings.incomeLimit * 100
  const deadlines = useMemo(() => {
    const thisYear = getTaxDeadlines(taxConfig.year, app.incomes, app.payments, new Date(), taxSettings)
    const nextYear = getTaxDeadlines(taxConfig.year + 1, app.incomes, app.payments, new Date(), taxSettings)
    return [...thisYear, ...nextYear].filter((event) => event.type !== 'Декларація' && event.status !== 'paid' && event.daysLeft >= 0).slice(0, 3)
  }, [app.incomes, app.payments, taxSettings.group])
  const recent = [...app.invoices].sort((a, b) => b.issueDate.localeCompare(a.issueDate)).slice(0, 5)
  const matches = query.trim() ? {
    invoices: app.invoices.filter((invoice) => `${invoice.number} ${app.clients.find((client) => client.id === invoice.clientId)?.name || ''}`.toLowerCase().includes(query.toLowerCase())).slice(0, 4),
    clients: app.clients.filter((client) => client.name.toLowerCase().includes(query.toLowerCase())).slice(0, 4),
  } : null
  const clientFor = (id) => app.clients.find((client) => client.id === id)?.name || 'Видалений клієнт'
  const startTimer = () => {
    if (app.runningTimer) return navigate('/app/time')
    const client = app.clients.find((item) => item.status === 'active')
    if (!client) return notify('Спочатку додайте активного клієнта', 'error')
    app.startTimer(client.id, 'Робоча сесія', client.rate)
    notify('Таймер запущено')
    navigate('/app/time')
  }

  return <div className="dashboard-page">
    <div className="welcome-row"><div><h2>Вітаємо{app.profile.fullName ? `, ${app.profile.fullName.split(' ')[0]}` : ''} 👋</h2><p>Ось що відбувається з вашим ФОП сьогодні.</p></div>{!app.isAccountantView && <div className="dashboard-actions"><button className="button button-secondary" onClick={startTimer}><Clock3 size={15} /> {app.runningTimer ? 'Відкрити таймер' : 'Запустити таймер'}</button><Link to="/app/invoices/new" className="button button-primary"><Plus size={16} /> Створити інвойс</Link></div>}</div>
    <div className="dashboard-search"><label className="search-field"><Search size={14} /><input aria-label="Пошук за клієнтом та інвойсом" placeholder="Пошук за клієнтом, інвойсом..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>{matches && <div className="dashboard-search-results">{matches.invoices.map((invoice) => <Link key={invoice.id} to={`/app/invoices/${invoice.id}`}><FileText size={14} />{invoice.number} · {clientFor(invoice.clientId)}</Link>)}{matches.clients.map((client) => <Link key={client.id} to={`/app/clients?clientId=${client.id}`}><Wallet size={14} />{client.name}</Link>)}{!matches.invoices.length && !matches.clients.length && <span>Нічого не знайдено</span>}</div>}</div>
    <section className="stats-grid">
      <article className="stat-card"><div className="stat-top"><span>Дохід за місяць</span><span className="stat-icon green"><Wallet size={18} /></span></div><strong>{formatDisplayMoney(currentMonthIncome, 'UAH')}</strong><small className={monthChange === null ? '' : monthChange >= 0 ? 'metric-up' : 'metric-down'}>{monthChange === null ? 'Немає бази для порівняння' : `${monthChange >= 0 ? '+' : ''}${monthChange.toFixed(1)}% до минулого місяця`}</small></article>
      <article className="stat-card"><div className="stat-top"><span>Очікує оплати</span><span className="stat-icon amber"><ArrowDownRight size={18} /></span></div><strong>{unpaid || formatMoney(0)}</strong><small>{unpaidInvoices.length} інвойсів · дедлайн {nextInvoiceDue ? formatDate(nextInvoiceDue, { short: true }) : 'не задано'}</small></article>
      <article className="stat-card"><div className="stat-top"><span>Ліміт ФОП</span><span className="stat-icon indigo"><ReceiptText size={18} /></span></div><strong>{formatMoney(yearIncome)}</strong><small>{limitPercent.toFixed(1)}% із {formatMoney(taxSettings.incomeLimit)}{displayCurrency !== 'UAH' ? ` · ≈ ${formatDisplayMoney(yearIncome, 'UAH')}` : ''}</small><div className="limit-progress"><i className={limitPercent >= 95 ? 'limit-coral' : limitPercent >= 80 ? 'limit-amber' : 'limit-indigo'} style={{ width: `${Math.min(100, limitPercent)}%` }} /></div></article>
      <article className="stat-card"><div className="stat-top"><span>Податки до сплати</span><span className="stat-icon coral"><ReceiptText size={18} /></span></div><strong>{formatMoney(taxOwed)}</strong><small>{currentQuarter} квартал · з урахуванням сплаченого{displayCurrency !== 'UAH' ? ` · ≈ ${formatDisplayMoney(taxOwed, 'UAH')}` : ''}</small></article>
      <article className="stat-card dashboard-real-profit"><div className="stat-top"><span>Реальний чистий прибуток</span><span className="stat-icon green"><Wallet size={18} /></span></div><strong>{formatDisplayMoney(realNetProfit, 'UAH')}</strong><small>{taxConfig.year} рік · дохід мінус податки та витрати</small></article>
    </section>
    <TaxReserveCard />
    <section className="dashboard-columns"><article className="panel chart-panel"><div className="panel-heading"><div><h3>Дохід і податки</h3><p>Групування: {periodNames[period].toLowerCase()}</p></div><div className="filter-tabs compact-tabs">{Object.entries(periodNames).map(([key, label]) => <button key={key} className={period === key ? 'selected' : ''} onClick={() => setPeriod(key)}>{label}</button>)}</div></div><DashboardChart incomes={app.incomes} period={period} group={app.profile.group} /></article><article className="panel tax-summary"><div className="panel-heading"><div><h3>Найближчі дедлайни</h3><p>Податковий календар</p></div><Link className="text-link" to="/app/taxes">Усі <ArrowRight size={15} /></Link></div>{deadlines.length ? <div className="dashboard-deadlines">{deadlines.map((event) => <div key={event.key}><span className={`deadline-dot status-${event.status}`} /><div><b>{event.label}</b><small>{formatDate(event.date, { short: true })} · {formatMoney(event.amount)}</small></div><Badge tone={event.status === 'soon' ? 'amber' : event.status === 'overdue' ? 'coral' : 'neutral'}>{event.status === 'soon' ? 'Незабаром' : event.status === 'overdue' ? 'Прострочено' : 'Заплановано'}</Badge></div>)}</div> : <div className="empty-inline">Немає найближчих неоплачених податків.</div>}</article></section>
    <section className="panel table-panel"><div className="panel-heading"><div><h3>Останні інвойси</h3><p>Статус ваших рахунків</p></div><Link className="text-link" to="/app/invoices">Усі інвойси <ArrowRight size={15} /></Link></div>{recent.length ? <div className="table-scroll"><table><thead><tr><th>Номер</th><th>Клієнт</th><th>Дата</th><th>Сума</th><th>Статус</th></tr></thead><tbody>{recent.map((invoice) => { const status = invoiceStatus(invoice); return <tr key={invoice.id}><td data-label="Номер"><Link className="table-link" to={`/app/invoices/${invoice.id}`}>{invoice.number}</Link></td><td data-label="Клієнт">{clientFor(invoice.clientId)}</td><td data-label="Дата">{formatDate(invoice.issueDate, { short: true })}</td><td data-label="Сума" className="table-amount">{formatDisplayMoney(invoiceTotal(invoice), invoice.currency)}</td><td data-label="Статус"><Badge tone={statusTones[status]}>{statusNames[status]}</Badge></td></tr> })}</tbody></table></div> : <EmptyState title="Інвойсів ще немає" description="Створіть перший рахунок, щоб почати облік." action={<Link className="button button-primary" to="/app/invoices/new">Створити інвойс</Link>} />}</section>
  </div>
}
