import { useId, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ipcClient } from '../../lib/ipc-client'
import type { GeneratorPrefillState } from '../locker/generator-prefill'
import { getPasswordStrength } from './password-strength'

function cleanErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
}

export function PasswordGeneratorScreen(): JSX.Element {
  const navigate = useNavigate()
  const lengthId = useId()
  const lengthSliderId = useId()
  const outputId = useId()
  const statusId = useId()
  const [length, setLength] = useState(16)
  const [uppercase, setUppercase] = useState(true)
  const [lowercase, setLowercase] = useState(true)
  const [numbers, setNumbers] = useState(true)
  const [symbols, setSymbols] = useState(true)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isCopying, setIsCopying] = useState(false)

  const impossibleConfig = useMemo(
    () => !uppercase && !lowercase && !numbers && !symbols,
    [uppercase, lowercase, numbers, symbols]
  )

  const validationMessage = impossibleConfig ? 'Select at least one character set.' : null
  const strength = useMemo(() => (password ? getPasswordStrength(password) : null), [password])

  function clampLength(value: number): number {
    if (Number.isNaN(value)) return 16
    return Math.min(128, Math.max(8, Math.round(value)))
  }

  async function handleGenerate(): Promise<void> {
    if (impossibleConfig || isGenerating) return
    setError(null)
    setCopyFeedback(null)
    setIsGenerating(true)
    try {
      const res = await ipcClient.generator.generate({
        length,
        uppercase,
        lowercase,
        numbers,
        symbols
      })
      setPassword(res.password)
    } catch (e) {
      setError(cleanErrorMessage(e))
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleCopy(): Promise<void> {
    if (!password || isCopying) return
    setError(null)
    setCopyFeedback(null)
    setIsCopying(true)
    try {
      await ipcClient.generator.copy(password)
      setCopyFeedback('Copied to clipboard. It will clear automatically.')
    } catch (e) {
      setError(cleanErrorMessage(e))
    } finally {
      setIsCopying(false)
    }
  }

  function handleUseInNewCredential(): void {
    if (!password) return
    const state: GeneratorPrefillState = {
      prefillGeneratedPassword: password,
      prefillCredentialType: 'password_login'
    }
    navigate('/locker', { state })
  }

  const generateLabel = isGenerating ? 'Generating...' : password ? 'Regenerate' : 'Generate password'

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-text-primary">Generate password</h1>
        <p className="text-sm text-text-secondary mt-1">
          Create strong passwords with configurable rules. Generated locally using cryptographically secure randomness.
        </p>
      </header>

      <section className="rounded-2xl bg-surface-card border border-border-subtle p-6 max-w-2xl space-y-6">
        <div>
          <label htmlFor={lengthId} className="block text-sm font-medium text-text-primary mb-2">
            Password length
          </label>
          <p className="text-xs text-text-muted mb-3">Choose a length between 8 and 128 characters.</p>
          <div className="flex items-center gap-4">
            <input
              id={lengthSliderId}
              type="range"
              min={8}
              max={128}
              value={length}
              onChange={(e) => setLength(clampLength(Number(e.target.value)))}
              className="w-full"
              aria-label="Password length slider"
              aria-describedby={lengthId}
            />
            <input
              id={lengthId}
              type="number"
              min={8}
              max={128}
              value={length}
              onChange={(e) => setLength(clampLength(Number(e.target.value)))}
              className="w-24 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
              inputMode="numeric"
            />
          </div>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-text-primary mb-1">Character sets</legend>
          <p className="text-xs text-text-muted">Select at least one character set.</p>

          <label className="flex items-center gap-3 text-sm text-text-primary">
            <input
              type="checkbox"
              checked={uppercase}
              onChange={(e) => setUppercase(e.target.checked)}
              aria-describedby={validationMessage ? statusId : undefined}
            />
            <span>Uppercase letters (A-Z)</span>
          </label>

          <label className="flex items-center gap-3 text-sm text-text-primary">
            <input
              type="checkbox"
              checked={lowercase}
              onChange={(e) => setLowercase(e.target.checked)}
              aria-describedby={validationMessage ? statusId : undefined}
            />
            <span>Lowercase letters (a-z)</span>
          </label>

          <label className="flex items-center gap-3 text-sm text-text-primary">
            <input
              type="checkbox"
              checked={numbers}
              onChange={(e) => setNumbers(e.target.checked)}
              aria-describedby={validationMessage ? statusId : undefined}
            />
            <span>Numbers (0-9)</span>
          </label>

          <label className="flex items-center gap-3 text-sm text-text-primary">
            <input
              type="checkbox"
              checked={symbols}
              onChange={(e) => setSymbols(e.target.checked)}
              aria-describedby={validationMessage ? statusId : undefined}
            />
            <span>Symbols (!@#$%...)</span>
          </label>
        </fieldset>

        <div id={statusId} aria-live="polite" className="min-h-5 space-y-1">
          {validationMessage && (
            <p className="text-sm text-status-danger" role="status">
              {validationMessage}
            </p>
          )}
          {error && !validationMessage && (
            <p className="text-sm text-status-danger" role="alert">
              {error}
            </p>
          )}
          {copyFeedback && !validationMessage && !error && (
            <p className="text-sm text-text-secondary" role="status">
              {copyFeedback}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => void handleGenerate()}
            disabled={impossibleConfig || isGenerating}
          >
            {generateLabel}
          </button>
          <button
            type="button"
            className="rounded-lg border border-border-subtle px-4 py-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => void handleCopy()}
            disabled={!password || isCopying}
          >
            {isCopying ? 'Copying...' : 'Copy'}
          </button>
          <button
            type="button"
            className="rounded-lg border border-border-subtle px-4 py-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={handleUseInNewCredential}
            disabled={!password}
          >
            Use in new credential
          </button>
        </div>

        <div>
          <label htmlFor={outputId} className="block text-sm font-medium text-text-primary mb-2">
            Generated password
          </label>
          <input
            id={outputId}
            type="text"
            readOnly
            value={password}
            placeholder="Generate a password to see it here"
            className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm font-mono"
            autoComplete="off"
            spellCheck={false}
          />
          <div className="mt-2" aria-live="polite">
            {strength ? (
              <p className="text-sm text-text-secondary">
                Strength: <span className="font-medium text-text-primary">{strength.label}</span>
              </p>
            ) : (
              <p className="text-sm text-text-muted">Strength: No password generated</p>
            )}
          </div>
          <p className="text-xs text-text-muted mt-2">
            Copy uses clipboard auto-clear. Strength is a local heuristic and not a guarantee.
          </p>
        </div>
      </section>
    </div>
  )
}
