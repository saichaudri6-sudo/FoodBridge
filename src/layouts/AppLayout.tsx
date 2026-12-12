import { useRef, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { ClipboardCheck, LayoutGrid, List, LogOut, Menu, Plus, Search, Store, X } from 'lucide-react'
import type { UserProfile } from '../types/contracts'
import { useSession } from '../pages/auth/session'
import { Button } from '../components/ui'

const navigation = {
  restaurant: [
    ['', 'Overview', LayoutGrid],
    ['/create', 'Create donation', Plus],
    ['/donations', 'My donations', List],
    ['/profile', 'Restaurant profile', Store],
  ],
  ngo: [['', 'Overview', LayoutGrid], ['/discover', 'Discover food', Search], ['/claims', 'My claims', ClipboardCheck]],
} as const

export function AppLayout({ role, children }: { role: UserProfile['role'], children: ReactNode }) {
  const { service, profile } = useSession()
  const [open, setOpen] = useState(false)
  const [logout, setLogout] = useState<'idle' | 'pending' | 'error'>('idle')
  const menu = useRef<HTMLButtonElement>(null)
  const label = role === 'ngo' ? 'NGO' : 'Restaurant'

  async function signOut() {
    if (!service || !profile) return
    setLogout('pending')
    try { await service.logoutUser() }
    catch { setLogout('error') }
  }

  return (
    <div className="workspace">
      <aside onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          setOpen(false)
          menu.current?.focus()
        }
      }}>
        <div className="side-head">
          <Link className="wordmark" to="/">FOOD/BRIDGE</Link>
          <Button ref={menu} className="side-toggle" variant="secondary" aria-expanded={open}
            aria-controls="workspace-menu" onClick={() => setOpen(!open)}>
            {open ? <X aria-hidden /> : <Menu aria-hidden />} Menu
          </Button>
        </div>
        <div id="workspace-menu" data-open={open}>
          <p className="meta">{label} / Workspace</p>
          <nav aria-label={label}>
            {navigation[role].map(([path, text, Icon]) => (
              <NavLink key={text} end to={`/${role}${path}`} onClick={() => setOpen(false)}>
                <Icon size={20} aria-hidden />{text}
              </NavLink>
            ))}
          </nav>
          <div className="side-account">
            {profile && <p><strong>{profile.name}</strong><br />{profile.email}</p>}
            {logout === 'error' && <p role="alert">Sign-out failed. Please try again.</p>}
            <Button variant="secondary" disabled={!profile || logout === 'pending'} onClick={signOut}>
              {logout === 'pending' ? 'Signing out…' : 'Log out'} <LogOut size={18} aria-hidden />
            </Button>
          </div>
        </div>
      </aside>
      <main className="min-w-0 p-gutter">
        <p className="meta mb-stack border-b border-line pb-3">FoodBridge / {label}</p>
        {logout === 'pending' ? <p role="status">Signing out…</p> : children}
      </main>
    </div>
  )
}
