export const formatMoney = (value, currency = 'UAH', options = {}) =>
  new Intl.NumberFormat('uk-UA', {
    style: 'currency',
    currency,
    maximumFractionDigits: options.maximumFractionDigits ?? 0,
    minimumFractionDigits: options.minimumFractionDigits ?? 0,
  }).format(Number(value) || 0)

export const formatNumber = (value, digits = 0) =>
  new Intl.NumberFormat('uk-UA', { maximumFractionDigits: digits }).format(Number(value) || 0)

export const formatCurrencyTotals = (items, amountOf) => {
  const totals = items.reduce((result, item) => {
    const currency = item.currency || 'UAH'
    result[currency] = (result[currency] || 0) + (Number(amountOf(item)) || 0)
    return result
  }, {})
  return Object.entries(totals).map(([currency, amount]) => formatMoney(amount, currency)).join(' · ') || formatMoney(0)
}

export const formatDate = (date, options = {}) => {
  if (!date) return '—'
  return new Intl.DateTimeFormat('uk-UA', {
    day: 'numeric',
    month: options.short ? 'short' : 'long',
    ...(options.year === false ? {} : { year: 'numeric' }),
  }).format(new Date(`${date}`.length === 10 ? `${date}T12:00:00` : date))
}

export const toDateInput = (date = new Date()) => {
  const d = new Date(date)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const formatDuration = (milliseconds) => {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}
