import { useMemo, useState } from 'react'
import { ArrowDownToLine, PiggyBank } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useCurrency } from '../context/CurrencyContext'
import { Modal, useToast } from './UI'
import { formatMoney } from '../lib/format'
import { calcQuarter, getQuarter, getTaxConfigForGroup } from '../lib/taxes'
import { taxConfig } from '../config/taxConfig'

export default function TaxReserveCard() {
  const app = useApp()
  const notify = useToast()
  const { displayCurrency, formatDisplayMoney } = useCurrency()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const year = taxConfig.year
  const quarter = getQuarter(new Date())
  const period = `${year}-Q${quarter}`
  const taxSettings = useMemo(() => getTaxConfigForGroup(app.profile.group), [app.profile.group])
  const quarterIncome = (app.incomes || []).filter((income) => {
    const incomeDate = new Date(`${income.date}T12:00:00`)
    return incomeDate.getFullYear() === year && Math.floor(incomeDate.getMonth() / 3) + 1 === quarter
  }).reduce((sum, income) => sum + (Number(income.amountUAH) || 0), 0)
  const target = calcQuarter(quarterIncome, taxSettings).total
  const saved = (app.taxReserveContributions || [])
    .filter((contribution) => contribution.period === period)
    .reduce((sum, contribution) => sum + (Number(contribution.amount) || 0), 0)
  const remaining = Math.max(0, target - saved)
  const progress = target ? Math.min(100, saved / target * 100) : 0

  const openDialog = () => {
    setAmount(remaining.toFixed(2))
    setNote('')
    setDialogOpen(true)
  }
  const saveContribution = (event) => {
    event.preventDefault()
    try {
      app.addTaxReserveContribution(period, amount, note.trim())
      setDialogOpen(false)
      notify('Суму додано до Скарбнички на податки')
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  const formatReserveAmount = (value) => <>{formatMoney(value)}{displayCurrency !== 'UAH' && <small>≈ {formatDisplayMoney(value, 'UAH')}</small>}</>

  return <>
    <section className="panel tax-reserve-card">
      <div className="tax-reserve-heading">
        <span className="tax-reserve-icon"><PiggyBank size={19} /></span>
        <div><h3>Скарбничка на податки</h3><p>{quarter} квартал {year} · орієнтовне зобов’язання</p></div>
        <span className="tax-reserve-period">{period}</span>
      </div>
      <div className="tax-reserve-values">
        <div><span>Потрібно відкласти за квартал</span><b>{formatReserveAmount(target)}</b></div>
        <div><span>Вже відкладено</span><b>{formatReserveAmount(saved)}</b></div>
      </div>
      <div className="tax-reserve-progress" aria-label={`Відкладено ${progress.toFixed(0)} відсотків`}>
        <i style={{ width: `${progress}%` }} />
      </div>
      <div className="tax-reserve-footer">
        <span>Залишилось <b>{formatReserveAmount(remaining)}</b></span>
        {!app.isAccountantView && <button className="button button-secondary" type="button" onClick={openDialog} disabled={remaining <= 0} title="Можна відкласти на Банку Monobank">
          <ArrowDownToLine size={15} /> {remaining > 0 ? '+ Відмітити як відкладено' : 'Усе відкладено'}
        </button>}
      </div>
      {!quarterIncome && <small className="tax-reserve-note">Сума оновиться після додавання надходжень за цей квартал.</small>}
    </section>
    {!app.isAccountantView && dialogOpen && <Modal title="Відкласти на податки" onClose={() => setDialogOpen(false)}>
      <form className="modal-form" onSubmit={saveContribution}>
        <p>Період: <b>{period}</b>. Відкладіть кошти на окремий рахунок або «Банку» Monobank.</p>
        <label>Сума, грн<input required type="number" min="0.01" step="0.01" max={remaining || undefined} value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
        <label>Нотатка<input value={note} maxLength={100} onChange={(event) => setNote(event.target.value)} placeholder="Наприклад, Банка Monobank" /></label>
        <button className="button button-primary full-width"><PiggyBank size={15} /> Підтвердити відкладання</button>
      </form>
    </Modal>}
  </>
}
