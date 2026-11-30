import type { ReactNode } from 'react'

interface PlaceholderScreenProps {
  title: string
  description: string
  children?: ReactNode
}

export function PlaceholderScreen({ title, description, children }: PlaceholderScreenProps): JSX.Element {
  return (
    <section className="rounded-2xl bg-surface-card border border-border-subtle p-6">
      <h2 className="text-xl font-semibold mb-2">{title}</h2>
      <p className="text-sm text-text-secondary">{description}</p>
      {children ? <div className="mt-6">{children}</div> : null}
      <p className="mt-4 text-xs text-text-muted">Planned — not implemented yet. See docs/IMPLEMENTATION_PLAN.md for scope and sequencing.</p>
    </section>
  )
}
