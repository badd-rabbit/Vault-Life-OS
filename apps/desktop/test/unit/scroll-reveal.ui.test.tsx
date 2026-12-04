import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { ScrollReveal } from '../../src/renderer/src/components/ui/ScrollReveal'

const originalWindow = globalThis.window
const originalIntersectionObserver = globalThis.IntersectionObserver

afterEach(() => {
  if (originalWindow === undefined) {
    // @ts-expect-error - cleaning test-only global
    delete globalThis.window
  } else {
    globalThis.window = originalWindow
  }
  if (originalIntersectionObserver === undefined) {
    // @ts-expect-error - cleaning test-only global
    delete globalThis.IntersectionObserver
  } else {
    globalThis.IntersectionObserver = originalIntersectionObserver
  }
})

describe('ScrollReveal', () => {
  it('renders children visible when window is unavailable (static/node-safe fallback)', () => {
    // @ts-expect-error - simulate node/SSR
    delete globalThis.window
    // @ts-expect-error - simulate node/SSR
    delete globalThis.IntersectionObserver

    const html = renderToStaticMarkup(
      <ScrollReveal>
        <div>Dashboard section</div>
      </ScrollReveal>
    )

    expect(html).toContain('Dashboard section')
    expect(html).toContain('data-scroll-reveal="revealed"')
    expect(html).toContain('opacity:1')
    expect(html).not.toContain('opacity:0')
  })

  it('renders visible when prefers-reduced-motion is enabled', () => {
    globalThis.window = {
      matchMedia: (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' })
    } as unknown as Window & typeof globalThis
    globalThis.IntersectionObserver = class {} as unknown as typeof IntersectionObserver

    const html = renderToStaticMarkup(
      <ScrollReveal>
        <div>Reduced motion section</div>
      </ScrollReveal>
    )

    expect(html).toContain('data-scroll-reveal="revealed"')
    expect(html).toContain('opacity:1')
    expect(html).not.toContain('opacity:0')
  })

  it('renders visible when IntersectionObserver is unavailable', () => {
    globalThis.window = {
      matchMedia: () => ({ matches: false })
    } as unknown as Window & typeof globalThis
    // @ts-expect-error - simulate missing API
    delete globalThis.IntersectionObserver

    const html = renderToStaticMarkup(
      <ScrollReveal>
        <div>No observer section</div>
      </ScrollReveal>
    )

    expect(html).toContain('data-scroll-reveal="revealed"')
    expect(html).toContain('opacity:1')
    expect(html).not.toContain('opacity:0')
  })
})
