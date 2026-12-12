import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { useSession } from '../auth/session'
import { connectRestaurant } from './adapter'
import './restaurant.css'

export function RestaurantLayout() {
  const { profile } = useSession()
  const [connection, setConnection] = useState<Awaited<ReturnType<typeof connectRestaurant>>>()
  useEffect(() => {
    if (profile?.role !== 'restaurant') return
    let active = true
    connectRestaurant(profile).then(result => {
      if (active) setConnection(result)
    }).catch(() => {
      if (active) setConnection({ service: null, demo: false })
    })
    return () => { active = false }
  }, [profile])

  if (!connection) return <p role="status">Loading donations…</p>
  if (!connection.service) return <p role="status">The donation service is currently unavailable.</p>
  return (
    <div className="restaurant">
      {connection.demo && <p className="service-note">Development only. Donations are simulated in this tab and reset on reload.</p>}
      <Outlet context={{ profile, service: connection.service }} />
    </div>
  )
}
