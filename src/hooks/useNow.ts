import { useEffect, useState } from 'react'

/** A clock for "2 minutes ago" that moves on by itself */
export function useNow(every = 30_000) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), every)
    return () => window.clearInterval(timer)
  }, [every])
  return now
}
