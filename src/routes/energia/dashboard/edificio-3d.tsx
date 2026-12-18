import { createFileRoute } from '@tanstack/react-router'
import { Building3dPage } from '@/features/building-3d/pages/building-3d'
import { SEDE_INFO_PARAM, isNetworkPeriod, type NetworkPeriod } from '@/features/dashboard/lib/network-map'
import { isNetworkLayer, type NetworkLayer } from '@/features/dashboard/lib/network-layers'

// Acepta también números: el parser de búsqueda convierte "?tablero=39" escrito a mano en 39.
function asParam(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function shortParam(value: unknown, maxLength: number): string | undefined {
  const param = asParam(value)
  return param && param.length <= maxLength ? param : undefined
}

// Todo opcional, como en el Mapa de Red: un enlace pasa solo lo que necesita.
interface Building3dSearch {
  sede?: string
  periodo?: NetworkPeriod
  desde?: string
  hasta?: string
  capa?: NetworkLayer
  tablero?: string
  punto?: string
  comparar?: string
  /** Detalle de la sede abierto. */
  info?: typeof SEDE_INFO_PARAM
  /** Piso aislado (id del nivel en los planos: "piso-2"); en el recorrido, el piso donde se camina. */
  piso?: string
  /** `recorrido`: caminar por un piso. Sin el parámetro, girar alrededor del edificio. */
  modo?: 'recorrido'
}

export const Route = createFileRoute('/energia/dashboard/edificio-3d')({
  component: Building3dPage,
  validateSearch: (search: Record<string, unknown>): Building3dSearch => ({
    sede: asParam(search.sede),
    periodo: isNetworkPeriod(search.periodo) ? search.periodo : undefined,
    desde: typeof search.desde === 'string' ? search.desde : undefined,
    hasta: typeof search.hasta === 'string' ? search.hasta : undefined,
    capa: isNetworkLayer(search.capa) ? search.capa : undefined,
    tablero: asParam(search.tablero),
    punto: asParam(search.punto),
    comparar: asParam(search.comparar),
    info: search.info === SEDE_INFO_PARAM ? SEDE_INFO_PARAM : undefined,
    piso: shortParam(search.piso, 40),
    modo: search.modo === 'recorrido' ? 'recorrido' : undefined,
  }),
})
