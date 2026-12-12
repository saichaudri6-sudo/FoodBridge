import { useEffect, useRef, useState } from 'react'
import { divIcon, map, marker, tileLayer, type LatLng, type Map } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Button } from '../../components/ui'
import type { Point } from './LocationField'

export default function PinMap({ initial, confirm, close }: {
  initial: Point | null
  confirm: (point: Point) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const current = useRef<Map | null>(null)
  const [point, setPoint] = useState(initial)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    const view = map(container.current!, { minZoom: 2, maxZoom: 19 })
    current.current = view
    // The initial India viewport is never used as the registration location.
    if (initial) view.setView([initial.latitude, initial.longitude], 16)
    else view.setView([22, 79], 4)
    tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).on('tileerror', () => setFailed(true)).on('loading', () => setFailed(false)).addTo(view)

    const icon = divIcon({ className: 'location-pin', iconSize: [28, 28], iconAnchor: [14, 28] })
    let pin: ReturnType<typeof marker> | undefined
    function place(position: LatLng) {
      if (!pin) {
        pin = marker(position, { draggable: true, icon, title: 'Selected location', autoPan: true }).addTo(view)
        pin.on('dragend', () => place(pin!.getLatLng()))
      } else pin.setLatLng(position)
      const { lat, lng } = position.wrap()
      setPoint({ latitude: lat, longitude: lng })
    }
    if (initial) place(view.getCenter())
    view.on('click', event => place(event.latlng))
    const resize = new ResizeObserver(() => view.invalidateSize())
    resize.observe(container.current!)
    return () => {
      resize.disconnect()
      view.remove()
      current.current = null
      modal.close()
    }
  }, [initial])

  return (
    <dialog ref={dialog} className="pin-modal" aria-labelledby="pin-title" onCancel={close}>
      <h2 className="meta" id="pin-title">Choose on map</h2>
      <p className="my-3 text-sm" role="status">
        {point ? 'Pin placed. Drag it or select another spot to adjust.' : 'Select a spot on the map. You can also pan with the arrow keys and use the map center.'}
      </p>
      <div className="pin-frame">
        <div ref={container} role="region" aria-label="Organization location map" />
      </div>
      {failed && <p role="alert">Some map tiles could not load. Check your connection or use current location.</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => current.current?.fire('click', { latlng: current.current.getCenter() })}>
          Use map center
        </Button>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <Button disabled={!point} onClick={() => point && confirm(point)}>Confirm pin</Button>
      </div>
    </dialog>
  )
}
