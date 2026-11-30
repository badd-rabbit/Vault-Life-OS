import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeSanitize, { defaultSchema, type Options } from 'rehype-sanitize'

const allowedHrefProtocols = ['http', 'https', 'mailto']

export const markdownSanitizeSchema: Options = {
  ...defaultSchema,
  tagNames: (defaultSchema.tagNames ?? []).filter((t) => t !== 'img' && t !== 'input'),
  attributes: {
    ...defaultSchema.attributes,
    a: [...(defaultSchema.attributes?.a ?? []), ['target', '_blank'], ['rel', 'noopener', 'noreferrer', 'nofollow']],
    code: [...(defaultSchema.attributes?.code ?? []), ['className', /^language-[\w-]+$/]]
  },
  protocols: {
    ...defaultSchema.protocols,
    href: allowedHrefProtocols,
    src: []
  }
}

interface SafeMarkdownProps {
  markdown: string
  className?: string
}

export function SafeMarkdown({ markdown, className }: SafeMarkdownProps): JSX.Element {
  return (
    <div className={className}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, markdownSanitizeSchema]]}
        skipHtml
        components={{
          a: ({ children, href, ...props }) => {
            const safeHref = typeof href === 'string' && /^(https?:|mailto:)/i.test(href) ? href : undefined
            return (
              <a href={safeHref} target="_blank" rel="noopener noreferrer nofollow" {...props}>
                {children}
              </a>
            )
          }
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  )
}