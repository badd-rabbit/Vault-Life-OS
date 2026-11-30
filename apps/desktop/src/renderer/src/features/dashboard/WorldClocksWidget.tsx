import { useEffect, useState } from 'react'

const CLOCKS: Array<{ label: string; timeZone: string }> = [
  { label: 'Local', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
  { label: 'UTC', timeZone: 'UTC' },
  { label: 'New York', timeZone: 'America/New_York' },
  { label: 'London', timeZone: 'Europe/London' },
  { label: 'Tokyo', timeZone: 'Asia/Tokyo' }
]

function formatTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone,
    hour12: false
  }).format(now)
}

export function WorldClocksWidget(): JSX.Element {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <ul className="space-y-2" aria-label="World clocks">
      {CLOCKS.map((clock) => (
        <li key={clock.label} className="flex items-center justify-between gap-3 text-sm">
          <span className="text-text-secondary">{clock.label}</span>
          <span className="font-medium text-text-primary tabular-nums">{formatTime(now, clock.timeZone)}</span>
        </li>
      ))}
    </ul>
  )
}
