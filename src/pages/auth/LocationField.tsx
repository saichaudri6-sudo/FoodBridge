import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { LocateFixed, MapPin } from 'lucide-react'
import { Button } from '../../components/ui'
import type { Registration } from '../../services/contracts'

const PinMap = lazy(() => import('./PinMap'))
export type Point = Pick<Registration, 'latitude' | 'longitude'>

export function LocationField({ value, onChange }: { value: Point | null, onChange: (point: Point) => void }) {
  const [busy, setBusy] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)
  const [message, setMessage] = useState('')
  const cancel = useRef<() => void>(() => {})
  useEffect(() => () => cancel.current(), [])

  function save({ latitude, longitude }: Point, source: string) {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      setMessage('Invalid location. Try again or choose a pin on the map.')
      return
    }
    onChange({ latitude, longitude })
    setMapOpen(false)
    setMessage(source + ' Location selected for nearby food matching.')
  }

  function detect() {
    cancel.current()
    if (!window.isSecureContext || !navigator.geolocation) {
      setMessage('Location detection requires browser support and HTTPS or localhost. Choose a pin on the map instead.')
      return
    }

    setBusy(true)
    setMessage('Finding your location… Allow location access if your browser asks.')
    // The browser's position timeout may not include time waiting for permission.
    let active = true
    const timer = window.setTimeout(() => fail(3), 20000)
    function stop() {
      active = false
      window.clearTimeout(timer)
    }
    cancel.current = stop
    function fail(code: number) {
      if (!active) return
      stop()
      setBusy(false)
      const reason = code === 1 ? 'Location permission denied. Allow location access in your browser settings'
        : code === 3 ? 'Location request timed out. Try again' : 'Location unavailable. Check device location settings'
      setMessage(reason + ' or choose a pin on the map.')
    }

    try {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        if (!active) return
        stop()
        setBusy(false)
        save(coords, 'Current location detected.')
      }, error => fail(error.code), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
    } catch { fail(2) }
  }

  return (
    <div className="wide location-field">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" id="detect-location" onClick={detect} disabled={busy}>
          <LocateFixed size={18} aria-hidden />{busy ? 'Locating…' : 'Use my current location'}
        </Button>
        <Button type="button" variant="secondary" aria-haspopup="dialog" onClick={() => {
          cancel.current()
          setBusy(false)
          setMessage('')
          setMapOpen(true)
        }}>
          <MapPin size={18} aria-hidden />Choose on map
        </Button>
      </div>
      <p className="mt-2 text-sm" role="status">
        {message || (value ? 'Location selected for nearby food matching.' : 'Use your location at the organization or select its location on the map.')}
      </p>
      {mapOpen && <Suspense fallback={<p role="status">Loading map…</p>}>
        <PinMap initial={value} close={() => setMapOpen(false)} confirm={point => save(point, 'Map pin confirmed.')} />
      </Suspense>}
    </div>
  )
}
