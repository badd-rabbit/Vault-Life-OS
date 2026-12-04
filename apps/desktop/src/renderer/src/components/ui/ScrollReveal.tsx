import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

interface ScrollRevealProps {
  children: ReactNode
  className?: string
  delayMs?: number
  yOffsetPx?: number
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function canAnimate(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof IntersectionObserver !== 'undefined' &&
    !prefersReducedMotion()
  )
}

export function ScrollReveal({
  children,
  className,
  delayMs = 0,
  yOffsetPx = 12
}: ScrollRevealProps): JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null)
  const [revealed, setRevealed] = useState(() => !canAnimate())

  useEffect(() => {
    if (revealed) return
    if (!canAnimate()) {
      setRevealed(true)
      return
    }
    const el = ref.current
    if (!el) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRevealed(true)
          observer.disconnect()
        }
      },
      { threshold: 0.12 }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [revealed])

  const style: CSSProperties = revealed
    ? {
        opacity: 1,
        transform: 'translateY(0)',
        transition: `opacity 500ms ease-out ${delayMs}ms, transform 500ms ease-out ${delayMs}ms`
      }
    : {
        opacity: 0,
        transform: `translateY(${yOffsetPx}px)`
      }

  return (
    <div
      ref={ref}
      className={className}
      data-scroll-reveal={revealed ? 'revealed' : 'hidden'}
      style={style}
    >
      {children}
    </div>
  )
}
