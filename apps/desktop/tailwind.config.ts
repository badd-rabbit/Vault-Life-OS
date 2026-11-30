import type { Config } from 'tailwindcss'

export default {
  content: ['./src/renderer/index.html', './src/renderer/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          bg: 'var(--surface-bg)',
          card: 'var(--surface-card)',
          elevated: 'var(--surface-elevated)'
        },
        text: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)'
        },
        border: {
          subtle: 'var(--border-subtle)'
        },
        accent: {
          primary: 'var(--accent-primary)',
          hover: 'var(--accent-primary-hover)',
          contrast: 'var(--accent-primary-contrast)'
        },
        status: {
          success: 'var(--status-success)',
          warn: 'var(--status-warn)',
          danger: 'var(--status-danger)'
        },
        focus: {
          ring: 'var(--focus-ring)'
        }
      }
    }
  },
  plugins: []
} satisfies Config
