import { taxConfig } from '../config/taxConfig'
import { calcMonth, calcQuarter, getTaxConfigForGroup } from './taxes'

const dayStart = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())
const periodForQuarter = (year, quarter) => `${year}-Q${quarter}`

function incomeFor(incomes, year, monthStart, monthEnd) {
  const endExclusive = new Date(monthEnd.getFullYear(), monthEnd.getMonth(), monthEnd.getDate() + 1)
  return incomes.reduce((total, income) => {
    const date = new Date(`${income.date}T12:00:00`)
    return date.getFullYear() === year && date >= monthStart && date < endExclusive
      ? total + Number(income.amountUAH || 0)
      : total
  }, 0)
}

function eventStatus(date, payment, todayStart, type) {
  const daysLeft = Math.ceil((dayStart(date) - todayStart) / 86400000)
  const status = payment ? 'paid' : daysLeft < 0 ? 'overdue' : daysLeft <= 14 ? 'soon' : 'future'
  return { daysLeft, status, key: `${type}-${payment?.period || ''}-${date.toISOString().slice(0, 10)}` }
}

export function getTaxDeadlines(year = taxConfig.year, incomes = [], payments = [], today = new Date(), config = taxConfig) {
  const deadlines = []
  const selectedTaxConfig = config.singleTax ? config : getTaxConfigForGroup(config.group || 3, config)
  const todayStart = dayStart(today)
  for (let quarter = 1; quarter <= 4; quarter += 1) {
    const quarterStart = new Date(year, (quarter - 1) * 3, 1)
    const quarterEnd = new Date(year, quarter * 3, 0)
    const period = periodForQuarter(year, quarter)
    const quarterIncome = incomeFor(incomes, year, quarterStart, quarterEnd)
    const quarterTax = calcQuarter(quarterIncome, selectedTaxConfig)
    const quarterEvents = [
      { type: 'Декларація', label: 'Декларація ЄП', offset: selectedTaxConfig.deadlines.declarationDaysAfterQuarter, amount: 0 },
      { type: 'ЄП', label: 'Єдиний податок', offset: selectedTaxConfig.deadlines.singleTaxDaysAfterQuarter, amount: quarterTax.single },
      { type: 'ЄСВ', label: 'ЄСВ за квартал', offset: selectedTaxConfig.deadlines.esvDaysAfterQuarter, amount: quarterTax.esv },
    ]
    quarterEvents.forEach((event) => {
      const date = new Date(quarterEnd)
      date.setDate(date.getDate() + event.offset)
      const payment = payments.find((item) => item.type === event.type && item.period === period)
      deadlines.push({
        ...event,
        quarter,
        period,
        date,
        payment,
        ...eventStatus(date, payment, todayStart, event.type),
      })
    })
    for (let month = (quarter - 1) * 3; month < quarter * 3; month += 1) {
      const monthStart = new Date(year, month, 1)
      const monthEnd = new Date(year, month + 1, 0)
      const monthPeriod = `${year}-${String(month + 1).padStart(2, '0')}`
      const monthlyIncome = incomeFor(incomes, year, monthStart, monthEnd)
      const date = new Date(monthEnd)
      date.setDate(date.getDate() + selectedTaxConfig.deadlines.warDaysAfterMonth)
      const payment = payments.find((item) => item.type === 'ВЗ' && item.period === monthPeriod)
      const event = {
        type: 'ВЗ',
        label: 'Військовий збір',
        amount: calcMonth(monthlyIncome, selectedTaxConfig).war,
        period: monthPeriod,
        quarter,
        date,
      }
      deadlines.push({ ...event, payment, ...eventStatus(date, payment, todayStart, event.type) })
    }
  }
  return deadlines.sort((a, b) => a.date - b.date)
}

export function getNextDeadline(from = new Date(), incomes = [], payments = [], config = taxConfig) {
  return getTaxDeadlines(from.getFullYear(), incomes, payments, from, config).find((item) => item.date >= dayStart(from))
    ?? getTaxDeadlines(from.getFullYear() + 1, incomes, payments, from, config)[0]
}
