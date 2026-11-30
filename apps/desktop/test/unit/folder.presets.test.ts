import { describe, expect, it } from 'vitest'
import { FOLDER_COLOR_PRESETS, isFolderColorToken } from '../../src/renderer/src/features/folders/folder-presets'

describe('folder color presets (P4-T2)', () => {
  it('exposes bounded preset tokens with labels', () => {
    expect(FOLDER_COLOR_PRESETS.length).toBeGreaterThan(0)
    for (const preset of FOLDER_COLOR_PRESETS) {
      expect(preset.token).toMatch(/^[a-z0-9_-]{1,24}$/)
      expect(preset.label.length).toBeGreaterThan(0)
    }
  })

  it('recognizes only preset tokens', () => {
    expect(isFolderColorToken('slate')).toBe(true)
    expect(isFolderColorToken('not-a-preset')).toBe(false)
  })
})