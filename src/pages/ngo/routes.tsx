function load(view: 'overview' | 'discover' | 'claims') {
  return async () => {
    const { default: NgoPage } = await import('./NgoPage')
    return { element: <NgoPage key={view} view={view} /> }
  }
}

const hydrateFallbackElement = <p role="status">Loading workspace…</p>

export const ngoRoutes = [
  { index: true as const, hydrateFallbackElement, lazy: load('overview') },
  { path: 'discover', hydrateFallbackElement, lazy: load('discover') },
  { path: 'claims', hydrateFallbackElement, lazy: load('claims') },
]
