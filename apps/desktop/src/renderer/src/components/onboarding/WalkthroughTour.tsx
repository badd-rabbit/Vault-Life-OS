import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

interface TourStep {
  id: string
  title: string
  description: string
  selector: string
}

const STEPS: TourStep[] = [
  {
    id: 'sidebar',
    title: 'Welcome to Vault Life OS',
    description: 'This quick tour shows you around. Use the sidebar to move between your vault, notes, tools, and settings.',
    selector: '[data-tour="sidebar"]'
  },
  {
    id: 'locker',
    title: 'Locker',
    description: 'Store passwords, secure notes, payment cards, and identities. Sensitive fields stay masked until you re-authenticate.',
    selector: '[data-tour="nav-locker"]'
  },
  {
    id: 'notes',
    title: 'Notes',
    description: 'Keep private notes in one secure place, organized and easy to find.',
    selector: '[data-tour="nav-notes"]'
  },
  {
    id: 'tasks',
    title: 'Tasks',
    description: 'Track to-dos and keep your work organized with task status and due dates.',
    selector: '[data-tour="nav-tasks"]'
  },
  {
    id: 'calendar',
    title: 'Calendar',
    description: 'View tasks and important dates in a calendar layout.',
    selector: '[data-tour="nav-calendar"]'
  },
  {
    id: 'income',
    title: 'Income',
    description: 'Track income records securely in one place.',
    selector: '[data-tour="nav-income"]'
  },
  {
    id: 'folders',
    title: 'Folders',
    description: 'Organize vault items and notes into folders.',
    selector: '[data-tour="nav-folders"]'
  },
  {
    id: 'favorites',
    title: 'Favorites',
    description: 'Quickly access starred items you use often.',
    selector: '[data-tour="nav-favorites"]'
  },
  {
    id: 'generator',
    title: 'Password Generator',
    description: 'Create strong passwords locally and use them when adding new credentials.',
    selector: '[data-tour="nav-generator"]'
  },
  {
    id: 'settings',
    title: 'Settings',
    description: 'Manage account, appearance, security, backups, and data controls from Settings.',
    selector: '[data-tour="nav-settings"]'
  },
  {
    id: 'activity',
    title: 'Activity Log',
    description: 'Review important account and vault activity. Sensitive values are never shown in logs.',
    selector: '[data-tour="nav-activity"]'
  }
]

interface Props {
  open: boolean
  onComplete: () => void | Promise<void>
  onSkip: () => void | Promise<void>
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

export function WalkthroughTour({ open, onComplete, onSkip }: Props): JSX.Element | null {
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)

  const steps = useMemo(() => STEPS, [])
  const step = steps[index]

  const updateRect = useCallback(() => {
    if (!open || !step) return
    const el = document.querySelector(step.selector)
    if (el instanceof HTMLElement) {
      setRect(el.getBoundingClientRect())
    } else {
      setRect(null)
    }
  }, [open, step])

  useEffect(() => {
    if (!open) return
    setIndex(0)
  }, [open])

  useEffect(() => {
    if (!open) return
    updateRect()
    const onResize = () => updateRect()
    const onScroll = () => updateRect()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onScroll, true)
    const t = window.setInterval(updateRect, 250)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
      window.clearInterval(t)
    }
  }, [open, updateRect, index])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') void onSkip()
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(steps.length - 1, i + 1))
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1))
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onSkip, steps.length])

  if (!open || !step) return null

  const padding = 8
  const spotlight = rect
    ? {
        left: clamp(rect.left - padding, 8, window.innerWidth - 16),
        top: clamp(rect.top - padding, 8, window.innerHeight - 16),
        width: clamp(rect.width + padding * 2, 0, window.innerWidth - 16),
        height: clamp(rect.height + padding * 2, 0, window.innerHeight - 16)
      }
    : null

  const tooltipWidth = 340
  const tooltipLeft = spotlight
    ? clamp(spotlight.left + spotlight.width + 16, 16, window.innerWidth - tooltipWidth - 16)
    : clamp(window.innerWidth / 2 - tooltipWidth / 2, 16, window.innerWidth - tooltipWidth - 16)
  const tooltipTop = spotlight
    ? clamp(spotlight.top, 16, window.innerHeight - 220)
    : clamp(window.innerHeight / 2 - 100, 16, window.innerHeight - 220)

  const isLast = index === steps.length - 1

  return createPortal(
    <div className="fixed inset-0 z-[100]">
      <div className="absolute inset-0 bg-black/45" aria-hidden="true" />
      {spotlight && (
        <div
          className="absolute rounded-xl border-2 border-accent-primary shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] transition-all duration-200 motion-reduce:transition-none"
          style={{ left: spotlight.left, top: spotlight.top, width: spotlight.width, height: spotlight.height }}
          aria-hidden="true"
        />
      )}

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Welcome walkthrough"
        className="absolute rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-xl transition-all duration-200 motion-reduce:transition-none"
        style={{ left: tooltipLeft, top: tooltipTop, width: tooltipWidth }}
      >
        <div className="text-xs text-text-muted mb-1">Step {index + 1} of {steps.length}</div>
        <h2 className="text-base font-semibold text-text-primary">{step.title}</h2>
        <p className="text-sm text-text-secondary mt-2">{step.description}</p>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button type="button" className="text-sm text-text-muted hover:text-text-primary" onClick={() => void onSkip()}>
            Skip
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="rounded-lg border border-border-subtle px-3 py-1.5 text-sm disabled:opacity-50"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={index === 0}
            >
              Back
            </button>
            {isLast ? (
              <button
                type="button"
                className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-1.5 text-sm"
                onClick={() => void onComplete()}
              >
                Finish
              </button>
            ) : (
              <button
                type="button"
                className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-1.5 text-sm"
                onClick={() => setIndex((i) => Math.min(steps.length - 1, i + 1))}
              >
                Next
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
