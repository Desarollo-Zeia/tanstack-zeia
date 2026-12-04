import { useLayoutEffect, useState } from 'react'

/**
 * `true` mientras el elemento mide al menos `minWidth` px de ancho. Sirve para
 * cambiar la distribución según el espacio real del contenido (con el sidebar
 * abierto o cerrado), no según el ancho de la ventana. Mide antes de pintar, así
 * al entrar no se ve el cambio. Sin ResizeObserver (tests) mide una sola vez.
 */
export function useMinWidth<T extends HTMLElement>(minWidth: number) {
  const [node, setNode] = useState<T | null>(null)
  const [matches, setMatches] = useState(false)

  useLayoutEffect(() => {
    if (!node) return
    const update = () => setMatches(node.getBoundingClientRect().width >= minWidth)
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [node, minWidth])

  return [setNode, matches] as const
}
