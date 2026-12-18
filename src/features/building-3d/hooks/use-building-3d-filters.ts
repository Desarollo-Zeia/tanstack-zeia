import { useCallback, useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { fetchBillingCycles } from '@/features/dashboard/api/billing-cycles'
import { getCycleLabel } from '@/features/dashboard/lib/billing-format'
import { isNetworkLayer, type NetworkLayer } from '@/features/dashboard/lib/network-layers'
import {
  MAX_COMPARE_POINTS,
  buildPeriodRange,
  getPresetPeriodRange,
  isNetworkPeriod,
  parseCompareIds,
  parseDateKey,
  selectionFromSearch,
  selectionToSearch,
  startOfDay,
  toDateKey,
  type NetworkPeriod,
  type NetworkPeriodRange,
  type NetworkSelection,
} from '@/features/dashboard/lib/network-map'
import { getPersistedFilterId } from '@/lib/filter-persistence'
import { formatDateShort } from '@/lib/date-utils'
import { useBuildingSedes } from './use-building-sedes'

export const BUILDING_3D_ROUTE = '/energia/dashboard/edificio-3d'

export type Building3dMode = 'orbita' | 'recorrido'
export type PeriodStatus = 'ready' | 'loading' | 'unavailable' | 'pick'

/**
 * Estado del Edificio 3D, todo en la URL como en el Mapa de Red: sede (solo las
 * que tienen edificio cargado), período, capa, lo elegido, los puntos en
 * comparación, el piso aislado y el modo (órbita o recorrido).
 */
export function useBuilding3dFilters() {
  const navigate = useNavigate({ from: BUILDING_3D_ROUTE })
  const search = useSearch({ from: BUILDING_3D_ROUTE })
  const today = useMemo(() => new Date(), [])
  const { sedes, isLoading: isLoadingHeadquarters } = useBuildingSedes()
  const headquarters = useMemo(() => sedes.map((sede) => sede.headquarter), [sedes])

  // URL válida → última sede elegida en cualquier módulo (si tiene edificio) → la primera con edificio.
  const urlSedeId = typeof search.sede === 'string' ? Number(search.sede) : null
  const sedeId = useMemo(() => {
    if (headquarters.length === 0) return null
    if (urlSedeId != null && headquarters.some((hq) => hq.id === urlSedeId)) return urlSedeId
    return getPersistedFilterId('energy', 'sede', headquarters) ?? headquarters[0].id
  }, [headquarters, urlSedeId])
  const current = useMemo(() => sedes.find((sede) => sede.headquarter.id === sedeId) ?? null, [sedes, sedeId])

  // Mismo caché que el Consumo Tarifario y el Mapa de Red.
  const { data: cyclesData, isLoading: isLoadingCycles } = useQuery({
    queryKey: ['billing-cycles', sedeId],
    queryFn: () => {
      if (sedeId == null) throw new Error('Missing sede')
      return fetchBillingCycles(sedeId)
    },
    enabled: sedeId != null,
  })
  const currentCycle = useMemo(() => cyclesData?.results.find((cycle) => cycle.is_current) ?? null, [cyclesData])

  const periodo: NetworkPeriod = isNetworkPeriod(search.periodo) ? search.periodo : 'hoy'
  const { range, periodStatus } = useMemo((): { range: NetworkPeriodRange | null; periodStatus: PeriodStatus } => {
    const todayStart = startOfDay(today)
    if (periodo === 'ciclo') {
      if (sedeId == null || isLoadingCycles) return { range: null, periodStatus: 'loading' }
      const start = currentCycle ? parseDateKey(currentCycle.start_date) : null
      const cycleEnd = currentCycle ? parseDateKey(currentCycle.end_date) : null
      if (!currentCycle || !start || !cycleEnd || start > todayStart) return { range: null, periodStatus: 'unavailable' }
      const end = cycleEnd < todayStart ? cycleEnd : todayStart
      const label = `Ciclo ${getCycleLabel(currentCycle)} · ${formatDateShort(toDateKey(start))} → ${formatDateShort(toDateKey(end))}`
      return { range: buildPeriodRange(start, end, today, 'Ciclo actual', label), periodStatus: 'ready' }
    }
    if (periodo === 'custom') {
      const start = search.desde ? parseDateKey(search.desde) : null
      const rawEnd = search.hasta ? parseDateKey(search.hasta) : null
      if (!start || !rawEnd) return { range: null, periodStatus: 'pick' }
      const end = rawEnd > todayStart ? todayStart : rawEnd
      if (start > end) return { range: null, periodStatus: 'pick' }
      return { range: buildPeriodRange(start, end, today, 'Personalizado'), periodStatus: 'ready' }
    }
    return { range: getPresetPeriodRange(periodo, today), periodStatus: 'ready' }
  }, [periodo, today, sedeId, isLoadingCycles, currentCycle, search.desde, search.hasta])

  const layer: NetworkLayer = isNetworkLayer(search.capa) ? search.capa : 'consumo'
  const selection = useMemo(() => selectionFromSearch(search.tablero, search.punto, search.info), [search.tablero, search.punto, search.info])
  const compareIds = useMemo(() => parseCompareIds(search.comparar), [search.comparar])
  // Se valida contra los pisos del edificio en la página.
  const piso = search.piso ? search.piso : null
  const mode: Building3dMode = search.modo === 'recorrido' ? 'recorrido' : 'orbita'

  const setSedeId = useCallback(
    (id: number) => {
      // Lo elegido, la comparación y el piso son de la sede anterior.
      navigate({
        search: (prev) => ({ ...prev, sede: String(id), tablero: undefined, punto: undefined, info: undefined, comparar: undefined, piso: undefined }),
        resetScroll: false,
      })
    },
    [navigate]
  )

  const setPeriodo = useCallback(
    (value: Exclude<NetworkPeriod, 'custom'>) => {
      navigate({
        search: (prev) => ({ ...prev, periodo: value === 'hoy' ? undefined : value, desde: undefined, hasta: undefined }),
        resetScroll: false,
      })
    },
    [navigate]
  )

  const setCustomRange = useCallback(
    (start: Date | null, end: Date | null) => {
      navigate({
        search: (prev) =>
          start && end
            ? { ...prev, periodo: 'custom', desde: toDateKey(start), hasta: toDateKey(end) }
            : { ...prev, periodo: undefined, desde: undefined, hasta: undefined },
        resetScroll: false,
      })
    },
    [navigate]
  )

  // Capa, selección, piso y modo reemplazan la entrada del historial: "atrás" vuelve a la página anterior.
  const setLayer = useCallback(
    (value: NetworkLayer) => {
      navigate({ search: (prev) => ({ ...prev, capa: value === 'consumo' ? undefined : value }), replace: true, resetScroll: false })
    },
    [navigate]
  )

  /** `floorId`: además, aislar ese piso (lo elegido está en otro piso que el aislado). */
  const setSelection = useCallback(
    (next: NetworkSelection, floorId?: string) => {
      navigate({
        search: (prev) => ({ ...prev, ...selectionToSearch(next), ...(floorId ? { piso: floorId } : {}) }),
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )

  const setPiso = useCallback(
    (floorId: string | null) => {
      navigate({ search: (prev) => ({ ...prev, piso: floorId ?? undefined }), replace: true, resetScroll: false })
    },
    [navigate]
  )

  /** Al entrar al recorrido se camina por `floorId` (queda aislado). */
  const setMode = useCallback(
    (value: Building3dMode, floorId?: string | null) => {
      navigate({
        search: (prev) => ({
          ...prev,
          modo: value === 'recorrido' ? 'recorrido' : undefined,
          ...(floorId !== undefined ? { piso: floorId ?? undefined } : {}),
        }),
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )

  const setCompareIds = useCallback(
    (ids: number[]) => {
      navigate({ search: (prev) => ({ ...prev, comparar: ids.length > 0 ? ids.join(',') : undefined }), replace: true, resetScroll: false })
    },
    [navigate]
  )

  const toggleCompare = useCallback(
    (pointId: number) => {
      if (compareIds.includes(pointId)) setCompareIds(compareIds.filter((id) => id !== pointId))
      else if (compareIds.length < MAX_COMPARE_POINTS) setCompareIds([...compareIds, pointId])
    },
    [compareIds, setCompareIds]
  )

  return {
    today,
    /** Sedes con edificio cargado. */
    headquarters,
    sedes,
    sedeId,
    currentHeadquarter: current?.headquarter ?? null,
    buildingId: current?.buildingId ?? null,
    isLoadingHeadquarters,
    periodo,
    range,
    periodStatus,
    currentCycle,
    cycleAvailable: isLoadingCycles || currentCycle != null,
    customStart: periodo === 'custom' && search.desde ? parseDateKey(search.desde) : null,
    customEnd: periodo === 'custom' && search.hasta ? parseDateKey(search.hasta) : null,
    layer,
    selection,
    compareIds,
    piso,
    mode,
    search,
    setSedeId,
    setPeriodo,
    setCustomRange,
    setLayer,
    setSelection,
    setPiso,
    setMode,
    setCompareIds,
    toggleCompare,
  }
}
