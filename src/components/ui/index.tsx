import type { ComponentProps, ReactNode } from 'react'
import type { FoodListing } from '../../types/contracts'

export function Button({ variant = 'primary', className = '', ...props }: ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary'
}) {
  return <button type="button" className={`action ${variant} ${className}`} {...props} />
}

export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return <input className={`field ${className}`} {...props} />
}

export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return <select className={`field ${className}`} {...props} />
}

export function Textarea({ className = '', ...props }: ComponentProps<'textarea'>) {
  return <textarea className={`field ${className}`} {...props} />
}

export function StatusBadge({ status }: { status: FoodListing['status'] }) {
  return <span data-status={status} className="meta status-badge inline-block px-2 py-1">{status.replace('_', ' ')}</span>
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="meta">{children}</p>
}

export function GridContainer({ className = '', ...props }: ComponentProps<'div'>) {
  return <div className={`grid grid-cols-1 md:grid-cols-12 ${className}`} {...props} />
}

export function Divider() {
  return <hr className="border-line" />
}
