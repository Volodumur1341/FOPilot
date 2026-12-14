import { useMemo, useState } from 'react'
import { Plus, Trash2, Wallet } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useCurrency } from '../context/CurrencyContext'
import { EmptyState, Modal, useToast } from './UI'
import { formatDate, toDateInput } from '../lib/format'
import { sumExpensesForPeriod } from '../lib/finance'

const categories = [
  { value: 'software', label: 'Підписки та софт' },
  { value: 'equipment', label: 'Техніка' },
  { value: 'office', label: 'Коворкінг/Офіс' },
  { value: 'other', label: 'Інше' },
]
const defaultExpense = () => ({
  name: '',
  category: 'software',
  amount: '',
  currency: 'USD',
  date: toDateInput(),
  recurringMonthly: false,
})

export default function ExpenseManager() {
  const app = useApp()
  const notify = useToast()
  const { displayCurrency, formatDisplayMoney, convertCurrency } = useCurrency()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(defaultExpense())
  const expenses = app.expenses || []
  const monthTotal = useMemo(() => sumExpensesForPeriod(
    expenses,
    new Date().getFullYear(),
    'month',
    1,
    new Date().getMonth() + 1,
    (amount, currency) => convertCurrency(amount, currency, displayCurrency),
  ), [expenses, convertCurrency, displayCurrency])

  const save = (event) => {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount <= 0) return notify('Вкажіть суму витрати більше нуля', 'error')
    app.addExpense({ ...form, name: form.name.trim(), amount })
    setForm(defaultExpense())
    setDialogOpen(false)
    notify('Витрату збережено')
  }

  const remove = (expense) => {
    if (window.confirm(`Видалити витрату «${expense.name}»?`)) {
      app.deleteExpense(expense.id)
      notify('Витрату видалено')
    }
  }

  return <section className="panel expense-manager">
    <div className="expense-manager-heading">
      <div><h3>Мої витрати</h3><p>Особистий облік витрат на роботу</p></div>
      {!app.isAccountantView && <button className="button button-primary" type="button" onClick={() => { setForm(defaultExpense()); setDialogOpen(true) }}><Plus size={16} /> Додати витрату</button>}
    </div>
    <p className="expense-disclaimer">Витрати не зменшують податки ФОП 3 групи, але допомагають бачити твій реальний чистий прибуток.</p>
    <div className="expense-month-total"><span><Wallet size={15} /> Витрати за місяць</span><b>{formatDisplayMoney(monthTotal, displayCurrency)}</b></div>
    {expenses.length
      ? <div className="expense-list">{[...expenses].sort((a, b) => b.date.localeCompare(a.date)).map((expense) => (
        <article className="expense-row" key={expense.id}>
          <div className="expense-row-icon"><Wallet size={16} /></div>
          <div className="expense-row-main"><b>{expense.name}</b><small>{categories.find((category) => category.value === expense.category)?.label || 'Інше'} · {formatDate(expense.date, { short: true })}</small></div>
          {expense.recurringMonthly && <span className="expense-recurring-label">Щомісяця</span>}
          <strong className="tabular-nums">{formatDisplayMoney(expense.amount, expense.currency)}</strong>
          {!app.isAccountantView && <button className="icon-btn" type="button" aria-label={`Видалити витрату ${expense.name}`} title="Видалити" onClick={() => remove(expense)}><Trash2 size={15} /></button>}
        </article>
      ))}</div>
      : <EmptyState title="Витрат ще немає" description="Додайте підписки, техніку чи витрати на офіс для розрахунку чистого прибутку." />}
    {!app.isAccountantView && dialogOpen && <Modal title="Нова витрата" onClose={() => setDialogOpen(false)}>
      <form className="modal-form expense-form" onSubmit={save}>
        <label>Назва<input required autoFocus maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Cursor Pro, ChatGPT Plus, хостинг…" /></label>
        <label>Категорія<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{categories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}</select></label>
        <div className="form-grid">
          <label>Сума<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label>
          <label>Валюта<select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>{['UAH', 'USD', 'EUR', 'GBP'].map((currency) => <option key={currency}>{currency}</option>)}</select></label>
        </div>
        <label>Дата<input required type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></label>
        <label className="expense-recurring-checkbox"><input type="checkbox" checked={form.recurringMonthly} onChange={(event) => setForm({ ...form, recurringMonthly: event.target.checked })} /><span>Регулярна щомісячна витрата</span></label>
        <button className="button button-primary full-width"><Plus size={15} /> Зберегти витрату</button>
      </form>
    </Modal>}
  </section>
}
