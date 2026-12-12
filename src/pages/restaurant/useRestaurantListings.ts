import { useEffect, useState } from 'react'
import type { FoodListing } from '../../types/contracts'
import { useListingDeadlines } from './useListingDeadlines'
import { useRestaurant } from './adapter'

type LoadState =
  | { status: 'loading' | 'ready' }
  | { status: 'failed', message: string, retry: () => void }

export function useRestaurantListings() {
  const { service, profile } = useRestaurant()
  const [snapshot, setListings] = useState<FoodListing[]>([])
  const listings = useListingDeadlines(snapshot)
  const [load, setLoad] = useState<LoadState>({ status: 'loading' })
  const [warning, setWarning] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    let sequence = 0
    function refresh() {
      const request = ++sequence
      void service.getRestaurantListings()
        .then(items => {
          if (cancelled || request !== sequence) return
          setListings(items.filter(item => item.restaurantId === profile.uid))
          setLoad({ status: 'ready' })
          setWarning(null)
        })
        .catch((err: unknown) => {
          if (cancelled || request !== sequence) return
          const denied = typeof err === 'object' && err !== null &&
            'code' in err && err.code === 'permission-denied'
          setLoad({
            status: 'failed',
            message: denied
              ? 'Permission denied. Check that you are signed in with the correct restaurant account.'
              : 'Check your connection and try again.',
            retry() {
              setLoad({ status: 'loading' })
              refresh()
            },
          })
        })
    }
    refresh()
    let poll: number | undefined
    const stop = service.watchChanges?.(refresh, () => {
      if (cancelled || poll !== undefined) return
      setWarning('Live updates interrupted. Retrying every 30 seconds.')
      poll = window.setInterval(() => { if (!document.hidden) refresh() }, 30000)
    })
    window.addEventListener('focus', refresh)
    return () => {
      stop?.()
      window.clearInterval(poll)
      window.removeEventListener('focus', refresh)
      cancelled = true
    }
  }, [service, profile.uid])

  return { service, profile, listings, setListings, load, warning }
}
