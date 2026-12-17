import { createFileRoute } from '@tanstack/react-router'
import { MapaPage } from '@/features/dashboard/pages/mapa'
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

// Todo es opcional: un enlace al mapa pasa solo lo que necesita (p. ej. la sede y el período).
interface MapaSearch {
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
  /** Vista elegida a mano. Sin el parámetro: el edificio si la sede tiene planos y no hay nada elegido; si no, la red. */
  vista?: 'edificio' | 'red'
  /** Código de los planos de un tablero sin medidor ubicado en el edificio ("TE-P2.2"). */
  ubicar?: string
  /** Piso abierto en el edificio sin un tablero elegido (id del nivel en los planos: "piso-2"). */
  piso?: string
}

export const Route = createFileRoute('/energia/dashboard/mapa')({
  component: MapaPage,
  validateSearch: (search: Record<string, unknown>): MapaSearch => ({
    sede: asParam(search.sede),
    periodo: isNetworkPeriod(search.periodo) ? search.periodo : undefined,
    desde: typeof search.desde === 'string' ? search.desde : undefined,
    hasta: typeof search.hasta === 'string' ? search.hasta : undefined,
    capa: isNetworkLayer(search.capa) ? search.capa : undefined,
    tablero: asParam(search.tablero),
    punto: asParam(search.punto),
    comparar: asParam(search.comparar),
    info: search.info === SEDE_INFO_PARAM ? SEDE_INFO_PARAM : undefined,
    vista: search.vista === 'edificio' || search.vista === 'red' ? search.vista : undefined,
    ubicar: shortParam(search.ubicar, 40),
    piso: shortParam(search.piso, 40),
  }),
})
