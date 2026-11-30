import { useEffect, useRef, useState } from 'react'
export function useTimer(runningTimer) {
  const [now, setNow] = useState(Date.now())
  const originalTitle = useRef(document.title)
  useEffect(() => {
    if (!runningTimer || runningTimer.pausedAt) return undefined
    const timerId = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timerId)
  }, [runningTimer])

  const elapsed = runningTimer
    ? Math.max(0, (runningTimer.pausedAt ? new Date(runningTimer.pausedAt).getTime() : now)
      - new Date(runningTimer.startedAt).getTime() - (Number(runningTimer.pausedMs) || 0))
    : 0

  useEffect(() => {
    if (runningTimer && !runningTimer.pausedAt) {
      const seconds = Math.floor(elapsed / 1000)
      const time = `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
      document.title = `● ${time} · ФОПілот`
    } else document.title = originalTitle.current
  }, [runningTimer, elapsed])
  useEffect(() => () => { document.title = originalTitle.current }, [])

  return elapsed
}
