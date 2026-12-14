import { useEffect, useMemo, useState } from 'react'
import { ArrowDownUp, Download, Plus, Search, Wallet, RefreshCw } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useCurrency } from '../context/CurrencyContext'
import { Badge, EmptyState, Modal, StatCard, useToast } from '../components/UI'
import { formatDate, formatMoney, toDateInput } from '../lib/format'
import { createId } from '../lib/id'
import { useNbuRate } from '../hooks/useNbuRate'
import { taxConfig } from '../config/taxConfig'
import { getTaxConfigForGroup } from '../lib/taxes'
import { reconcileIncome, recommendReserveForIncome } from '../lib/finance'
import ExpenseManager from '../components/ExpenseManager'
import monoTransactions from '../data/mock-monobank.json'

const pageSize = 6
const defaultEntry = () => ({ date: toDateInput(), clientId: '', description: '', amount: '', currency: 'USD', nbuRate: '', bankRate: '', commissionType: 'percent', commissionValue: '0.5', invoiceId: '', document: '' })
const sourceNames = { invoice: 'Інвойс', bank: 'Банк', manual: 'Вручну' }
const dateQuarter = (date) => `${new Date(`${date}T12:00:00`).getFullYear()}-Q${Math.floor(new Date(`${date}T12:00:00`).getMonth() / 3) + 1}`
const escapeCsv = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`

export default function Income() {
  const app = useApp()
  const { displayCurrency, formatDisplayMoney } = useCurrency()
  const [dialog, setDialog] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const [form, setForm] = useState(defaultEntry())
  const [activeTab, setActiveTab] = useState('income')
  const [query, setQuery] = useState('')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [currencyFilter, setCurrencyFilter] = useState('all')
  const [quarterFilter, setQuarterFilter] = useState('all')
  const [page, setPage] = useState(1)
  const notify = useToast()
  useEffect(() => {
    if (app.isAccountantView) {
      setDialog(false)
      return
    }
    if (searchParams.get('action') !== 'new') return
    setForm(defaultEntry())
    setDialog(true)
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('action')
      return next
    }, { replace: true })
  }, [app.isAccountantView, searchParams, setSearchParams])
  const taxSettings = getTaxConfigForGroup(app.profile.group)
  const { rate, loading, error } = useNbuRate(form.currency, form.date, notify)
  const currentQuarter = `${taxConfig.year}-Q${Math.floor(new Date().getMonth() / 3) + 1}`
  const yearRows = app.incomes.filter((income) => new Date(`${income.date}T12:00:00`).getFullYear() === taxConfig.year)
  const quarterRows = yearRows.filter((income) => dateQuarter(income.date) === currentQuarter)
  const totalYear = yearRows.reduce((sum, income) => sum + Number(income.amountUAH || 0), 0)
  const totalQuarter = quarterRows.reduce((sum, income) => sum + Number(income.amountUAH || 0), 0)
  const visible = useMemo(() => [...app.incomes]
    .filter((income) => `${income.description} ${app.clients.find((client) => client.id === income.clientId)?.name || ''}`.toLowerCase().includes(query.toLowerCase()))
    .filter((income) => sourceFilter === 'all' || income.source === sourceFilter)
    .filter((income) => currencyFilter === 'all' || income.currency === currencyFilter)
    .filter((income) => quarterFilter === 'all' || dateQuarter(income.date) === quarterFilter)
    .sort((a, b) => b.date.localeCompare(a.date)), [app.incomes, app.clients, query, sourceFilter, currencyFilter, quarterFilter])
  const totalPages = Math.ceil(visible.length / pageSize)
  const pageItems = visible.slice((page - 1) * pageSize, page * pageSize)
  const selectedRate = form.currency === 'UAH' ? 1 : Number(form.nbuRate) || rate
  const selectedBankRate = form.currency === 'UAH' ? 1 : Number(form.bankRate) || selectedRate
  const formReconciliation = reconcileIncome({
    ...form,
    nbuRate: selectedRate,
    bankRate: selectedBankRate,
  })
  const formatUahWithEquivalent = (value) => <>{formatMoney(value, 'UAH')}{displayCurrency !== 'UAH' && <small className="income-fx-equivalent">≈ {formatDisplayMoney(value, 'UAH')}</small>}</>

  const save = (event) => {
    event.preventDefault()
    if (!form.clientId) return notify('Оберіть клієнта', 'error')
    if (!selectedRate) return notify('Вкажіть курс валюти до гривні', 'error')
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount <= 0) return notify('Вкажіть суму надходження більше нуля', 'error')
    if (form.currency !== 'UAH' && (!Number.isFinite(selectedBankRate) || selectedBankRate <= 0)) return notify('Вкажіть коректний курс продажу валюти в банку', 'error')
    if (form.currency !== 'UAH' && form.commissionType === 'fixed' && Number(form.commissionValue) > amount) return notify('Фіксована комісія не може перевищувати суму надходження', 'error')
    const income = {
      ...form,
      amount,
      nbuRate: selectedRate,
      bankRate: selectedBankRate,
      commissionValue: Number(form.commissionValue) || 0,
      amountUAH: Math.round(amount * selectedRate),
      source: 'manual',
    }
    const incomeWithId = { ...income, id: createId() }
    const recommended = recommendReserveForIncome(incomeWithId, [incomeWithId, ...app.incomes], taxSettings)
    app.addIncome(income)
    setDialog(false)
    setForm(defaultEntry())
    setPage(1)
    notify(`Дохід зараховано! Рекомендуємо відкласти ${formatMoney(recommended)} у Скарбничку на податки`)
  }

  const importMonobank = () => {
    const existingDocuments = new Set(app.incomes.map((income) => income.document).filter(Boolean))
    const rows = monoTransactions.filter((transaction) => !existingDocuments.has(transaction.id))
    const imported = rows.map((transaction) => {
      const client = app.clients.find((item) => item.name === transaction.client)
      return {
        id: createId(),
        date: transaction.date,
        clientId: client?.id || '',
        description: transaction.description,
        amount: transaction.amount,
        currency: transaction.currency,
        nbuRate: transaction.nbuRate,
        amountUAH: Math.round(transaction.amount * transaction.nbuRate),
        bankRate: transaction.currency === 'UAH' ? 1 : transaction.nbuRate - 0.12,
        commissionType: 'percent',
        commissionValue: 0.6,
        source: 'bank',
        invoiceId: '',
        document: transaction.id,
      }
    })
    if (!imported.length) return notify('Транзакції Monobank уже синхронізовані')
    const allIncomes = [...imported, ...app.incomes]
    const recommended = imported.reduce((sum, income) => sum + recommendReserveForIncome(income, allIncomes, taxSettings), 0)
    app.addIncomes(imported)
    setPage(1)
    notify(`Дохід зараховано! Рекомендуємо відкласти ${formatMoney(recommended)} у Скарбничку на податки`)
  }

  const exportCsv = () => {
    const rows = [['Дата', 'Клієнт', 'Опис', 'Сума', 'Валюта', 'Курс НБУ', 'Сума UAH', 'Джерело', 'Документ']]
    visible.forEach((income) => rows.push([
      income.date,
      app.clients.find((client) => client.id === income.clientId)?.name || '',
      income.description,
      income.amount,
      income.currency,
      income.nbuRate,
      income.amountUAH,
      sourceNames[income.source] || income.source,
      income.invoiceId || income.document || '',
    ]))
    const csv = `\uFEFF${rows.map((row) => row.map(escapeCsv).join(';')).join('\n')}`
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `fopilot-income-${taxConfig.year}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const updateFilter = (setter, value) => {
    setter(value)
    setPage(1)
  }

  return <div className="income-page">
    <div className="stats-grid income-stats">
      <StatCard label={`Дохід за ${taxConfig.year} рік`} value={formatDisplayMoney(totalYear, 'UAH')} detail={`${yearRows.length} надходжень`} icon={Wallet} tone="green" />
      <StatCard label={`Дохід за ${currentQuarter}`} value={formatDisplayMoney(totalQuarter, 'UAH')} detail={`${quarterRows.length} надходжень`} icon={ArrowDownUp} tone="indigo" />
      <StatCard label="Використано річного ліміту" value={`${(totalYear / taxSettings.incomeLimit * 100).toFixed(1)}%`} detail={`З ${formatMoney(taxSettings.incomeLimit)}`} icon={Wallet} tone="amber" />
      <StatCard label="Кількість надходжень" value={yearRows.length} detail={`За ${taxConfig.year} рік`} icon={ArrowDownUp} tone="coral" />
    </div>
    <div className="income-tabs" role="tablist" aria-label="Доходи та витрати">
      <button type="button" role="tab" aria-selected={activeTab === 'income'} className={activeTab === 'income' ? 'active' : ''} onClick={() => setActiveTab('income')}>Надходження</button>
      <button type="button" role="tab" aria-selected={activeTab === 'expenses'} className={activeTab === 'expenses' ? 'active' : ''} onClick={() => setActiveTab('expenses')}>Витрати</button>
    </div>
    {activeTab === 'expenses' ? <ExpenseManager /> : <>
    <section className="panel table-panel">
      <div className="income-toolbar"><div><h3>Книга обліку доходів</h3><p>Курс фіксується на дату зарахування та не змінюється</p></div><div className="income-actions">{!app.isAccountantView && <button className="button button-secondary" onClick={importMonobank}><RefreshCw size={15} /> Імпорт з Monobank</button>}<button className="button button-secondary" onClick={exportCsv} disabled={!visible.length}><Download size={15} /> CSV</button>{!app.isAccountantView && <button className="button button-primary" onClick={() => { setForm(defaultEntry()); setDialog(true) }}><Plus size={16} /> Додати дохід</button>}</div></div>
      <div className="income-filters"><label className="search-field"><Search size={16} /><input placeholder="Пошук доходів" value={query} onChange={(e) => updateFilter(setQuery, e.target.value)} /></label><select aria-label="Джерело" value={sourceFilter} onChange={(e) => updateFilter(setSourceFilter, e.target.value)}><option value="all">Усі джерела</option><option value="invoice">Інвойс</option><option value="manual">Вручну</option><option value="bank">Банк</option></select><select aria-label="Валюта" value={currencyFilter} onChange={(e) => updateFilter(setCurrencyFilter, e.target.value)}><option value="all">Усі валюти</option>{['UAH', 'USD', 'EUR', 'GBP'].map((currency) => <option key={currency}>{currency}</option>)}</select><select aria-label="Квартал" value={quarterFilter} onChange={(e) => updateFilter(setQuarterFilter, e.target.value)}><option value="all">Усі квартали</option>{[1, 2, 3, 4].map((quarter) => <option key={quarter} value={`${taxConfig.year}-Q${quarter}`}>{quarter} квартал {taxConfig.year}</option>)}</select></div>
      {pageItems.length ? <><div className="table-scroll"><table><thead><tr><th>Дата</th><th>Клієнт</th><th>Опис</th><th>Сума</th><th>Курс НБУ</th><th>Курс продажу</th><th>Податкова база (грн)</th><th>На руки (грн)</th><th>Втрати (грн / %)</th><th>Джерело</th><th>Документ</th></tr></thead><tbody>{pageItems.map((income) => {
        const reconciliation = reconcileIncome(income)
        const lossClass = reconciliation.totalLossUAH > 0 ? 'negative' : reconciliation.totalLossUAH < 0 ? 'positive' : ''
        return <tr key={income.id}><td data-label="Дата">{formatDate(income.date, { short: true })}</td><td data-label="Клієнт">{app.clients.find((client) => client.id === income.clientId)?.name || '—'}</td><td data-label="Опис">{income.description}</td><td data-label="Сума">{formatDisplayMoney(income.amount, income.currency)}</td><td data-label="Курс НБУ">{Number(income.nbuRate) ? Number(income.nbuRate).toFixed(4) : '—'}</td><td data-label="Курс продажу">{Number(income.bankRate || income.nbuRate) ? Number(income.bankRate || income.nbuRate).toFixed(4) : '—'}</td><td data-label="Податкова база (грн)" className="table-amount">{formatUahWithEquivalent(reconciliation.taxAmountUAH)}</td><td data-label="На руки (грн)" className="table-amount">{formatUahWithEquivalent(reconciliation.amountOnHandUAH)}</td><td data-label="Втрати (грн / %)" className={`table-amount income-table-loss ${lossClass}`}>{formatUahWithEquivalent(reconciliation.totalLossUAH)} <small>{reconciliation.lossPercent.toFixed(1)}%</small></td><td data-label="Джерело"><Badge tone={income.source === 'invoice' ? 'green' : income.source === 'bank' ? 'indigo' : 'neutral'}>{sourceNames[income.source] || 'Вручну'}</Badge></td><td data-label="Документ">{income.invoiceId ? <Link className="table-link" to={`/app/invoices/${income.invoiceId}`}>{app.invoices.find((invoice) => invoice.id === income.invoiceId)?.number || 'Інвойс'}</Link> : income.document || '—'}</td></tr>
      })}</tbody></table></div><div className="pagination"><span>Показано {Math.min(visible.length, (page - 1) * pageSize + 1)}–{Math.min(visible.length, page * pageSize)} з {visible.length}</span><div><button className="button button-secondary button-small" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Назад</button><span>Сторінка {page} / {Math.max(1, totalPages)}</span><button className="button button-secondary button-small" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>Далі</button></div></div></> : <EmptyState title="Надходжень не знайдено" description="Змініть фільтри або додайте перший дохід." action={!app.isAccountantView && <button className="button button-primary" onClick={() => { setForm(defaultEntry()); setDialog(true) }}><Plus size={16} /> Додати дохід</button>} />}
    </section>
    {!app.isAccountantView && dialog && <Modal title="Нове надходження" onClose={() => setDialog(false)}><form className="modal-form" onSubmit={save}>
      <label>Дата отримання<input type="date" required value={form.date} onChange={(e) => setForm((current) => ({ ...current, date: e.target.value, nbuRate: '' }))} /></label>
      <label>Клієнт<select required value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}><option value="">Оберіть клієнта</option>{app.clients.map((client) => <option value={client.id} key={client.id}>{client.name}</option>)}</select></label>
      <label>Опис<input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Оплата за послуги" /></label>
      <div className="form-grid"><label>Сума<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label><label>Валюта<select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value, nbuRate: '', bankRate: '' })}>{['USD', 'EUR', 'GBP', 'UAH'].map((currency) => <option key={currency}>{currency}</option>)}</select></label></div>
      {form.currency !== 'UAH' && <label>Курс НБУ на дату надходження<input type="number" min="0.0001" step="0.0001" required value={form.nbuRate || rate || ''} onChange={(e) => setForm({ ...form, nbuRate: e.target.value })} placeholder={loading ? `Завантаження курсу ${form.currency}…` : rate ? `${form.currency}: ${rate.toFixed(4)}` : `Вкажіть курс ${form.currency}`} />{error && <small className="field-note error-text">Не вдалося завантажити курс НБУ: {error}. Введіть курс вручну.</small>}</label>}
      {form.currency !== 'UAH' && <>
        <label>Реальний курс продажу валюти в банку<input required type="number" min="0.0001" step="0.0001" value={form.bankRate || form.nbuRate || rate || ''} onChange={(event) => setForm({ ...form, bankRate: event.target.value })} placeholder="Якщо не вказано — курс НБУ" /></label>
        <div className="form-grid income-commission-fields"><label>{form.commissionType === 'percent' ? 'Комісія, %' : `Фіксована комісія (${form.currency})`}<input required type="number" min="0" max={form.commissionType === 'percent' ? 100 : undefined} step="0.01" value={form.commissionValue} onChange={(event) => setForm({ ...form, commissionValue: event.target.value })} /></label><label>Тип комісії<select value={form.commissionType} onChange={(event) => setForm({ ...form, commissionType: event.target.value })}><option value="percent">Відсоток</option><option value="fixed">Фіксована сума</option></select></label></div>
      </>}
      <div className="income-fx-preview">
        <div><span>Податкова сума за курсом НБУ</span><b>{formatUahWithEquivalent(formReconciliation.taxAmountUAH)}</b></div>
        <div><span>Фактично «на руки»</span><b>{formatUahWithEquivalent(formReconciliation.amountOnHandUAH)}</b></div>
        {form.currency !== 'UAH' && <>
          <div><span>Комісія</span><b>{formatUahWithEquivalent(formReconciliation.commissionUAH)}</b></div>
          <div className={formReconciliation.totalLossUAH > 0 ? 'negative' : 'positive'}><span>Курсова різниця та втрати</span><b>{formatUahWithEquivalent(formReconciliation.totalLossUAH)} · {formReconciliation.lossPercent.toFixed(1)}%</b></div>
        </>}
      </div>
      <button className="button button-primary full-width">Зберегти надходження</button>
    </form></Modal>}
    </>}
  </div>
}
