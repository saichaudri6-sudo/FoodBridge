import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'

const sections = {
  Account: { '/login': 'Log in', '/register': 'Register' },
  Restaurant: {
    '/restaurant': 'Dashboard',
    '/restaurant/create': 'Create donation',
    '/restaurant/donations': 'My donations',
  },
  NGO: {
    '/ngo': 'Dashboard',
    '/ngo/discover': 'Discover donations',
    '/ngo/claims': 'My claims',
  },
}

export function Directory() {
  return (
    <>
      <h1 className="text-4xl font-semibold tracking-tight">Page directory</h1>
      <p className="mt-3 text-herb">Public preview only. Accounts and donations are offline.</p>
      <div className="mt-8 divide-y divide-line rounded-panel border border-line bg-surface px-6 shadow-panel">
        {Object.entries(sections).map(([name, links]) => (
          <nav key={name} aria-label={name} className="grid gap-2 py-5 sm:grid-cols-3">
            <h2 className="font-semibold sm:pt-2.5">{name}</h2>
            <div className="sm:col-span-2">
              {Object.entries(links).map(([path, label]) => (
                <Link key={path} to={path} className="group flex min-h-11 items-center justify-between gap-2 text-herb hover:underline">
                  {label}
                  <ArrowUpRight aria-hidden="true" size={18} className="motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
                </Link>
              ))}
            </div>
          </nav>
        ))}
      </div>
    </>
  )
}
