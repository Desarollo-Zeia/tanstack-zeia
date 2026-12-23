import type { ReactNode } from 'react'

interface YearToolbarProps {
  /** Solo el título, sin subtítulo: el espacio es para la cabecera y la gráfica. */
  title: string
  /** Va a la izquierda del título: el menú «Módulos» de las pantallas sin sidebar. */
  leading?: ReactNode
  /** A la derecha del título: la última actualización de los datos. */
  status?: ReactNode
  /** Los filtros de la página (ubicación, inmueble y año), a la derecha. */
  filters?: ReactNode
}

/**
 * Título de la página y, a la derecha, sus filtros (`GeneralFilters`), con el
 * rótulo arriba de cada selector como en los demás módulos. El título queda a la
 * altura de los selectores.
 */
export function YearToolbar({ title, leading, status, filters }: YearToolbarProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-1.5">
        {/* A la altura de la línea del título (mismo alto: 32 px) */}
        {leading && <div className="shrink-0">{leading}</div>}
        <h1 className="text-2xl font-bold text-text-primary">{title}</h1>
        {status && <div className="shrink-0">{status}</div>}
      </div>
      {filters}
    </div>
  )
}
