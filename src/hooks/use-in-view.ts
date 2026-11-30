import { useEffect, useState } from 'react'

/**
 * `true` cuando el elemento entra en pantalla (o queda a `rootMargin` de ella).
 * Con `once` sigue en `true` aunque después salga: sirve para pedir datos
 * pesados solo cuando alguien va a verlos. Sin IntersectionObserver (tests,
 * navegadores viejos) se considera visible.
 */
export function useInView<T extends Element>({ rootMargin = '200px', once = true }: { rootMargin?: string; once?: boolean } = {}) {
  const [node, setNode] = useState<T | null>(null)
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true)
          if (once) observer.disconnect()
        } else if (!once) {
          setInView(false)
        }
      },
      { rootMargin }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [node, rootMargin, once])

  return [setNode, inView] as const
}
