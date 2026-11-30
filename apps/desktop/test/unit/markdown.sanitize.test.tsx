import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SafeMarkdown } from '../../src/renderer/src/components/SafeMarkdown'

function render(markdown: string): string {
  return renderToStaticMarkup(<SafeMarkdown markdown={markdown} />)
}

describe('SafeMarkdown (D-029 C8-B)', () => {
  it('renders allowed markdown subset', () => {
    const html = render('# Title\n\n**bold** *italic* ~~strike~~\n\n- one\n- two\n\n1. first\n\n> quote\n\n`code`\n\n```js\nconst x = 1\n```\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n[link](https://example.com)')
    expect(html).toContain('<h1>')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('<em>italic</em>')
    expect(html).toContain('<ul>')
    expect(html).toContain('<ol>')
    expect(html).toContain('<blockquote>')
    expect(html).toContain('<code>')
    expect(html).toContain('<table>')
    expect(html).toContain('href="https://example.com"')
  })

  it('blocks raw HTML/script tags', () => {
    const html = render('<script>alert("xss")</script>\n\n<div onclick="evil()">bad</div>')
    expect(html.toLowerCase()).not.toContain('<script')
    expect(html.toLowerCase()).not.toContain('onclick')
    expect(html.toLowerCase()).not.toContain('alert("xss")')
  })

  it('blocks img tags and onerror handlers', () => {
    const html = render('<img src=x onerror=alert(1) />\n\n![](https://evil.example/img.png)')
    expect(html.toLowerCase()).not.toContain('<img')
    expect(html.toLowerCase()).not.toContain('onerror')
  })

  it('blocks javascript: and unsafe data: URLs in links', () => {
    const html = render('[x](javascript:alert(1))\n\n<a href="javascript:alert(1)">x</a>\n\n[data](data:text/html,<script>alert(1)</script>)')
    expect(html.toLowerCase()).not.toContain('javascript:')
    expect(html.toLowerCase()).not.toContain('data:text/html')
  })

  it('blocks iframe/object/embed', () => {
    const html = render('<iframe src="https://evil.example"></iframe>\n\n<object data="x"></object>\n\n<embed src="x" />')
    expect(html.toLowerCase()).not.toContain('<iframe')
    expect(html.toLowerCase()).not.toContain('<object')
    expect(html.toLowerCase()).not.toContain('<embed')
  })

  it('blocks event handler attributes and style injection', () => {
    const html = render('<a href="https://example.com" onclick="evil()" style="color:red">x</a>\n\n<p onmouseover="evil()">hover</p>')
    expect(html.toLowerCase()).not.toContain('onclick')
    expect(html.toLowerCase()).not.toContain('onmouseover')
    expect(html.toLowerCase()).not.toContain('style=')
  })

  it('allows only safe link protocols', () => {
    const html = render('[ok](https://example.com)\n\n[mail](mailto:test@example.com)\n\n[bad](ftp://example.com)')
    expect(html).toContain('href="https://example.com"')
    expect(html).toContain('href="mailto:test@example.com"')
    expect(html.toLowerCase()).not.toContain('href="ftp://example.com"')
  })

  it('documents supported markdown features (P3-T8 matrix) and renders them safely', () => {
    const html = render(
      [
        '# H1',
        '## H2',
        '',
        'Paragraph with **bold**, *italic*, ~~strike~~, and `code`.',
        '',
        '> quote',
        '',
        '- ul item',
        '',
        '1. ol item',
        '',
        '```ts',
        'const x = 1',
        '```',
        '',
        '| A | B |',
        '| - | - |',
        '| 1 | 2 |',
        '',
        '[safe](https://example.com)'
      ].join('\n')
    )
    expect(html).toContain('<h1>')
    expect(html).toContain('<h2>')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('<em>italic</em>')
    expect(html).toContain('<del>strike</del>')
    expect(html).toContain('<blockquote>')
    expect(html).toContain('<ul>')
    expect(html).toContain('<ol>')
    expect(html).toContain('<pre>')
    expect(html).toContain('<table>')
    expect(html).toContain('href="https://example.com"')
  })

  it('keeps task-list checkboxes deferred/unsafe-input-free (P3-T8 Q1 deferred)', () => {
    const html = render('- [x] done\n- [ ] todo\n\n<input type="checkbox" checked>')
    expect(html.toLowerCase()).not.toContain('<input')
    expect(html.toLowerCase()).not.toContain('type="checkbox"')
  })

  it('blocks additional XSS payload vectors', () => {
    const html = render(
      [
        '<svg onload="alert(1)"><script>alert(1)</script></svg>',
        '[x](vbscript:msgbox(1))',
        '<math><mi xlink:href="javascript:alert(1)">x</mi></math>',
        '<a href="https://ok.example" onclick="evil()">ok</a>'
      ].join('\n\n')
    )
    expect(html.toLowerCase()).not.toContain('<svg')
    expect(html.toLowerCase()).not.toContain('<script')
    expect(html.toLowerCase()).not.toContain('vbscript:')
    expect(html.toLowerCase()).not.toContain('javascript:')
    expect(html.toLowerCase()).not.toContain('onclick')
  })
})