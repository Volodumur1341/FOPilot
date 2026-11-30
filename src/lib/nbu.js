const cacheKey = (currency, date) => `nbu:${currency}:${date}`
const dateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

function readCache(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null')
    return typeof saved === 'number' ? { rate: saved, actualDate: null } : saved
  } catch (error) {
    console.error(`Не вдалося прочитати курс ${key}`, error)
    return null
  }
}

function writeCache(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.error(`Не вдалося зберегти курс ${key}`, error)
  }
}

function lastCachedRate(currency) {
  try {
    const prefix = `nbu:${currency}:`
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .sort((a, b) => b.localeCompare(a))
      .map((key) => ({ ...readCache(key), key }))
      .find((entry) => Number.isFinite(Number(entry?.rate)))
  } catch (error) {
    console.error(`Не вдалося знайти кешований курс ${currency}`, error)
    return null
  }
}

async function requestRate(currency, date, signal) {
  const day = dateKey(date).replaceAll('-', '')
  const response = await fetch(
    `https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?valcode=${encodeURIComponent(currency)}&date=${day}&json`,
    { signal },
  )
  if (!response.ok) throw new Error(`НБУ повернув помилку ${response.status}`)
  const data = await response.json()
  const rate = Number(data?.[0]?.rate)
  return Array.isArray(data) && Number.isFinite(rate) && rate > 0 ? rate : null
}

export async function getRateWithStatus(currency = 'USD', date = new Date(), signal) {
  const requestedDate = date instanceof Date ? new Date(date) : new Date(`${date}T12:00:00`)
  if (currency === 'UAH') return { rate: 1, actualDate: dateKey(requestedDate), stale: false }
  const requestedKey = cacheKey(currency, dateKey(requestedDate))
  const cached = readCache(requestedKey)
  if (cached && Number.isFinite(Number(cached.rate)) && Number(cached.rate) > 0) {
    return { ...cached, rate: Number(cached.rate), stale: false, cached: true }
  }

  let networkError
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const lookupDate = new Date(requestedDate)
    lookupDate.setDate(lookupDate.getDate() - attempt)
    try {
      const rate = await requestRate(currency, lookupDate, signal)
      if (rate !== null) {
        const result = { rate, actualDate: dateKey(lookupDate) }
        writeCache(requestedKey, result)
        if (dateKey(lookupDate) !== dateKey(requestedDate)) {
          writeCache(cacheKey(currency, dateKey(lookupDate)), result)
        }
        return { ...result, stale: false, cached: false }
      }
    } catch (error) {
      if (error.name === 'AbortError') throw error
      networkError = error
      break
    }
  }

  const fallback = lastCachedRate(currency)
  if (fallback) {
    return {
      rate: Number(fallback.rate),
      actualDate: fallback.actualDate || fallback.key.slice(`nbu:${currency}:`.length),
      stale: true,
      cached: true,
      error: networkError?.message || `Курс ${currency} за останні 5 днів відсутній`,
    }
  }
  if (networkError) throw networkError
  throw new Error(`Курс ${currency} за останні 5 днів відсутній, кеш порожній`)
}

export async function getRate(currency = 'USD', date = new Date(), signal) {
  return (await getRateWithStatus(currency, date, signal)).rate
}

export async function fetchCurrencyRate(currency = 'USD', date = new Date(), signal) {
  return getRate(currency, date, signal)
}

export const fetchUsdRate = (date = new Date(), signal) => getRate('USD', date, signal)
