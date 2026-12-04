import type { CSSProperties } from 'react'

/**
 * Desde este ancho del contenido (px, medido con `useMinWidth`) la gráfica y el
 * Mapa de Red van uno al lado del otro, en dos columnas iguales (`SIDE_BY_SIDE_GRID`).
 * Con menos, el mapa va debajo de la gráfica. A la mitad de ese ancho entran las
 * barras con su monto encima y 3 sedes en el mapa.
 */
export const SIDE_BY_SIDE_MIN_WIDTH = 1190

/** Dos columnas iguales: la gráfica y el Mapa de Red. */
export const SIDE_BY_SIDE_GRID = 'grid grid-cols-2 items-start gap-4'

/** Columnas de la fila de tarjetas según cuántas hay (2 a 4). */
export function kpiGridColumns(count: number): string {
  if (count >= 4) return 'sm:grid-cols-2 xl:grid-cols-4'
  if (count === 3) return 'sm:grid-cols-2 lg:grid-cols-3'
  return 'sm:grid-cols-2'
}

/** Entrada escalonada de las tarjetas (con la animación `network-tray-in`, que respeta "reducir movimiento"). */
export function staggerStyle(index: number): CSSProperties {
  return { animationDelay: `${index * 60}ms` }
}
