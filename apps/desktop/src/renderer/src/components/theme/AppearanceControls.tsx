import type { ReactNode } from 'react'
import { ACCENT_PRESETS, FONT_SIZE_PRESETS, type AccentPresetId, type FontSizePresetId } from '../../lib/appearance'
import { THEME_MODES, type ThemeMode } from '../../lib/theme'
import { useAppearance } from '../../lib/use-appearance'
import { useTheme } from '../../lib/use-theme'

const MODE_LABELS: Record<ThemeMode, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System'
}

function OptionButton({
  selected,
  onClick,
  children,
  ariaLabel
}: {
  selected: boolean
  onClick: () => void
  children: ReactNode
  ariaLabel?: string
}): JSX.Element {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={ariaLabel}
      className={`rounded-lg border px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
        selected
          ? 'bg-accent-primary text-accent-contrast border-accent-primary'
          : 'bg-surface-elevated text-text-primary border-border-subtle hover:bg-surface-bg'
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

export function AppearanceControls(): JSX.Element {
  const { mode, setMode } = useTheme()
  const { accent, fontSize, setAccent, setFontSize } = useAppearance()

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <div className="text-sm font-medium text-text-primary mb-2" id="theme-mode-label">
          Theme mode
        </div>
        <p className="text-xs text-text-muted mb-3">Choose light, dark, or follow your system setting.</p>
        <div role="radiogroup" aria-labelledby="theme-mode-label" className="flex flex-wrap gap-2">
          {THEME_MODES.map((value) => (
            <OptionButton key={value} selected={mode === value} onClick={() => setMode(value)}>
              {MODE_LABELS[value]}
            </OptionButton>
          ))}
        </div>
      </div>

      <div>
        <div className="text-sm font-medium text-text-primary mb-2" id="accent-preset-label">
          Accent color
        </div>
        <p className="text-xs text-text-muted mb-3">Bounded presets only. Changes apply immediately.</p>
        <div role="radiogroup" aria-labelledby="accent-preset-label" className="flex flex-wrap gap-2">
          {ACCENT_PRESETS.map((preset) => {
            const selected = accent === preset.id
            return (
              <OptionButton
                key={preset.id}
                selected={selected}
                onClick={() => setAccent(preset.id as AccentPresetId)}
                ariaLabel={`${preset.label} accent${selected ? ' (selected)' : ''}`}
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 rounded-full border border-black/10"
                    style={{ backgroundColor: preset.light.primary }}
                  />
                  <span>{preset.label}</span>
                </span>
              </OptionButton>
            )
          })}
        </div>
      </div>

      <div>
        <div className="text-sm font-medium text-text-primary mb-2" id="font-size-label">
          Font size
        </div>
        <p className="text-xs text-text-muted mb-3">Bounded presets only. Uses root scaling for readability.</p>
        <div role="radiogroup" aria-labelledby="font-size-label" className="flex flex-wrap gap-2">
          {FONT_SIZE_PRESETS.map((preset) => (
            <OptionButton
              key={preset.id}
              selected={fontSize === preset.id}
              onClick={() => setFontSize(preset.id as FontSizePresetId)}
            >
              {preset.label}
            </OptionButton>
          ))}
        </div>
      </div>
    </div>
  )
}
