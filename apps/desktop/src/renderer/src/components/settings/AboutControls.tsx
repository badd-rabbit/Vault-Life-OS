import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ipcClient } from '../../lib/ipc-client'

const DEVELOPER = 'Vault Life OS'
const DESCRIPTION = 'Vault Life OS desktop application'

export function AboutControls(): JSX.Element {
  const [version, setVersion] = useState<string>('…')

  useEffect(() => {
    let cancelled = false
    void ipcClient.app
      .getVersion()
      .then((res) => {
        if (!cancelled) setVersion(res.version)
      })
      .catch(() => {
        if (!cancelled) setVersion('Unavailable')
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="max-w-4xl text-sm">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border-subtle bg-surface-elevated p-4">
          <dt className="text-text-muted text-xs uppercase tracking-wide">Version</dt>
          <dd className="text-text-primary mt-1 font-medium">{version}</dd>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface-elevated p-4">
          <dt className="text-text-muted text-xs uppercase tracking-wide">Developer</dt>
          <dd className="text-text-primary mt-1 font-medium">{DEVELOPER}</dd>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface-elevated p-4">
          <dt className="text-text-muted text-xs uppercase tracking-wide">Description</dt>
          <dd className="text-text-primary mt-1 font-medium">{DESCRIPTION}</dd>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface-elevated p-4">
          <dt className="text-text-muted text-xs uppercase tracking-wide">Case study</dt>
          <dd className="mt-1">
            <Link to="/settings/case-study" className="text-accent-primary hover:underline font-medium">
              Read case study in app
            </Link>
          </dd>
        </div>
      </dl>
      <div className="mt-4">
        <button
          type="button"
          className="rounded-lg border border-border-subtle px-3 py-2 text-sm hover:bg-surface-elevated"
          onClick={() => window.dispatchEvent(new CustomEvent('vlos:start-walkthrough'))}
        >
          Replay walkthrough
        </button>
      </div>
    </div>
  )
}
