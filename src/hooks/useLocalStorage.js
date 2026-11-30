import { useState } from 'react'

export function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const saved = window.localStorage.getItem(key)
      if (saved) return JSON.parse(saved)

      const next = typeof initialValue === 'function' ? initialValue() : initialValue
      window.localStorage.setItem(key, JSON.stringify(next))
      return next
    } catch (error) {
      console.error(`Не вдалося прочитати ${key} з localStorage`, error)
      return typeof initialValue === 'function' ? initialValue() : initialValue
    }
  })

  const updateValue = (nextValue) => {
    setValue((previous) => {
      const next = typeof nextValue === 'function' ? nextValue(previous) : nextValue
      try {
        window.localStorage.setItem(key, JSON.stringify(next))
      } catch (error) {
        console.error(`Не вдалося зберегти ${key} у localStorage`, error)
      }
      return next
    })
  }

  return [value, updateValue]
}
