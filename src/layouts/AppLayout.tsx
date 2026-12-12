import { Sprout } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'

export function AppLayout() {
  return (
    <div className="mx-auto max-w-4xl px-gutter py-6">
      <header>
        <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-xl font-bold tracking-tight">
          <Sprout aria-hidden="true" size={28} />FoodBridge
        </Link>
      </header>
      <main className="py-10 sm:py-20">
        <Outlet />
      </main>
    </div>
  )
}
