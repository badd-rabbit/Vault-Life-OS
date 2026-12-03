import type { ReactNode } from 'react'

export type WidgetState = 'loading' | 'empty' | 'error' | 'ready'

interface DashboardWidgetProps {
  title: string
  description?: string
  state: WidgetState
  loadingLabel?: string
  emptyMessage?: string
  errorMessage?: string
  onRetry?: () => void
  children?: ReactNode
}

export function DashboardWidget({
  title,
  description,
  state,
  loadingLabel = 'Loading widget',
  emptyMessage = 'No data available yet.',
  errorMessage = 'Unable to load this widget.',
  onRetry,
  children
}: DashboardWidgetProps): JSX.Element {
  return (
    <section
      className={`rounded-2xl bg-surface-card border border-border-subtle p-4 flex flex-col ${state === 'empty' ? 'min-h-0' : 'min-h-44'}`}
      aria-labelledby={`widget-${slugify(title)}`}
    >
      <div className="mb-3">
        <h2 id={`widget-${slugify(title)}`} className="text-base font-semibold text-text-primary">
          {title}
        </h2>
        {description && <p className="text-sm text-text-secondary mt-1">{description}</p>}
      </div>

      <div className="flex-1">
        {state === 'loading' && (
          <div role="status" aria-live="polite" className="space-y-2">
            <p className="text-sm text-text-secondary">{loadingLabel}</p>
            <div className="h-3 w-3/4 rounded bg-surface-elevated animate-pulse" aria-hidden="true" />
            <div className="h-3 w-1/2 rounded bg-surface-elevated animate-pulse" aria-hidden="true" />
          </div>
        )}

        {state === 'empty' && <p className="text-sm text-text-secondary">{emptyMessage}</p>}

        {state === 'error' && (
          <div className="space-y-3" role="alert">
            <p className="text-sm text-status-danger">{errorMessage}</p>
            {onRetry && (
              <button
                type="button"
                className="rounded-lg border border-border-subtle px-3 py-1.5 text-sm text-text-primary"
                onClick={onRetry}
              >
                Retry
              </button>
            )}
          </div>
        )}

        {state === 'ready' && children}
      </div>
    </section>
  )
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}
