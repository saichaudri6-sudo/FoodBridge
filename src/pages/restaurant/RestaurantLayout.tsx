import { Link, Outlet, useLocation } from 'react-router-dom'
import { Plus, LayoutDashboard, ClipboardList, Store } from 'lucide-react'
import { Divider, SectionLabel } from '../../components/ui'

const NAV_ITEMS = [
  { to: '/restaurant', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/restaurant/create', label: 'Post Surplus', icon: Plus, exact: false },
  { to: '/restaurant/donations', label: 'Donations & History', icon: ClipboardList, exact: false },
  { to: '/restaurant/profile', label: 'Restaurant Profile', icon: Store, exact: false },
]

export function RestaurantLayout() {
  const { pathname } = useLocation()

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <SectionLabel>RESTAURANT WORKSPACE</SectionLabel>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-forest sm:text-3xl">
            Surplus Food Redistribution
          </h1>
        </div>

        <nav aria-label="Restaurant sections" className="flex flex-wrap gap-2">
          {NAV_ITEMS.map(({ to, label, icon: Icon, exact }) => {
            const isActive = exact ? pathname === to : pathname.startsWith(to)
            return (
              <Link
                key={to}
                to={to}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center gap-2 border px-3.5 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'border-forest bg-forest text-ivory'
                    : 'border-line bg-surface text-forest hover:border-forest'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </Link>
            )
          })}
        </nav>
      </header>

      <Divider />

      <main className="mt-6">
        <Outlet />
      </main>
    </div>
  )
}