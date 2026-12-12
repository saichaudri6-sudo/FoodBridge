import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import type { UserProfile } from '../../types/contracts'
import { Button, Input, SectionLabel } from '../../components/ui'
import { LocationField, type Point } from '../auth/LocationField'
import { restaurantMockApi } from './mockRestaurantService'

const PhoneField = lazy(() => import('../auth/PhoneField'))

export function RestaurantProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [location, setLocation] = useState<Point | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  useEffect(() => {
    void restaurantMockApi
      .getProfile()
      .then((prof) => {
        setProfile(prof)
        setName(prof.name)
        setAddress(prof.address)
        setLocation({ latitude: prof.latitude, longitude: prof.longitude })
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load profile.'))
      .finally(() => setLoading(false))
  }, [])

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setFeedback(null)

    const phone = String(new FormData(e.currentTarget).get('phone') ?? '')
    if (!phone) {
      e.currentTarget.querySelector<HTMLInputElement>('#phone')?.reportValidity()
    }
    if (!name.trim() || !phone.trim() || !address.trim()) {
      setError('Restaurant name, phone, and address are required.')
      return
    }
    if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
      setError('Select a valid pickup location.')
      return
    }

    setSaving(true)
    try {
      const updated = await restaurantMockApi.updateProfile({
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        ...location,
      })
      setProfile(updated)
      setFeedback('Restaurant profile and default pickup address saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div role="status" className="border border-line bg-surface p-8 text-sm text-herb">
        Loading restaurant profile...
      </div>
    )
  }

  return (
    <div className="space-y-stack">
      <header className="rest-heading">
        <div>
          <SectionLabel>Account / Pickup defaults</SectionLabel>
          <h1>Restaurant profile</h1>
        </div>
        {profile && <span className="meta bg-surface border px-3 py-2">
          {profile.verified ? 'Verified donor' : 'Pending verification'}
        </span>}
      </header>

      {error && (
        <div role="alert" className="flex items-center gap-2 border border-red-700 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div role="status" className="flex items-center gap-2 border border-forest bg-surface p-4 text-sm text-forest">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <form className="rest-form" onSubmit={handleSubmit} noValidate>
        <h2>01 / Contact details</h2>
        <div className="rest-pair">
          <label>Restaurant name *
            <Input id="rest-name" value={name} onChange={e => setName(e.target.value)} required />
          </label>
          <label>Registered email
            <Input id="rest-email" value={profile?.email ?? ''} disabled className="opacity-70" />
          </label>
          <Suspense fallback={<p role="status">Loading phone field…</p>}>
            <PhoneField initialValue={profile?.phone} />
          </Suspense>
        </div>
        <h2>02 / Default pickup</h2>
        <label>Pickup address *
          <Input id="rest-address" value={address} onChange={e => setAddress(e.target.value)} required />
        </label>
        <LocationField value={location} onChange={setLocation} />
        <div className="rest-actions">
          <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</Button>
        </div>
      </form>
    </div>
  )
}
