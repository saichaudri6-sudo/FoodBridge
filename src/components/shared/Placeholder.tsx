import { Link } from 'react-router-dom'

export function Placeholder({ title }: { title: string }) {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="my-4 text-herb">Preview only. This page is under development.</p>
      <Link className="inline-flex min-h-11 items-center underline underline-offset-4" to="/">
        Back to directory
      </Link>
    </>
  )
}
