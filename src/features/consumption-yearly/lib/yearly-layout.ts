import type { CSSProperties } from 'react'

/**
 * Rejilla del cuerpo de los dashboards anuales. Desde `xl`: la gráfica y el ranking
 * a la izquierda y el detalle del mes a la derecha, a lo alto de las dos filas y fijo
 * al hacer scroll. En pantallas más angostas va todo en una columna, en el orden
 * del HTML: gráfica, detalle, ranking.
 *
 * La segunda fila es `1fr` para que, si el detalle es más alto que la gráfica, el
 * espacio que sobra quede debajo del ranking y no entre la gráfica y el ranking.
 */
export const BODY_GRID = 'grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:grid-rows-[auto_1fr]'

export const CHART_AREA = 'min-w-0 xl:col-start-1 xl:row-start-1'

export const DETAIL_AREA =
  'xl:sticky xl:top-0 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:max-h-[calc(100dvh-7rem)]'

export const RANKING_AREA = 'min-w-0 xl:col-start-1 xl:row-start-2'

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
