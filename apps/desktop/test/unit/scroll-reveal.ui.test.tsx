import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ScrollReveal } from '../../src/renderer/src/components/ui/ScrollReveal'

describe('ScrollReveal', () => {
  it('renders children visible when window is unavailable (static/node-safe fallback)', () => {
    const html = renderToStaticMarkup(
      <ScrollReveal>
        <div>Dashboard section</div>
      </ScrollReveal>
    )
    expect(html).toContain('Dashboard section')
    expect(html).toContain('data-scroll-reveal')
  })
})
