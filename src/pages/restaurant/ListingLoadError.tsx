import { Button } from '../../components/ui'

export function ListingLoadError({ message, retry }: { message: string, retry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-4 border border-line bg-surface p-6 text-sm text-ink">
      <div>
        <strong>Could not load donations.</strong>
        <p className="mt-1 text-muted">{message}</p>
      </div>
      <Button onClick={retry}>Retry</Button>
    </div>
  )
}
