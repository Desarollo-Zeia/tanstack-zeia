import { useCallback, useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { fetchHeadquarters } from '../api/headquarters'
import { fetchBillingCycles } from '../api/billing-cycles'
import { getPersistedFilterId } from '@/lib/filter-persistence'
import { formatDateShort } from '@/lib/date-utils'
import { getCycleLabel } from '../lib/billing-format'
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
} from '../lib/network-map'
import { isNetworkLayer, type NetworkLayer } from '../lib/network-layers'
import { ALL_SEDES_PARAM } from '../lib/network-company'

/**
 * Estado del Mapa de Red, todo en la URL: sede, período, capa, elemento
 * seleccionado (tablero/punto, o `info=sede` para el detalle de la sede; sin
 * nada, el mapa se ve solo) y puntos en comparación. El mapa reemplaza a los
 * selectores: elegir en el diagrama es elegir el filtro.
 */
export type PeriodStatus = 'ready' | 'loading' | 'unavailable' | 'pick'

/** `red`: quién depende de quién. `edificio`: dónde está cada tablero (solo sedes con planos). */
export type MapaView = 'red' | 'edificio'

export function useMapaFilters() {
  const navigate = useNavigate({ from: '/energia/dashboard/mapa' })
  const search = useSearch({ from: '/energia/dashboard/mapa' })
  const today = useMemo(() => new Date(), [])

  const { data: headquartersData, isLoading: isLoadingHeadquarters } = useQuery({
    queryKey: ['headquarters'],
    queryFn: fetchHeadquarters,
  })
  const headquarters = useMemo(() => headquartersData?.results ?? [], [headquartersData])
  const activeHeadquarters = useMemo(() => headquarters.filter((h) => h.is_active), [headquarters])

  // De lo más general a lo más detallado: con más de una sede activa el mapa entra
  // por todas las sedes (`?sede=todas` o sin sede); una sede de la URL manda.
  const canSeeAll = activeHeadquarters.length > 1
  const urlSedeId = typeof search.sede === 'string' && search.sede !== ALL_SEDES_PARAM ? Number(search.sede) : null
  const urlSedeValid = urlSedeId != null && headquarters.some((h) => h.id === urlSedeId)
  const isAllSedes = canSeeAll && !urlSedeValid

  // Sede efectiva derivada en render (sin escribir la URL en un efecto):
  // URL válida → última selección persistida → primera sede activa.
  const sedeId = useMemo(() => {
    if (headquarters.length === 0 || isAllSedes) return null
    if (urlSedeValid) return urlSedeId
    const fallback = headquarters.find((h) => h.is_active) ?? headquarters[0]
    return getPersistedFilterId('energy', 'sede', headquarters) ?? fallback.id
  }, [headquarters, isAllSedes, urlSedeValid, urlSedeId])

  const currentHeadquarter = useMemo(
    () => headquarters.find((h) => h.id === sedeId) ?? null,
    [headquarters, sedeId]
  )

  // Mismo caché que el Consumo Tarifario.
  const { data: cyclesData, isLoading: isLoadingCycles } = useQuery({
    queryKey: ['billing-cycles', sedeId],
    queryFn: () => {
      if (sedeId == null) throw new Error('Missing sede')
      return fetchBillingCycles(sedeId)
    },
    enabled: sedeId != null,
  })
  const currentCycle = useMemo(
    () => cyclesData?.results.find((c) => c.is_current) ?? null,
    [cyclesData]
  )

  const periodo: NetworkPeriod = isNetworkPeriod(search.periodo) ? search.periodo : 'hoy'

  const { range, periodStatus } = useMemo((): { range: NetworkPeriodRange | null; periodStatus: PeriodStatus } => {
    const todayStart = startOfDay(today)
    if (periodo === 'ciclo') {
      // Cada sede tiene su ciclo de facturación: con todas juntas no hay uno solo.
      if (isAllSedes) return { range: null, periodStatus: 'unavailable' }
      if (sedeId == null || isLoadingCycles) return { range: null, periodStatus: 'loading' }
      const start = currentCycle ? parseDateKey(currentCycle.start_date) : null
      const cycleEnd = currentCycle ? parseDateKey(currentCycle.end_date) : null
      if (!currentCycle || !start || !cycleEnd || start > todayStart) {
        return { range: null, periodStatus: 'unavailable' }
      }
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
  }, [periodo, today, sedeId, isAllSedes, isLoadingCycles, currentCycle, search.desde, search.hasta])

  const layer: NetworkLayer = isNetworkLayer(search.capa) ? search.capa : 'consumo'
  const selection = useMemo(
    () => selectionFromSearch(search.tablero, search.punto, search.info),
    [search.tablero, search.punto, search.info]
  )
  const compareIds = useMemo(() => parseCompareIds(search.comparar), [search.comparar])
  const vista: MapaView | null = search.vista === 'edificio' || search.vista === 'red' ? search.vista : null
  // Tablero de los planos sin medidor en la plataforma (los medidos se eligen como tablero o punto).
  const ubicar = search.ubicar ? search.ubicar : null
  // Piso abierto en el edificio sin tablero elegido (se valida contra los planos en la página).
  const piso = search.piso ? search.piso : null

  const setSedeId = useCallback(
    (id: number) => {
      // La selección (y su detalle abierto) y la comparación pertenecen a la sede anterior.
      navigate({
        search: (prev) => ({
          ...prev,
          sede: String(id),
          tablero: undefined,
          punto: undefined,
          info: undefined,
          comparar: undefined,
          ubicar: undefined,
          piso: undefined,
          // La sede nueva arranca en su vista de entrada (el edificio, si tiene planos).
          vista: undefined,
        }),
        resetScroll: false,
      })
    },
    [navigate]
  )

  // Subir a todas las sedes: lo elegido dentro de una sede no aplica.
  const setAllSedes = useCallback(() => {
    navigate({
      search: (prev) => ({
        ...prev,
        sede: ALL_SEDES_PARAM,
        tablero: undefined,
        punto: undefined,
        info: undefined,
        comparar: undefined,
        ubicar: undefined,
        piso: undefined,
        vista: undefined,
        // Cada sede tiene su ciclo: con todas juntas se ve el período por defecto.
        ...(prev.periodo === 'ciclo' ? { periodo: undefined } : {}),
      }),
      resetScroll: false,
    })
  }, [navigate])

  // Bajar de todas las sedes a una (y, si se eligió, a uno de sus tableros). Es un
  // paso nuevo en el historial: "atrás" vuelve a todas las sedes.
  const openSede = useCallback(
    (id: number, panelId?: number, vista?: MapaView) => {
      navigate({
        search: (prev) => ({
          ...prev,
          sede: String(id),
          tablero: panelId != null ? String(panelId) : undefined,
          punto: undefined,
          info: undefined,
          comparar: undefined,
          ubicar: undefined,
          piso: undefined,
          vista,
        }),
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

  // Capa, selección y comparación reemplazan la entrada del historial:
  // "atrás" vuelve a la página anterior, no recorre cada clic en el mapa.
  const setLayer = useCallback(
    (value: NetworkLayer) => {
      navigate({
        search: (prev) => ({ ...prev, capa: value === 'consumo' ? undefined : value }),
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )

  // `vista` fija la vista actual: en el edificio, elegir un punto o volver al tablero no pasa a la red.
  const setSelection = useCallback(
    (next: NetworkSelection, vista?: MapaView) => {
      navigate({
        search: (prev) => ({
          ...prev,
          ...selectionToSearch(next),
          ubicar: undefined,
          piso: undefined,
          ...(vista ? { vista } : {}),
        }),
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )

  // `carry`: lo que se veía sin estar en la URL (el tablero con que abre el edificio), para no perderlo al cambiar de vista.
  const setVista = useCallback(
    (value: MapaView, carry?: NetworkSelection) => {
      navigate({
        search: (prev) => ({ ...prev, ...(carry ? selectionToSearch(carry) : {}), vista: value, piso: undefined }),
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )

  // Elegir un tablero en el edificio: el edificio pasa a mostrar su plano junto a su red.
  // Es un paso nuevo en el historial: "atrás" vuelve a lo que se veía antes.
  const selectInBuilding = useCallback(
    (next: NetworkSelection) => {
      navigate({
        search: (prev) => ({ ...prev, ...selectionToSearch(next), ubicar: undefined, piso: undefined, vista: 'edificio' }),
        resetScroll: false,
      })
    },
    [navigate]
  )

  // Ubicar un tablero de los planos que la plataforma no mide: no hay detalle que abrir.
  const setLocate = useCallback(
    (code: string) => {
      navigate({
        search: (prev) => ({ ...prev, tablero: undefined, punto: undefined, info: undefined, piso: undefined, ubicar: code }),
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )

  // Abrir el plano de un piso, sin tablero elegido (clic en el nombre del piso).
  const setFloor = useCallback(
    (levelId: string) => {
      navigate({
        search: (prev) => ({
          ...prev,
          tablero: undefined,
          punto: undefined,
          info: undefined,
          ubicar: undefined,
          piso: levelId,
          vista: 'edificio',
        }),
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )

  const setCompareIds = useCallback(
    (ids: number[]) => {
      navigate({
        search: (prev) => ({ ...prev, comparar: ids.length > 0 ? ids.join(',') : undefined }),
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )

  const toggleCompare = useCallback(
    (pointId: number) => {
      if (compareIds.includes(pointId)) {
        setCompareIds(compareIds.filter((id) => id !== pointId))
      } else if (compareIds.length < MAX_COMPARE_POINTS) {
        setCompareIds([...compareIds, pointId])
      }
    },
    [compareIds, setCompareIds]
  )

  // Desde el edificio: agrega el punto a la comparación y pasa a la red, donde se compara.
  // `carry`: el tablero con que abrió el edificio, si no estaba en la URL (la red lo deja elegido).
  const compareInNetwork = useCallback(
    (pointId: number, carry?: NetworkSelection) => {
      const ids = compareIds.includes(pointId) ? compareIds : [...compareIds, pointId].slice(0, MAX_COMPARE_POINTS)
      navigate({
        search: (prev) => ({ ...prev, ...(carry ? selectionToSearch(carry) : {}), comparar: ids.join(','), vista: 'red', piso: undefined }),
        resetScroll: false,
      })
    },
    [compareIds, navigate]
  )

  return {
    today,
    headquarters,
    activeHeadquarters,
    currentHeadquarter,
    sedeId,
    /** Todas las sedes juntas (la entrada del mapa con más de una sede activa). */
    isAllSedes,
    /** Hay más de una sede activa: se pueden ver y comparar todas juntas. */
    canSeeAll,
    isLoadingHeadquarters,
    periodo,
    range,
    periodStatus,
    currentCycle,
    // Mientras cargan los ciclos se permite elegirlo; sin ciclo vigente (o con todas las sedes), no.
    cycleAvailable: !isAllSedes && (isLoadingCycles || currentCycle != null),
    customStart: periodo === 'custom' && search.desde ? parseDateKey(search.desde) : null,
    customEnd: periodo === 'custom' && search.hasta ? parseDateKey(search.hasta) : null,
    layer,
    selection,
    compareIds,
    vista,
    ubicar,
    piso,
    setSedeId,
    setAllSedes,
    openSede,
    setPeriodo,
    setCustomRange,
    setLayer,
    setSelection,
    setCompareIds,
    toggleCompare,
    compareInNetwork,
    setVista,
    setLocate,
    setFloor,
    selectInBuilding,
  }
}
