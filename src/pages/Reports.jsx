import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownToLine, ArrowUpRight, CalendarDays, Clock3, FileSpreadsheet, FileText, Mail, Printer, ReceiptText, Wallet } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useCurrency } from '../context/CurrencyContext'
import { useToast } from '../components/UI'
import { formatMoney, formatNumber } from '../lib/format'
import { calcMonth, calcQuarter, getTaxConfigForGroup } from '../lib/taxes'
import { taxConfig } from '../config/taxConfig'
import { reconcileIncome, sumExpensesForPeriod } from '../lib/finance'
import '../reports.css'

const clientColors = ['#6366f1', '#10b981', '#f59e0b', '#38bdf8', '#a78bfa', '#f472b6']
const monthNames = Array.from({ length: 12 }, (_, month) => new Intl.DateTimeFormat('uk-UA', { month: 'long' }).format(new Date(2026, month, 1)))

function dateFor(value) {
  if (!value) return null
  const date = new Date(String(value).length === 10 ? `${value}T12:00:00` : value)
  return Number.isNaN(date.getTime()) ? null : date
}

function matchesPeriod(value, year, period, quarter, month) {
  const date = dateFor(value)
  if (!date || date.getFullYear() !== year) return false
  if (period === 'quarter') return Math.floor(date.getMonth() / 3) + 1 === quarter
  if (period === 'month') return date.getMonth() + 1 === month
  return true
}

function paymentMatchesPeriod(payment, year, period, quarter, month) {
  if (payment.paidAt) return matchesPeriod(payment.paidAt, year, period, quarter, month)
  const value = String(payment.period || '')
  const quarterMatch = value.match(/^(\d{4})-Q([1-4])$/)
  if (quarterMatch) {
    const paymentYear = Number(quarterMatch[1])
    const paymentQuarter = Number(quarterMatch[2])
    if (period === 'quarter') return paymentYear === year && paymentQuarter === quarter
    if (period === 'month') return paymentYear === year && Math.ceil(month / 3) === paymentQuarter && month % 3 === 0
    return paymentYear === year
  }
  return matchesPeriod(`${value}-01`, year, period, quarter, month)
}

function durationHours(entry) {
  const durationMs = Number.isFinite(Number(entry.durationMs)) && entry.durationMs !== undefined
    ? Number(entry.durationMs)
    : Math.max(0, new Date(entry.end).getTime() - new Date(entry.start).getTime() - (Number(entry.pausedMs) || 0))
  return Math.max(0, durationMs / 3600000)
}

function downloadFile(filename, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function ReportTooltip({ active, payload }) {
  const { formatDisplayMoney } = useCurrency()
  if (!active || !payload?.length) return null
  const item = payload[0].payload
  return <div className="reports-chart-tooltip">
    <strong>{item.month}</strong>
    <span><i className="tooltip-indigo" />Дохід <b>{formatDisplayMoney(item.income, 'UAH')}</b></span>
    <span><i className="tooltip-amber" />Податки <b>{formatDisplayMoney(item.taxes, 'UAH')}</b></span>
    <span><i className="tooltip-green" />Реальний прибуток <b>{formatDisplayMoney(item.net, 'UAH')}</b></span>
    <span><i className="tooltip-amber" />Робочі витрати <b>{formatDisplayMoney(item.expenses, 'UAH')}</b></span>
    {item.previous > 0 && <span><i className="legend-slate" />Попередній рік <b>{formatDisplayMoney(item.previous, 'UAH')}</b></span>}
    {item.currencies && <small>{item.currencies}</small>}
  </div>
}

function MetricCard({ icon: Icon, label, value, detail, tone = 'indigo', trend }) {
  return <article className="reports-kpi-card">
    <div className="reports-kpi-top">
      <span>{label}</span>
      <span className={`reports-kpi-icon ${tone}`}><Icon size={17} /></span>
    </div>
    <strong className="reports-kpi-value">{value}</strong>
    <div className="reports-kpi-detail">
      {trend && <span className={`reports-trend ${trend.positive ? 'positive' : 'negative'}`}><ArrowUpRight size={13} />{trend.label}</span>}
      <span>{detail}</span>
    </div>
  </article>
}

export default function Reports() {
  const app = useApp()
  const { displayCurrency, convertCurrency, formatDisplayMoney, formatDisplayTotals } = useCurrency()
  const notify = useToast()
  const taxSettings = useMemo(() => getTaxConfigForGroup(app.profile.group), [app.profile.group])
  const availableYears = useMemo(() => [...new Set([
    taxConfig.year,
    ...app.incomes.map((income) => dateFor(income.date)?.getFullYear()).filter(Boolean),
    ...app.timeEntries.map((entry) => dateFor(entry.start)?.getFullYear()).filter(Boolean),
    ...(app.expenses || []).map((expense) => dateFor(expense.date)?.getFullYear()).filter(Boolean),
  ])].sort((a, b) => b - a), [app.incomes, app.timeEntries, app.expenses])
  const [year, setYear] = useState(taxConfig.year)
  const [period, setPeriod] = useState('year')
  const [quarter, setQuarter] = useState(Math.floor(new Date().getMonth() / 3) + 1)
  const [month, setMonth] = useState(new Date().getMonth() + 1)
  const [chartView, setChartView] = useState('income')

  const incomes = useMemo(() => app.incomes.filter((income) => matchesPeriod(income.date, year, period, quarter, month)), [app.incomes, year, period, quarter, month])
  const incomeUAH = incomes.reduce((sum, income) => sum + (Number(income.amountUAH) || 0), 0)
  const expensesUAH = sumExpensesForPeriod(
    app.expenses || [],
    year,
    period,
    quarter,
    month,
    (amount, currency) => convertCurrency(amount, currency, 'UAH'),
  )
  const comparisonIncomeUAH = app.incomes
    .filter((income) => matchesPeriod(income.date, year - 1, period, quarter, month))
    .reduce((sum, income) => sum + (Number(income.amountUAH) || 0), 0)
  const incomeChange = comparisonIncomeUAH ? ((incomeUAH - comparisonIncomeUAH) / comparisonIncomeUAH) * 100 : null
  const selectedPeriodLabel = period === 'quarter'
    ? `${['I', 'II', 'III', 'IV'][quarter - 1]} квартал ${year}`
    : period === 'month'
      ? `${monthNames[month - 1]} ${year}`
      : `${year} рік (весь рік)`

  const periodIncomeForQuarter = (selectedQuarter) => app.incomes
    .filter((income) => {
      const date = dateFor(income.date)
      return date?.getFullYear() === year && Math.floor(date.getMonth() / 3) + 1 === selectedQuarter
    })
    .reduce((sum, income) => sum + (Number(income.amountUAH) || 0), 0)
  const estimatedTaxes = period === 'quarter'
    ? calcQuarter(incomeUAH, taxSettings).total
    : period === 'month'
      ? calcMonth(incomeUAH, taxSettings).total
      : [1, 2, 3, 4].reduce((sum, item) => sum + calcQuarter(periodIncomeForQuarter(item), taxSettings).total, 0)
  const realNetProfit = incomeUAH - estimatedTaxes - expensesUAH
  const formatUahWithEquivalent = (value) => <>{formatMoney(value, 'UAH')}{displayCurrency !== 'UAH' && <small className="income-fx-equivalent">≈ {formatDisplayMoney(value, 'UAH')}</small>}</>
  const fxLosses = incomes.reduce((totals, income) => {
    const result = reconcileIncome(income)
    totals.commissions += result.commissionUAH
    totals.exchangeDifference += result.exchangeDifferenceUAH
    totals.exchangeLoss += Math.max(0, -result.exchangeDifferenceUAH)
    return totals
  }, { commissions: 0, exchangeDifference: 0, exchangeLoss: 0 })

  const payments = app.payments.filter((payment) => paymentMatchesPeriod(payment, year, period, quarter, month))
  const paidTaxes = payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0)
  const taxPayments = payments.reduce((totals, payment) => {
    const type = payment.type || 'Інше'
    totals[type] = (totals[type] || 0) + (Number(payment.amount) || 0)
    return totals
  }, {})
  const timeEntries = app.timeEntries.filter((entry) => matchesPeriod(entry.start, year, period, quarter, month))
  const totalHours = timeEntries.reduce((sum, entry) => sum + durationHours(entry), 0)
  const billableEntries = timeEntries.filter((entry) => entry.invoiced || entry.invoiceId || app.invoices.some((invoice) => invoice.items?.some((item) => item.timeEntryIds?.includes(entry.id))))
  const billableHours = billableEntries.reduce((sum, entry) => sum + durationHours(entry), 0)
  const unbillableHours = Math.max(0, totalHours - billableHours)
  const billablePercent = totalHours ? (billableHours / totalHours) * 100 : 0
  const unbillablePercent = totalHours ? (unbillableHours / totalHours) * 100 : 0

  const weekdayMetrics = Array.from({ length: 7 }, () => ({ income: 0, hours: 0 }))
  timeEntries.forEach((entry) => {
    const weekday = dateFor(entry.start)?.getDay()
    if (weekday === undefined) return
    const hours = durationHours(entry)
    const currency = app.clients.find((client) => client.id === entry.clientId)?.currency || 'UAH'
    const clientRates = app.incomes.filter((income) => income.currency === currency && Number(income.nbuRate) > 0)
    const exchangeRate = currency === 'UAH'
      ? 1
      : clientRates.length
        ? clientRates.reduce((sum, income) => sum + Number(income.nbuRate), 0) / clientRates.length
        : 0
    weekdayMetrics[weekday].hours += hours
    weekdayMetrics[weekday].income += hours * (Number(entry.rate) || 0) * exchangeRate
  })
  const bestWeekdayIndex = weekdayMetrics.reduce((best, item, index, list) => item.income > list[best].income ? index : best, 0)
  const bestWeekday = weekdayMetrics[bestWeekdayIndex]
  const weekdayDate = new Date(2024, 0, 7 + bestWeekdayIndex)
  const bestDayLabel = bestWeekday.income
    ? new Intl.DateTimeFormat('uk-UA', { weekday: 'long' }).format(weekdayDate)
    : '—'
  const bestDayRate = bestWeekday.hours ? bestWeekday.income / bestWeekday.hours : 0

  const paidInvoices = app.invoices.filter((invoice) => invoice.status === 'paid' && invoice.paidAt && matchesPeriod(invoice.paidAt, year, period, quarter, month))
  const averagePaymentDays = paidInvoices.length
    ? paidInvoices.reduce((sum, invoice) => {
      const paidAt = dateFor(invoice.paidAt)
      const issuedAt = dateFor(invoice.issueDate)
      return sum + (paidAt && issuedAt ? Math.max(0, (paidAt - issuedAt) / 86400000) : 0)
    }, 0) / paidInvoices.length
    : 0

  const clientDistribution = useMemo(() => {
    const totals = new Map()
    incomes.forEach((income) => {
      const client = app.clients.find((item) => item.id === income.clientId)
      const name = client?.name || 'Інші надходження'
      totals.set(name, (totals.get(name) || 0) + (Number(income.amountUAH) || 0))
    })
    const sorted = [...totals.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
    if (sorted.length <= 5) return sorted
    const top = sorted.slice(0, 4)
    const otherValue = sorted.slice(4).reduce((sum, item) => sum + item.value, 0)
    return [...top, { name: 'Інші', value: otherValue }]
  }, [incomes, app.clients])

  const monthData = useMemo(() => {
    const monthIndexes = period === 'quarter'
      ? [0, 1, 2].map((index) => (quarter - 1) * 3 + index)
      : period === 'month'
        ? [month - 1]
        : Array.from({ length: 12 }, (_, index) => index)
    const average = monthIndexes.length ? incomeUAH / monthIndexes.length : 0
    return monthIndexes.map((monthIndex) => {
      const monthIncomes = app.incomes.filter((income) => {
        const date = dateFor(income.date)
        return date?.getFullYear() === year && date.getMonth() === monthIndex
      })
      const previousIncomes = app.incomes.filter((income) => {
        const date = dateFor(income.date)
        return date?.getFullYear() === year - 1 && date.getMonth() === monthIndex
      })
      const income = monthIncomes.reduce((sum, item) => sum + (Number(item.amountUAH) || 0), 0)
      const taxes = calcMonth(income, taxSettings).total
      const monthExpenses = sumExpensesForPeriod(
        app.expenses || [],
        year,
        'month',
        1,
        monthIndex + 1,
        (amount, currency) => convertCurrency(amount, currency, 'UAH'),
      )
      return {
        month: new Intl.DateTimeFormat('uk-UA', { month: 'short' }).format(new Date(year, monthIndex, 1)).replace('.', ''),
        income,
        taxes,
        expenses: monthExpenses,
        net: income - taxes - monthExpenses,
        average,
        previous: previousIncomes.reduce((sum, item) => sum + (Number(item.amountUAH) || 0), 0),
        currencies: monthIncomes.length ? formatDisplayTotals(monthIncomes, (item) => Number(item.amount) || 0) : '',
      }
    })
  }, [app.incomes, app.expenses, year, period, quarter, month, incomeUAH, taxSettings, formatDisplayTotals, convertCurrency])

  const exportIncomeCsv = () => {
    const rows = [['Дата', 'Клієнт', 'Опис', 'Сума', 'Валюта', 'Курс НБУ', 'Сума у гривнях']]
    incomes.forEach((income) => rows.push([
      income.date,
      app.clients.find((client) => client.id === income.clientId)?.name || '',
      income.description || '',
      income.amount,
      income.currency,
      income.nbuRate,
      income.amountUAH,
    ]))
    const csv = `\uFEFF${rows.map((row) => row.map((field) => `"${String(field ?? '').replaceAll('"', '""')}"`).join(';')).join('\n')}`
    downloadFile(`fopilot-income-book-${year}.csv`, csv, 'text/csv;charset=utf-8')
    notify('Книгу доходів завантажено')
  }

  const exportDeclarationXml = () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<declaration year="${year}" period="${period === 'quarter' ? `Q${quarter}` : period === 'month' ? month : 'annual'}">\n  <taxGroup>${Number(app.profile.group) || 3}</taxGroup>\n  <income currency="UAH">${Math.round(incomeUAH)}</income>\n  <estimatedTaxes currency="UAH">${Math.round(estimatedTaxes)}</estimatedTaxes>\n  <paidTaxes currency="UAH">${Math.round(paidTaxes)}</paidTaxes>\n  <generatedAt>${new Date().toISOString()}</generatedAt>\n</declaration>`
    downloadFile(`fopilot-declaration-${year}.xml`, xml, 'application/xml;charset=utf-8')
    notify('Чернетку декларації XML згенеровано')
  }

  const sendEmail = () => {
    const subject = `Фінансовий звіт onlyFOP · ${selectedPeriodLabel}`
    const body = `Дохід: ${formatDisplayMoney(incomeUAH, 'UAH')}\nРеальний чистий прибуток: ${formatDisplayMoney(realNetProfit, 'UAH')}\nРобочі витрати: ${formatDisplayMoney(expensesUAH, 'UAH')}\nСплачено податків: ${formatDisplayMoney(paidTaxes, 'UAH')}`
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    notify('Відкриваємо поштовий клієнт')
  }

  const effectiveTaxRate = incomeUAH ? (estimatedTaxes / incomeUAH) * 100 : 0
  const incomeDisplay = formatDisplayMoney(incomeUAH, 'UAH')
  const taxTypeLabel = ['ЄП', 'ЄСВ', 'ВЗ'].map((type) => `${type}: ${formatDisplayMoney(taxPayments[type] || 0, 'UAH')}`).join(' · ')

  return <div className="reports-page reports-v2">
    <div className="reports-toolbar">
      <div className="reports-period-copy">
        <span>Звіти <i>/</i> Фінансова аналітика</span>
        <strong>Період: {selectedPeriodLabel}</strong>
      </div>
      <div className="reports-controls">
        <label className="reports-select-wrap"><CalendarDays size={15} /><select aria-label="Рік звіту" value={year} onChange={(event) => setYear(Number(event.target.value))}>{availableYears.map((value) => <option key={value} value={value}>{value} рік</option>)}</select></label>
        <select className="reports-select" aria-label="Період звіту" value={period} onChange={(event) => setPeriod(event.target.value)}>
          <option value="year">Весь рік</option><option value="quarter">Квартал</option><option value="month">Місяць</option>
        </select>
        {period === 'quarter' && <select className="reports-select" aria-label="Квартал звіту" value={quarter} onChange={(event) => setQuarter(Number(event.target.value))}>{[1, 2, 3, 4].map((value) => <option key={value} value={value}>{['I', 'II', 'III', 'IV'][value - 1]} квартал</option>)}</select>}
        {period === 'month' && <select className="reports-select" aria-label="Місяць звіту" value={month} onChange={(event) => setMonth(Number(event.target.value))}>{monthNames.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</select>}
        <button className="button button-primary reports-action-primary" onClick={() => window.print()}><ArrowDownToLine size={15} /> Експорт звіту</button>
        <button className="button button-secondary reports-action-secondary" onClick={sendEmail}><Mail size={15} /> Надіслати на email</button>
      </div>
    </div>

    <section className="reports-kpi-grid" aria-label="Підсумки за період">
      <MetricCard icon={Wallet} label={`Усього зароблено · ${year}`} value={incomeDisplay} detail={`${formatDisplayTotals(incomes, (income) => Number(income.amount) || 0) || 'Немає надходжень'}`} tone="green" trend={incomeChange === null ? null : { label: `${incomeChange >= 0 ? '+' : ''}${formatNumber(incomeChange, 1)}% до минулого періоду`, positive: incomeChange >= 0 }} />
      <MetricCard icon={ArrowUpRight} label="Реальний чистий прибуток" value={formatDisplayMoney(realNetProfit, 'UAH')} detail={`Податки: ${formatDisplayMoney(estimatedTaxes, 'UAH')} · Витрати: ${formatDisplayMoney(expensesUAH, 'UAH')}`} tone="indigo" />
      <MetricCard icon={ReceiptText} label="Сплачено податків" value={formatDisplayMoney(paidTaxes, 'UAH')} detail={taxTypeLabel} tone="amber" />
      <MetricCard icon={Clock3} label="Середня ставка за годину" value={formatDisplayMoney(totalHours ? incomeUAH / totalHours : 0, 'UAH')} detail={`Відпрацьовано: ${formatNumber(totalHours, 1)} год`} tone="blue" />
    </section>

    <section className="reports-main-grid">
      <article className="reports-panel reports-chart-panel">
        <div className="reports-panel-heading">
          <div><h2>Динаміка доходів та податків по місяцях</h2><p>Суми у {displayCurrency} · {selectedPeriodLabel}</p></div>
          <div className="reports-tabs" role="tablist" aria-label="Вигляд графіка">
            {[['income', 'Доходи по місяцях'], ['taxes', 'Податки vs Прибуток'], ['compare', `Порівняння з ${year - 1}`]].map(([key, label]) => <button key={key} role="tab" aria-selected={chartView === key} className={chartView === key ? 'active' : ''} onClick={() => setChartView(key)}>{label}</button>)}
          </div>
        </div>
        <div className="reports-chart-wrap">
          <ResponsiveContainer width="100%" height={310}>
            {chartView === 'income'
              ? <ComposedChart data={monthData} margin={{ top: 16, right: 12, bottom: 2, left: 4 }}>
                <CartesianGrid stroke="#29364a" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#8b9ab0', fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8b9ab0', fontSize: 10 }} tickFormatter={(value) => `${formatNumber(convertCurrency(value, 'UAH') / 1000)}k`} />
                <Tooltip content={<ReportTooltip />} cursor={{ fill: '#ffffff08' }} />
                <Bar dataKey="income" name="Дохід" fill="#4f46e5" radius={[5, 5, 0, 0]} maxBarSize={38} />
                <Line dataKey="average" name="Середнє за місяць" stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 5" dot={false} />
              </ComposedChart>
              : chartView === 'taxes'
                ? <BarChart data={monthData} margin={{ top: 16, right: 12, bottom: 2, left: 4 }}>
                  <CartesianGrid stroke="#29364a" vertical={false} />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#8b9ab0', fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8b9ab0', fontSize: 10 }} tickFormatter={(value) => `${formatNumber(convertCurrency(value, 'UAH') / 1000)}k`} />
                  <Tooltip content={<ReportTooltip />} cursor={{ fill: '#ffffff08' }} />
                  <Bar dataKey="taxes" name="Податки" fill="#f59e0b" radius={[5, 5, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="net" name="Реальний прибуток" fill="#10b981" radius={[5, 5, 0, 0]} maxBarSize={32} />
                </BarChart>
                : <BarChart data={monthData} margin={{ top: 16, right: 12, bottom: 2, left: 4 }}>
                  <CartesianGrid stroke="#29364a" vertical={false} />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#8b9ab0', fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8b9ab0', fontSize: 10 }} tickFormatter={(value) => `${formatNumber(convertCurrency(value, 'UAH') / 1000)}k`} />
                  <Tooltip content={<ReportTooltip />} cursor={{ fill: '#ffffff08' }} />
                  <Bar dataKey="previous" name={`${year - 1}`} fill="#10b981" radius={[5, 5, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="income" name={`${year}`} fill="#4f46e5" radius={[5, 5, 0, 0]} maxBarSize={32} />
                </BarChart>}
          </ResponsiveContainer>
        </div>
        <div className="reports-chart-legend">
          <span><i className="legend-indigo" />Дохід</span><span><i className="legend-green" />Реальний прибуток</span><span><i className="legend-amber" />Податки / середнє</span>
        </div>
      </article>

      <div className="reports-side-stack">
        <article className="reports-panel reports-clients-panel">
          <div className="reports-panel-heading"><div><h2>Розподіл доходів за клієнтами</h2><p>Частка надходжень за період</p></div></div>
          {clientDistribution.length
            ? <div className="reports-donut-layout">
              <div className="reports-donut-chart"><ResponsiveContainer width="100%" height={190}><PieChart><Pie data={clientDistribution} dataKey="value" nameKey="name" innerRadius={55} outerRadius={78} paddingAngle={3} stroke="none">{clientDistribution.map((item, index) => <Cell key={item.name} fill={clientColors[index % clientColors.length]} />)}</Pie><Tooltip formatter={(value) => formatDisplayMoney(value, 'UAH')} contentStyle={{ background: '#172236', border: '1px solid #334155', borderRadius: 9, padding: '8px 12px', color: '#F8FAFC', fontSize: 13 }} itemStyle={{ color: '#F8FAFC', fontSize: 13 }} labelStyle={{ color: '#F8FAFC', fontSize: 13 }} wrapperStyle={{ zIndex: 50 }} /></PieChart></ResponsiveContainer><span className="reports-donut-total z-0 pointer-events-none">{formatDisplayMoney(incomeUAH, 'UAH')}</span></div>
              <div className="reports-client-legend">{clientDistribution.map((client, index) => <div key={client.name}><i style={{ background: clientColors[index % clientColors.length] }} /><span>{client.name}</span><b>{incomeUAH ? `${formatNumber((client.value / incomeUAH) * 100, 1)}%` : '0%'}</b></div>)}</div>
            </div>
            : <div className="reports-empty">За цей період немає надходжень.</div>}
        </article>

        <article className="reports-panel reports-efficiency-panel">
          <div className="reports-panel-heading"><div><h2>Ефективність часу та завантаженість</h2><p>За даними обліку часу й інвойсів</p></div></div>
          <div className="reports-efficiency-list">
            <div className="reports-efficiency-row"><span><i className="legend-green" />Оплачуваний час</span><b>{formatNumber(billablePercent, 1)}% <small>/ {formatNumber(billableHours, 1)} год</small></b></div>
            <div className="reports-efficiency-row"><span><i className="legend-slate" />Неоплачуваний час</span><b>{formatNumber(unbillablePercent, 1)}% <small>/ {formatNumber(unbillableHours, 1)} год</small></b></div>
            <div className="reports-efficiency-row"><span>Найприбутковіший день</span><b className="capitalize">{bestDayLabel}{bestWeekday.income ? ` · ${formatDisplayMoney(bestDayRate, 'UAH')}/год` : ''}</b></div>
            <div className="reports-efficiency-row"><span>Середній термін оплати</span><b>{averagePaymentDays ? `${formatNumber(averagePaymentDays, 1)} дня` : '—'}</b></div>
          </div>
        </article>
        <article className="reports-panel reports-fx-loss-panel">
          <div className="reports-panel-heading"><div><h2>Втрати на комісіях та курсах</h2><p>{selectedPeriodLabel}</p></div></div>
          <div className="reports-fx-loss-line"><span>Комісії банку та платіжних систем</span><b>{formatUahWithEquivalent(fxLosses.commissions)}</b></div>
          <div className="reports-fx-loss-line"><span>Курсова різниця</span><b className={fxLosses.exchangeDifference < 0 ? 'negative' : 'positive'}>{fxLosses.exchangeDifference > 0 ? '+' : ''}{formatUahWithEquivalent(fxLosses.exchangeDifference)}</b></div>
          <div className="reports-fx-loss-total"><span>Втрати разом</span><strong>{formatUahWithEquivalent(fxLosses.commissions + fxLosses.exchangeLoss)}</strong></div>
        </article>
      </div>
    </section>

    <section className="reports-export-grid" aria-label="Швидкий експорт">
      <article className="reports-export-card">
        <span className="reports-export-icon green"><FileSpreadsheet size={18} /></span>
        <div><h2>Книга обліку доходів (готова для ДПС)</h2><p>Дані збережені у CSV, який можна відкрити в Excel.</p></div>
        <button className="button button-secondary" onClick={exportIncomeCsv}><ArrowDownToLine size={15} /> Скачати CSV</button>
      </article>
      <article className="reports-export-card">
        <span className="reports-export-icon amber"><FileText size={18} /></span>
        <div><h2>Податкова декларація за {year}</h2><p>Чернетка на основі доходів та платежів за період.</p></div>
        <div className="reports-export-actions"><button className="button button-secondary" onClick={exportDeclarationXml}>Згенерувати XML</button><button className="reports-icon-button" aria-label="Друк декларації у PDF" title="Друк у PDF" onClick={() => window.print()}><Printer size={15} /></button></div>
      </article>
      <article className="reports-export-card">
        <span className="reports-export-icon indigo"><Wallet size={18} /></span>
        <div><h2>Звіт для контрагентів та SWIFT</h2><p>Друкований підсумок доходів і годин.</p></div>
        <button className="button button-secondary" onClick={() => window.print()}><Printer size={15} /> Скачати PDF</button>
      </article>
    </section>
    <p className="reports-disclaimer">Дані сформовані з локальних записів і мають інформаційний характер. Податкові суми є орієнтовними.</p>
  </div>
}
