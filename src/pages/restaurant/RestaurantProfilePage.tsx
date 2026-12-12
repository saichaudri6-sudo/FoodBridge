import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import type { UserProfile } from '../../types/contracts'
import { Button, GridContainer, Input, SectionLabel } from '../../components/ui'
import { restaurantMockApi } from './mockRestaurantService'

export function RestaurantProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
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
        setPhone(prof.phone)
        setAddress(prof.address)
        setLatitude(String(prof.latitude))
        setLongitude(String(prof.longitude))
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load profile.'))
      .finally(() => setLoading(false))
  }, [])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setFeedback(null)

    const parsedLat = Number(latitude)
    const parsedLng = Number(longitude)
    if (!name.trim() || !phone.trim() || !address.trim()) {
      setError('Restaurant name, phone, and address are required.')
      return
    }
    if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
      setError('Latitude and longitude must be valid decimal coordinates.')
      return
    }

    setSaving(true)
    try {
      const updated = await restaurantMockApi.updateProfile({
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        latitude: parsedLat,
        longitude: parsedLng,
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <SectionLabel>ACCOUNT &amp; PICKUP DEFAULTS</SectionLabel>
          <h2 className="mt-1 text-xl font-semibold text-forest">Restaurant Profile</h2>
        </div>
        {profile && (
          <span className="meta border border-line bg-surface px-3 py-1 text-xs text-forest">
            STATUS: {profile.verified ? 'VERIFIED' : 'PENDING VERIFICATION'}
          </span>
        )}
      </div>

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

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5 border border-line bg-surface p-6" noValidate>
        <GridContainer className="gap-5">
          <div className="md:col-span-6">
            <label htmlFor="rest-name" className="block text-sm font-semibold text-forest">
              Restaurant Name *
            </label>
            <Input
              id="rest-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full"
              required
            />
          </div>

          <div className="md:col-span-6">
            <label htmlFor="rest-email" className="block text-sm font-semibold text-forest">
              Registered Email (Managed by Auth)
            </label>
            <Input
              id="rest-email"
              value={profile?.email ?? ''}
              disabled
              className="mt-1.5 w-full opacity-70"
            />
          </div>

          <div className="md:col-span-6">
            <label htmlFor="rest-phone" className="block text-sm font-semibold text-forest">
              Dispatch Contact Phone *
            </label>
            <Input
              id="rest-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 w-full"
              required
            />
          </div>

          <div className="md:col-span-6">
            <label htmlFor="rest-address" className="block text-sm font-semibold text-forest">
              Default Pickup Address *
            </label>
            <Input
              id="rest-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1.5 w-full"
              required
            />
          </div>

          <div className="md:col-span-6">
            <label htmlFor="rest-lat" className="block text-sm font-semibold text-forest">
              Default Latitude *
            </label>
            <Input
              id="rest-lat"
              type="number"
              step="any"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              className="mt-1.5 w-full"
              required
            />
          </div>

          <div className="md:col-span-6">
            <label htmlFor="rest-lng" className="block text-sm font-semibold text-forest">
              Default Longitude *
            </label>
            <Input
              id="rest-lng"
              type="number"
              step="any"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              className="mt-1.5 w-full"
              required
            />
          </div>
        </GridContainer>

        <div className="flex justify-end pt-2">
          <Button type="submit" variant="primary" disabled={saving} className="min-h-11 px-5 py-2 text-sm">
            {saving ? 'Saving...' : 'Save Profile'}
          </Button>
        </div>
      </form>
    </div>
  )
}