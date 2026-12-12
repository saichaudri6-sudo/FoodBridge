import { Input, SectionLabel } from '../../components/ui'
import { useSession } from '../auth/session'

export function RestaurantProfilePage() {
  const { profile } = useSession()
  if (!profile) return null
  return (
    <div className="restaurant space-y-stack">
      <header className="rest-heading">
        <div>
          <SectionLabel>Account / Pickup defaults</SectionLabel>
          <h1>Restaurant profile</h1>
        </div>
        <span className="meta bg-surface border px-3 py-2">
          {profile.verified ? 'Verified donor' : 'Pending verification'}
        </span>
      </header>
      <p className="service-note">Profile editing is currently unavailable.</p>
      <div className="rest-form">
        <h2>01 / Contact details</h2>
        <div className="rest-pair">
          <label>Restaurant name<Input value={profile.name} readOnly /></label>
          <label>Registered email<Input value={profile.email} readOnly /></label>
          <label>Phone<Input value={profile.phone} readOnly /></label>
        </div>
        <h2>02 / Default pickup</h2>
        <label>Pickup address<Input value={profile.address} readOnly /></label>
      </div>
    </div>
  )
}
