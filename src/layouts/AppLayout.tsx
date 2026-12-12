import { Link, Outlet } from 'react-router-dom'

export function AppLayout() {
  return (
    <div className="mx-auto max-w-4xl px-gutter py-6">
      <header className="flex items-center justify-between border-b border-line">
        <Link to="/" className="inline-flex min-h-12 items-center font-display text-xl font-black tracking-tight">
          FOOD/BRIDGE
        </Link>
      </header>
      <main className="py-10 sm:py-20">
        <Outlet />
      </main>
    </div>
  )
}
