export const initialCurrencyRates = Object.freeze({ UAH: 1, USD: 41, EUR: 43.5, GBP: 52 })

export function convertCurrencyAmount(amount, sourceCurrency, targetCurrency, rates = initialCurrencyRates) {
  const amountNumber = Number(amount)
  if (!Number.isFinite(amountNumber)) return 0
  const sourceRate = rates[sourceCurrency]
  const targetRate = rates[targetCurrency]
  if (!Number.isFinite(sourceRate) || sourceRate <= 0 || !Number.isFinite(targetRate) || targetRate <= 0) {
    throw new Error(`Немає курсу для конвертації ${sourceCurrency} → ${targetCurrency}`)
  }
  return amountNumber * sourceRate / targetRate
}
