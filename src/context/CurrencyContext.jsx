import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { getRateWithStatus } from '../lib/nbu'
import { formatMoney as formatCurrencyAmount } from '../lib/format'
import { convertCurrencyAmount, initialCurrencyRates } from '../lib/currency'

const CurrencyContext = createContext(null)
const displayCurrencies = ['UAH', 'USD', 'EUR']
const rateCurrencies = ['USD', 'EUR', 'GBP']
export function CurrencyProvider({ children }) {
  const [storedCurrency, storeCurrency] = useLocalStorage('fopilot:display-currency', 'USD')
  const [rates, setRates] = useState(initialCurrencyRates)
  const displayCurrency = displayCurrencies.includes(storedCurrency) ? storedCurrency : 'USD'

  const setDisplayCurrency = useCallback((currency) => {
    if (!displayCurrencies.includes(currency)) {
      throw new Error(`Непідтримувана валюта відображення: ${currency}`)
    }
    storeCurrency(currency)
  }, [storeCurrency])

  const refreshRates = useCallback(async (signal) => {
    const date = new Date()
    const results = await Promise.all(rateCurrencies.map(async (currency) => {
      try {
        const result = await getRateWithStatus(currency, date, signal)
        return [currency, result.rate]
      } catch (error) {
        if (error.name !== 'AbortError') console.error(`Не вдалося оновити курс ${currency} для відображення`, error)
        return null
      }
    }))
    const updatedRates = Object.fromEntries(results.filter(Boolean))
    if (Object.keys(updatedRates).length) setRates((current) => ({ ...current, ...updatedRates }))
  }, [])

  useEffect(() => {
    if (storedCurrency !== displayCurrency) storeCurrency(displayCurrency)
  }, [storedCurrency, displayCurrency, storeCurrency])

  useEffect(() => {
    const controller = new AbortController()
    refreshRates(controller.signal)
    return () => controller.abort()
  }, [refreshRates])

  const convertCurrency = useCallback((amount, sourceCurrency, targetCurrency = displayCurrency) => {
    return convertCurrencyAmount(amount, sourceCurrency, targetCurrency, rates)
  }, [displayCurrency, rates])

  const formatDisplayMoney = useCallback((amount, sourceCurrency = 'UAH', options = {}) => (
    formatCurrencyAmount(convertCurrency(amount, sourceCurrency), displayCurrency, options)
  ), [convertCurrency, displayCurrency])

  const formatDisplayTotals = useCallback((items, amountOf) => {
    const total = items.reduce((sum, item) => (
      sum + convertCurrency(amountOf(item), item.currency || 'UAH')
    ), 0)
    return formatCurrencyAmount(total, displayCurrency)
  }, [convertCurrency, displayCurrency])

  const value = useMemo(() => ({
    displayCurrency,
    rates,
    setDisplayCurrency,
    refreshRates,
    convertCurrency,
    formatDisplayMoney,
    formatDisplayTotals,
  }), [displayCurrency, rates, setDisplayCurrency, refreshRates, convertCurrency, formatDisplayMoney, formatDisplayTotals])

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>
}

export function useCurrency() {
  const context = useContext(CurrencyContext)
  if (!context) throw new Error('useCurrency має використовуватися всередині CurrencyProvider')
  return context
}
