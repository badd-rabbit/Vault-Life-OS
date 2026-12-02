import { useEffect, useState } from 'react'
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
    <div className="space-y-3 max-w-2xl text-sm">
      <dl className="space-y-2">
        <div>
          <dt className="text-text-muted">Version</dt>
          <dd className="text-text-primary">{version}</dd>
        </div>
        <div>
          <dt className="text-text-muted">Developer</dt>
          <dd className="text-text-primary">{DEVELOPER}</dd>
        </div>
        <div>
          <dt className="text-text-muted">Description</dt>
          <dd className="text-text-primary">{DESCRIPTION}</dd>
        </div>
        <div>
          <dt className="text-text-muted">Case study</dt>
          <dd className="text-text-secondary">
            Link unavailable until an approved https case study URL is confirmed (safe external-open policy).
          </dd>
        </div>
      </dl>
    </div>
  )
}
