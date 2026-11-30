export interface FolderColorPreset {
  token: string
  label: string
  className: string
}

export const FOLDER_COLOR_PRESETS: FolderColorPreset[] = [
  { token: 'slate', label: 'Slate', className: 'bg-slate-400' },
  { token: 'blue', label: 'Blue', className: 'bg-blue-400' },
  { token: 'green', label: 'Green', className: 'bg-emerald-400' },
  { token: 'amber', label: 'Amber', className: 'bg-amber-400' },
  { token: 'rose', label: 'Rose', className: 'bg-rose-400' },
  { token: 'violet', label: 'Violet', className: 'bg-violet-400' }
]

const TOKENS = new Set(FOLDER_COLOR_PRESETS.map((p) => p.token))

export function isFolderColorToken(value: string | null | undefined): value is string {
  return typeof value === 'string' && TOKENS.has(value)
}

export function folderColorClass(token: string | null | undefined): string {
  const preset = FOLDER_COLOR_PRESETS.find((p) => p.token === token)
  return preset?.className ?? 'bg-surface-elevated border border-border-subtle'
}