import { useEffect, useState } from 'react'
import { getRateWithStatus } from '../lib/nbu'

export function useNbuRate(currency = 'USD', date = new Date(), notify, enabled = true) {
  const [rate, setRate] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!enabled) {
      setRate(null)
      setLoading(false)
      setError('')
      return undefined
    }
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setRate(null)
    getRateWithStatus(currency, date instanceof Date ? date : new Date(`${date}T12:00:00`), controller.signal)
      .then((result) => {
        setRate(result.rate)
        if (result.stale) notify?.(`Курс НБУ недоступний. Використано збережений курс від ${result.actualDate}.`, 'error')
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setError(requestError.message)
          notify?.(`Не вдалося завантажити курс НБУ: ${requestError.message}`, 'error')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [currency, date, notify, enabled])

  return { rate, loading, error }
}
