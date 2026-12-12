import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, HandHeart, Utensils } from 'lucide-react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { Button, Input, SectionLabel } from '../../components/ui'
import type { UserProfile } from '../../types/contracts'
import { useSession } from './session'
import { LocationField, type Point } from './LocationField'

const PhoneField = lazy(() => import('./PhoneField'))

type Role = UserProfile['role']

// Display only known public messages. Never echo raw SDK errors or account identifiers.
function accountError(failure: unknown, fallback: string) {
  if (!(failure instanceof Error)) return fallback
  switch (failure.message) {
    case 'Permission denied while accessing your user profile.':
      return 'Profile access was denied. Ask the FoodBridge team to check database permissions.'
    case 'Network error while contacting authentication service.':
      return 'Unable to reach sign-in services. Check your connection and try again.'
    case 'Invalid email or password.':
    case 'Too many attempts. Please wait a moment and try again.':
    case 'Password is too weak. Choose a stronger password.':
    case 'Database service is temporarily unavailable. Please try again.':
      return failure.message
    default:
      return fallback
  }
}

function AccountForm({ role }: { role?: Role }) {
  const { service } = useSession()
  const [address, setAddress] = useState('')
  const [location, setLocation] = useState<Point | null>(null)
  const [show, setShow] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const data = new FormData(event.currentTarget)
    const field = (key: string) => String(data.get(key) ?? '').trim()
    if (role && !field('phone')) {
      setError('Enter a valid phone number.')
      return
    }
    if (role && !location) {
      setError('Confirm your location before creating an account.')
      event.currentTarget.querySelector<HTMLButtonElement>('#detect-location')?.focus()
      return
    }
    if (!service) {
      setError(role ? 'Registration is unavailable. No account was created.' : 'Sign-in is unavailable. Please try again later.')
      return
    }
    const email = field('email')
    const password = String(data.get('password'))
    setError('')
    setPending(true)
    try {
      if (role && location) {
        await service.registerUser({
          name: field('name'), email, role, phone: field('phone'), address: field('address'),
          ...location,
          capacity: role === 'ngo' ? Number(field('capacity')) : null,
          serviceArea: role === 'ngo' ? Number(field('serviceArea')) : null,
        }, password)
      } else {
        await service.loginUser(email, password)
      }
      // Only the observed session and matching profile can authorize a redirect.
    } catch (failure) {
      setPending(false)
      const fallback = role ? 'Registration failed. Check your details and try again.' : 'Unable to sign in. Check your email and password and try again.'
      setError(accountError(failure, fallback))
    }
  }

  return (
    <form className="account-form" onSubmit={submit} aria-busy={pending} method="post">
      <fieldset disabled={pending}>
        {role && <>
          <label>{role === 'ngo' ? 'NGO' : 'Restaurant'} name
            <Input name="name" autoComplete="organization" required pattern=".*\S.*" />
          </label>
          <Suspense fallback={<p role="status">Loading phone field…</p>}><PhoneField /></Suspense>
        </>}
        <label>Email address
          <Input name="email" type="email" required autoComplete={role ? 'email' : 'username'} placeholder="name@organization.org" />
        </label>
        <div>
          <label htmlFor="password">Password</label>
          <div className="password-control">
            <Input id="password" name="password" required type={show ? 'text' : 'password'}
              minLength={role ? 8 : undefined} autoComplete={role ? 'new-password' : 'current-password'}
              placeholder={role ? 'At least 8 characters' : 'Enter your password'} />
            <Button variant="secondary" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
              {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
            </Button>
          </div>
        </div>
        {role && <>
          <label className="wide">{role === 'restaurant' ? 'Pickup address' : 'Organization address'}
            <Input name="address" value={address} onChange={event => {
              setAddress(event.target.value)
              setLocation(null)
            }} autoComplete="street-address" required pattern=".*\S.*" />
          </label>
          <LocationField key={address} value={location} onChange={point => { setLocation(point); setError('') }} />
          {role === 'ngo' && <>
            <label>Capacity (servings per pickup)<Input type="number" name="capacity" min="1" required /></label>
            <label>Service radius (km)<Input type="number" name="serviceArea" min="0.01" step="any" required /></label>
          </>}
        </>}
      </fieldset>
      {error ? <p className="service-note" role="alert">{error}</p> :
        !service && <p className="service-note" role="status">{role ? 'Registration' : 'Sign-in'} is currently unavailable. Your account details won’t be submitted.</p>}
      {pending && <p role="status">Waiting for your session…</p>}
      <Button className="submit" type="submit" disabled={pending}>
        {pending ? 'Checking account…' : role ? 'Create account' : 'Sign in'} <ArrowRight aria-hidden />
      </Button>
    </form>
  )
}

export function Login() {
  const { profile } = useSession()
  if (profile) return <Navigate to={`/${profile.role}`} replace />
  return (
    <main className="login-page">
      <div className="auth-poster">
        <Link className="wordmark" to="/">FOOD/BRIDGE</Link>
        <p className="account-type">Good.<br /><span>Food.</span><br />For all.</p>
        <div className="meta flex justify-between"><span>Food redistribution</span><span>India / 2026</span></div>
      </div>
      <section className="login-panel">
        <Link className="quiet-link" to="/"><ArrowLeft size={18} aria-hidden />Back to home</Link>
        <div>
          <h1 className="account-type">Welcome<br />back</h1>
          <AccountForm />
          <p>New to FoodBridge? <Link className="quiet-link" to="/register">Register</Link></p>
        </div>
      </section>
    </main>
  )
}

const roles = [
  ['restaurant', 'Restaurant', 'Donate surplus food.', Utensils],
  ['ngo', 'NGO', 'Discover and collect food.', HandHeart],
] as const

export function Register() {
  const { profile } = useSession()
  const [params, setParams] = useSearchParams()
  const role = roles.find(([key]) => key === params.get('role'))?.[0]
  const details = !!role && params.get('step') === 'details'
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [details])
  if (profile) return <Navigate to={`/${profile.role}`} replace />
  return (
    <main className="register-page">
      <header>
        <Link className="wordmark" to="/">FOOD/BRIDGE</Link>
        <Link className="quiet-link" to="/login">Sign in <ArrowRight size={18} aria-hidden /></Link>
      </header>
      <div className={details ? 'register-body details' : 'register-body'}>
        <div className="step-row">
          <SectionLabel>{details ? '02 / 02' : '01 / 02'} — {details ? (role === 'ngo' ? 'NGO' : 'Restaurant') : 'Registration'}</SectionLabel>
          {details && <Link className="quiet-link" to={`/register?role=${role}`}><ArrowLeft size={18} aria-hidden />Change role</Link>}
        </div>
        {details ? <>
          <h1 ref={heading} tabIndex={-1} className="account-type">Account details</h1>
          <AccountForm key={role} role={role} />
        </> : <>
          <h1 ref={heading} tabIndex={-1} className="account-type">Choose your role</h1>
          <fieldset className="role-options">
            <legend className="sr-only">Choose your role</legend>
            {roles.map(([key, title, description, Icon]) => (
              <label key={key}>
                <input className="sr-only" name="role" type="radio" value={key} checked={role === key}
                  onChange={() => setParams({ role: key }, { replace: true })} />
                <span className="flex justify-between"><Icon size={38} aria-hidden /><span className="choice-mark">{role === key && <Check aria-hidden />}</span></span>
                <strong className="account-type">{title}</strong>
                <span>{description}</span>
                <ArrowRight className="choice-arrow" aria-hidden />
              </label>
            ))}
          </fieldset>
          <div className="step-row">
            <Link to="/" className="quiet-link"><ArrowLeft size={18} aria-hidden />Back to home</Link>
            <Button disabled={!role} onClick={() => role && setParams({ role, step: 'details' })}>Continue <ArrowRight aria-hidden /></Button>
          </div>
        </>}
      </div>
    </main>
  )
}
