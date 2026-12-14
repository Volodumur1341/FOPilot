function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100
}

export function reconcileIncome(income = {}) {
  const amount = Math.max(0, Number(income.amount) || 0)
  const currency = income.currency || 'UAH'
  const nbuRate = currency === 'UAH' ? 1 : Math.max(0, Number(income.nbuRate) || 0)
  const bankRate = currency === 'UAH' ? 1 : Math.max(0, Number(income.bankRate) || nbuRate)
  const commissionType = income.commissionType === 'percent' ? 'percent' : 'fixed'
  const commissionValue = Math.max(0, Number(income.commissionValue) || 0)
  const commissionAmount = commissionType === 'percent'
    ? amount * Math.min(100, commissionValue) / 100
    : commissionValue
  const taxAmountUAH = amount * nbuRate
  const commissionUAH = commissionAmount * bankRate
  const amountOnHandUAH = amount * bankRate - commissionUAH
  const exchangeDifferenceUAH = amount * (bankRate - nbuRate)
  const totalLossUAH = taxAmountUAH - amountOnHandUAH

  return {
    taxAmountUAH: roundMoney(taxAmountUAH),
    amountOnHandUAH: roundMoney(amountOnHandUAH),
    commissionUAH: roundMoney(commissionUAH),
    exchangeDifferenceUAH: roundMoney(exchangeDifferenceUAH),
    totalLossUAH: roundMoney(totalLossUAH),
    lossPercent: taxAmountUAH ? (totalLossUAH / taxAmountUAH) * 100 : 0,
  }
}

export function recommendReserveForIncome(income, incomes, taxSettings) {
  const amountUAH = Math.max(0, Number(income.amountUAH) || 0)
  const date = new Date(`${income.date}T12:00:00`)
  const monthlyIncome = incomes
    .filter((item) => {
      const itemDate = new Date(`${item.date}T12:00:00`)
      return itemDate.getFullYear() === date.getFullYear() && itemDate.getMonth() === date.getMonth()
    })
    .reduce((sum, item) => sum + (Number(item.amountUAH) || 0), 0)
  const monthlyShare = monthlyIncome ? amountUAH / monthlyIncome : 0
  const singleTax = taxSettings.singleTax.mode === 'fixed'
    ? taxSettings.minWage * taxSettings.singleTax.minWageRate * monthlyShare
    : amountUAH * taxSettings.singleTax.rate
  const warTax = taxSettings.warTax.mode === 'fixed'
    ? taxSettings.minWage * taxSettings.warTax.minWageRate * monthlyShare
    : amountUAH * taxSettings.warTax.rate
  const esv = taxSettings.minWage * taxSettings.esvRate * monthlyShare

  return roundMoney(singleTax + warTax + esv)
}

export function sumExpensesForPeriod(expenses, year, period, quarter, month, convertAmount = (amount) => amount) {
  const startMonth = period === 'quarter' ? (quarter - 1) * 3 : period === 'month' ? month - 1 : 0
  const endMonth = period === 'quarter' ? startMonth + 2 : period === 'month' ? startMonth : 11
  return expenses.reduce((sum, expense) => {
    const amount = Math.max(0, Number(expense.amount) || 0)
    if (!amount || !expense.date) return sum
    const date = new Date(`${expense.date}T12:00:00`)
    if (Number.isNaN(date.getTime())) return sum
    const expenseYear = date.getFullYear()
    const expenseMonth = date.getMonth()
    let occurrences = 0

    if (expense.recurringMonthly) {
      const firstYearMonth = Math.max(year * 12 + startMonth, expenseYear * 12 + expenseMonth)
      const lastYearMonth = year * 12 + endMonth
      occurrences = Math.max(0, lastYearMonth - firstYearMonth + 1)
    } else {
      const inYear = expenseYear === year
      const inSelectedPeriod = period === 'quarter'
        ? Math.floor(expenseMonth / 3) + 1 === quarter
        : period === 'month'
          ? expenseMonth + 1 === month
          : true
      occurrences = inYear && inSelectedPeriod ? 1 : 0
    }

    return sum + convertAmount(amount, expense.currency || 'UAH') * occurrences
  }, 0)
}
