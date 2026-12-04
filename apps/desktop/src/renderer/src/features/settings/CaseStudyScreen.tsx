import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SafeMarkdown } from '../../components/SafeMarkdown'
import caseStudyMarkdown from '../../content/vault-life-os-case-study.md?raw'

export function CaseStudyScreen(): JSX.Element {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/settings"
          className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-primary hover:bg-surface-elevated"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Settings
        </Link>
      </div>

      <div className="rounded-2xl border border-border-subtle bg-surface-card p-6 shadow-sm">
        <SafeMarkdown
          markdown={caseStudyMarkdown}
          className="case-study-markdown text-text-primary"
        />
      </div>
    </div>
  )
}
