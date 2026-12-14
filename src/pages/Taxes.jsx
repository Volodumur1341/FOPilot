import { useMemo, useState } from 'react'
import { CalendarDays, Check, CircleAlert, Download, FileText, Plus, Printer, ReceiptText } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { Badge, Modal, StatCard, useToast } from '../components/UI'
import { formatDate, formatMoney, toDateInput } from '../lib/format'
import { calcQuarter, getQuarter, getTaxConfigForGroup, getYearIncome } from '../lib/taxes'
import { getTaxDeadlines } from '../lib/deadlines'
import { taxConfig } from '../config/taxConfig'
import TaxReserveCard from '../components/TaxReserveCard'

const blank = () => ({ type: 'ЄП', period: `${taxConfig.year}-Q${getQuarter()}`, paidAt: toDateInput(), amount: '' })
const statusNames = { paid: 'Сплачено', overdue: 'Прострочено', soon: 'Незабаром', future: 'Заплановано' }
const statusTones = { paid: 'green', overdue: 'coral', soon: 'amber', future: 'neutral' }

function downloadFile(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export default function Taxes() {
  const app = useApp()
  const [dialog, setDialog] = useState(false)
  const [quickPay, setQuickPay] = useState(null)
  const [details, setDetails] = useState(null)
  const [declarationOpen, setDeclarationOpen] = useState(false)
  const [form, setForm] = useState(blank())
  const notify = useToast()
  const year = taxConfig.year
  const quarter = getQuarter()
  const taxSettings = getTaxConfigForGroup(app.profile.group)
  const quarterPeriod = `${year}-Q${quarter}`
  const quarterIncome = useMemo(() => app.incomes.filter((income) => {
    const date = new Date(`${income.date}T12:00:00`)
    return date.getFullYear() === year && Math.floor(date.getMonth() / 3) + 1 === quarter
  }).reduce((sum, income) => sum + Number(income.amountUAH || 0), 0), [app.incomes, year, quarter])
  const due = calcQuarter(quarterIncome, taxSettings)
  const yearIncome = getYearIncome(app.incomes, year)
  const deadlines = useMemo(() => getTaxDeadlines(year, app.incomes, app.payments, new Date(), taxSettings), [year, app.incomes, app.payments, taxSettings.group])
  const obligations = deadlines.filter((event) => event.type !== 'Декларація' && event.amount > 0)
  const paidCount = obligations.filter((event) => event.status === 'paid').length
  const progress = obligations.length ? paidCount / obligations.length * 100 : 0
  const yearPayments = app.payments.filter((payment) => payment.period.startsWith(String(year)))
  const taxPaid = yearPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
  const quarterPaid = yearPayments.filter((payment) => payment.period === quarterPeriod)
    .reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
  const remaining = Math.max(0, due.total - quarterPaid)

  const save = (event) => {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount <= 0) return notify('Вкажіть суму платежу більше нуля', 'error')
    app.addPayment({ ...form, amount })
    setDialog(false)
    setForm(blank())
    notify('Платіж зафіксовано')
  }

  const payEvent = () => {
    if (!quickPay || !Number.isFinite(quickPay.amount) || quickPay.amount <= 0) {
      setQuickPay(null)
      return notify('Для цього періоду немає нарахованої суми', 'error')
    }
    app.addPayment({ type: quickPay.type, period: quickPay.period, paidAt: toDateInput(), amount: quickPay.amount })
    setQuickPay(null)
    notify(`${quickPay.label} зафіксовано як сплачений`)
  }

  const downloadReceipt = (event) => {
    const receipt = {
      service: 'onlyFOP · демонстраційна квитанція',
      type: event.type,
      period: event.period,
      paidAt: event.payment.paidAt,
      amount: Number(event.payment.amount || 0),
    }
    downloadFile(`receipt-${event.type}-${event.period}.json`, JSON.stringify(receipt, null, 2), 'application/json')
  }

  const declarationData = () => {
    const yearIncomes = app.incomes.filter((income) => new Date(`${income.date}T12:00:00`).getFullYear() === year)
    const quarterTotals = [1, 2, 3, 4].map((item) => {
      const income = yearIncomes.filter((row) => Math.floor(new Date(`${row.date}T12:00:00`).getMonth() / 3) + 1 === item)
        .reduce((sum, row) => sum + Number(row.amountUAH || 0), 0)
      return { quarter: item, incomeUAH: income, ...calcQuarter(income, taxSettings) }
    })
    return { year, group: taxSettings.group, currency: 'UAH', totalIncomeUAH: yearIncome, quarters: quarterTotals }
  }
  const downloadDeclaration = (format) => {
    const data = declarationData()
    if (format === 'json') {
      downloadFile(`declaration-${year}.json`, JSON.stringify(data, null, 2), 'application/json')
    } else {
      const quarters = data.quarters.map((item) => `<quarter number="${item.quarter}" income="${item.incomeUAH}" singleTax="${item.single}" warTax="${item.war}" esv="${item.esv}" />`).join('')
      downloadFile(`declaration-${year}.xml`, `<?xml version="1.0" encoding="UTF-8"?><declaration year="${year}" totalIncomeUAH="${data.totalIncomeUAH}">${quarters}</declaration>`, 'application/xml')
    }
    notify(`Демо-декларацію ${format.toUpperCase()} сформовано`)
  }

  return <div className="taxes-page">
    <div className="tax-alert"><CircleAlert size={18} /><div><b>Орієнтовний розрахунок</b><span>Дані мають інформаційний характер, перевіряйте ставки на сайті ДПС.</span></div></div>
    <div className="stats-grid">
      <StatCard label={`Дохід за ${year} рік`} value={formatMoney(yearIncome)} detail={`Ліміт: ${formatMoney(taxSettings.incomeLimit)}`} icon={ReceiptText} tone="green" />
      <StatCard label={`Зобов'язання за ${quarter} квартал`} value={formatMoney(due.total)} detail="ЄП + військовий збір + ЄСВ" icon={CalendarDays} tone="amber" />
      <StatCard label="Сплачено цього року" value={formatMoney(taxPaid)} detail={`${yearPayments.length} платежів`} icon={Check} tone="indigo" />
      <StatCard label="Залишок ліміту" value={formatMoney(Math.max(0, taxSettings.incomeLimit - yearIncome))} detail={`${(yearIncome / taxSettings.incomeLimit * 100 || 0).toFixed(1)}% використано`} icon={CircleAlert} tone="coral" />
    </div>
    <TaxReserveCard />

    <section className="tax-content-grid">
      <article className="panel tax-breakdown">
        <div className="panel-heading"><div><h3>Податки за {quarter} квартал</h3><p>На основі фактично записаних доходів у гривні</p></div><Badge tone="indigo">{year}</Badge></div>
        <div className="income-base"><span>База оподаткування за квартал</span><b>{formatMoney(quarterIncome)}</b></div>
        <div className="tax-detail-line" title={taxSettings.singleTax.mode === 'fixed' ? 'Максимальна базова місячна ставка × мінімальна зарплата × 3 місяці' : 'Дохід за квартал × ставка єдиного податку'}><span><i className="dot indigo-dot" />Єдиний податок ({taxSettings.singleTax.mode === 'fixed' ? `${taxSettings.singleTax.minWageRate * 100}% мін. зарплати/міс.` : `${taxSettings.singleTax.rate * 100}%`})</span><b>{formatMoney(due.single)}</b></div>
        <div className="tax-detail-line" title={taxSettings.warTax.mode === 'fixed' ? 'Місячна ставка військового збору × мінімальна зарплата × 3 місяці' : 'Дохід за квартал × ставка військового збору'}><span><i className="dot amber-dot" />Військовий збір ({taxSettings.warTax.mode === 'fixed' ? `${taxSettings.warTax.minWageRate * 100}% мін. зарплати/міс.` : `${taxSettings.warTax.rate * 100}%`})</span><b>{formatMoney(due.war)}</b></div>
        <div className="tax-detail-line" title="Мінімальна зарплата × ставка ЄСВ × 3 місяці"><span><i className="dot green-dot" />ЄСВ ({taxConfig.esvRate * 100}% × 3 міс.)</span><b>{formatMoney(due.esv)}</b></div>
        <div className="tax-grand-total"><span title="Сума нарахувань мінус зафіксовані платежі за квартал">Разом до сплати</span><b>{formatMoney(remaining)}</b></div>
        <div className="tax-actions">{!app.isAccountantView && <button className="button button-secondary" onClick={() => { setForm(blank()); setDialog(true) }}><Plus size={16} /> Зафіксувати сплату</button>}<button className="button button-quiet" onClick={() => window.print()}><Printer size={15} /> Експорт PDF</button></div>
      </article>
      <article className="panel deadlines-panel">
        <div className="panel-heading"><div><h3>Прогрес сплат за рік</h3><p>{paidCount} із {obligations.length} податкових зобов'язань сплачено</p></div><CalendarDays size={18} /></div>
        <div className="tax-progress"><div className="tax-progress-track"><i style={{ width: `${progress}%` }} /></div><b>{progress.toFixed(0)}%</b></div>
        <div className="tax-calendar-actions"><button className="button button-secondary button-small" onClick={() => setDeclarationOpen(true)}><FileText size={14} /> Згенерувати декларацію</button><button className="button button-quiet button-small" onClick={() => window.print()}><Printer size={14} /> Експорт PDF</button></div>
      </article>
    </section>

    <section className="panel table-panel tax-calendar-panel">
      <div className="panel-heading"><div><h3>Податковий календар · {year}</h3><p>Квартальні платежі, щомісячний ВЗ та декларації</p></div><Badge tone="indigo">{deadlines.length} подій</Badge></div>
      <div className="tax-event-list">{deadlines.map((event) => <article className={`tax-event tax-event-${event.status}`} key={event.key}>
        <span className="tax-event-marker" />
        <div className="tax-event-date">{formatDate(event.date, { short: true })}<small>{event.daysLeft < 0 ? `${Math.abs(event.daysLeft)} дн. прострочення` : event.daysLeft === 0 ? 'Сьогодні' : `через ${event.daysLeft} дн.`}</small></div>
        <div className="tax-event-content"><b>{event.label}</b><small>{event.period} · {event.type === 'Декларація' ? 'Подання звітності' : `Сума зобов'язання: ${formatMoney(event.amount)}`}</small></div>
        <Badge tone={statusTones[event.status]}>{statusNames[event.status]}</Badge>
        <div className="tax-event-action">{event.status === 'paid'
          ? <button className="button button-secondary button-small" onClick={() => downloadReceipt(event)}><Download size={13} /> Завантажити квитанцію</button>
          : event.type === 'Декларація'
            ? <button className="button button-secondary button-small" onClick={() => setDeclarationOpen(true)}><FileText size={13} /> Деталі</button>
            : event.amount > 0 && (event.status === 'soon' || event.status === 'overdue')
              ? !app.isAccountantView && <button className="button button-primary button-small" onClick={() => setQuickPay(event)}>Сплатити в 1 клік</button>
              : <button className="button button-quiet button-small" onClick={() => setDetails(event)}>Деталі</button>}
        </div>
      </article>)}</div>
    </section>

    <section className="panel table-panel">
      <div className="panel-heading"><div><h3>Історія сплат</h3><p>Зафіксовані податкові платежі</p></div>{!app.isAccountantView && <button className="button button-primary" onClick={() => { setForm(blank()); setDialog(true) }}><Plus size={16} /> Додати сплату</button>}</div>
      {app.payments.length ? <div className="table-scroll"><table><thead><tr><th>Тип податку</th><th>Період</th><th>Дата сплати</th><th>Сума</th><th>Статус</th></tr></thead><tbody>{app.payments.map((payment) => <tr key={payment.id}><td data-label="Тип податку">{payment.type}</td><td data-label="Період">{payment.period}</td><td data-label="Дата сплати">{formatDate(payment.paidAt, { short: true })}</td><td data-label="Сума" className="table-amount">{formatMoney(payment.amount)}</td><td data-label="Статус"><Badge tone="green">Сплачено</Badge></td></tr>)}</tbody></table></div> : <div className="empty-inline">Платежі ще не додані. Зафіксуйте сплату, щоб відстежувати податкову історію.</div>}
    </section>

    {!app.isAccountantView && dialog && <Modal title="Зафіксувати сплату податку" onClose={() => setDialog(false)}><form className="modal-form" onSubmit={save}><label>Тип податку<select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value, period: e.target.value === 'ВЗ' ? `${year}-${String(new Date().getMonth() + 1).padStart(2, '0')}` : quarterPeriod })}>{['ЄП', 'ВЗ', 'ЄСВ'].map((type) => <option key={type}>{type}</option>)}</select></label><label>Період<input required value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} placeholder={form.type === 'ВЗ' ? `${year}-01` : `${year}-Q1`} /></label><label>Дата сплати<input required type="date" value={form.paidAt} onChange={(e) => setForm({ ...form, paidAt: e.target.value })} /></label><label>Сума, грн<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label><button className="button button-primary full-width"><Check size={16} /> Зберегти платіж</button></form></Modal>}
    {!app.isAccountantView && quickPay && <Modal title="Підтвердити сплату" onClose={() => setQuickPay(null)}><div className="modal-form"><p>Позначити «{quickPay.label}» за період {quickPay.period} як сплачений?</p><p className="tax-confirm-amount">{formatMoney(quickPay.amount)}</p><button className="button button-primary full-width" onClick={payEvent}><Check size={16} /> Підтвердити платіж</button></div></Modal>}
    {details && <Modal title={details.label} onClose={() => setDetails(null)}><div className="modal-form"><p>Період: <b>{details.period}</b></p><p>Гранична дата: <b>{formatDate(details.date, { short: true })}</b></p>{details.type !== 'Декларація' && <p>Розрахункове зобов'язання: <b>{formatMoney(details.amount)}</b></p>}<p className="field-note">{details.type === 'Декларація' ? 'Підготуйте демонстраційний підсумок доходів і перевірте його перед поданням до ДПС.' : 'Сума розрахована за доходами, збереженими за відповідний період.'}</p>{details.type === 'Декларація' ? <button className="button button-primary full-width" onClick={() => { setDetails(null); setDeclarationOpen(true) }}>Згенерувати декларацію</button> : !app.isAccountantView && details.amount > 0 && <button className="button button-primary full-width" onClick={() => { setQuickPay(details); setDetails(null) }}>Продовжити до сплати</button>}</div></Modal>}
    {declarationOpen && <Modal title={`Декларація за ${year} рік`} onClose={() => setDeclarationOpen(false)}><div className="modal-form"><p>Підсумок доходів за рік: <b>{formatMoney(yearIncome)}</b></p><p className="field-note">Буде сформовано демонстраційний файл із квартальними підсумками. Перевірте дані перед поданням до ДПС.</p><div className="tax-actions"><button className="button button-secondary" onClick={() => downloadDeclaration('json')}><Download size={14} /> Завантажити JSON</button><button className="button button-primary" onClick={() => downloadDeclaration('xml')}><Download size={14} /> Завантажити XML</button></div></div></Modal>}
  </div>
}
