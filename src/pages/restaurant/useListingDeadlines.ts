import { useEffect, useState } from 'react'
import type { FoodListing } from '../../types/contracts'
import { deadline } from '../../utils/listingValidation'

// Derive availability between snapshots without writing status back to the service.
export function useListingDeadlines(items: FoodListing[]) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const update = () => setNow(Date.now())
    const next = items.filter(item => (item.status === 'available' || item.status === 'claimed'))
      .map(deadline).filter(time => time > now)
      .reduce((earliest, time) => Math.min(earliest, time), Infinity)
    const timer = Number.isFinite(next)
      ? window.setTimeout(update, Math.max(1, Math.min(next - Date.now(), 60_000)))
      : undefined
    window.addEventListener('focus', update)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', update)
    }
  }, [items, now])
  return items.map(item => (item.status === 'available' || item.status === 'claimed') && !(deadline(item) > now)
    ? { ...item, status: 'expired' as const }
    : item)
}
