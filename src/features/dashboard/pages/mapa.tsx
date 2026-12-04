import { useCallback, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Building, Building2, CalendarDays, MousePointerClick, Network, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { DashboardShell } from '@/features/dashboard/components/shell'
import { NetworkMapFilters } from '@/features/dashboard/components/network-map-filters'
import { NetworkMapDiagram } from '@/features/dashboard/components/network-map-diagram'
import { NetworkLayerLegend, NetworkLayerSwitch } from '@/features/dashboard/components/network-map-layers'
import { NetworkMapInspector } from '@/features/dashboard/components/network-map-inspector'
import {
  NetworkDrawer,
  NetworkPowerCurvePanel,
  NetworkReadingsPanel,
  NetworkUnbalancePanel,
  type NetworkDetailKind,
} from '@/features/dashboard/components/network-map-drawers'
import { NetworkDayComparisonPanel } from '@/features/dashboard/components/network-day-comparison'
import { NetworkComparePanel, NetworkCompareToggle, NetworkCompareTray } from '@/features/dashboard/components/network-compare'
import { NetworkSedeComparePanel, NetworkSedeCompareToggle } from '@/features/dashboard/components/network-sede-compare'
import { ModulesMenu } from '@/features/dashboard/components/modules-menu'
import { ErrorNote, ToolbarSegmented } from '@/features/dashboard/components/network-map-ui'
import { BuildingLocationInsight, NetworkBuildingView } from '@/features/dashboard/components/network-building'
import { useMapaFilters, type MapaView } from '@/features/dashboard/hooks/use-mapa-filters'
import { useNetworkMap } from '@/features/dashboard/hooks/use-network-map'
import { useCompanyEnergyCost, useCompanyNetwork } from '@/features/dashboard/hooks/use-company-network'
import {
  useNetworkDevices,
  useNetworkEnergyCost,
  useNetworkPower,
  useNetworkUnbalance,
} from '@/features/dashboard/hooks/use-network-insights'
import {
  COMPARE_COLORS,
  MAX_COMPARE_POINTS,
  findPointById,
  resolveNetworkSelection,
  toDateKey,
  toNetworkSelection,
  type NetworkPointNode,
  type NetworkSelection,
  type ResolvedNetworkSelection,
} from '@/features/dashboard/lib/network-map'
import { buildLayerView } from '@/features/dashboard/lib/network-layers'
import { buildCompanyLayerView } from '@/features/dashboard/lib/network-company'
import { COMPANY_DIAGRAM_LABELS } from '@/features/dashboard/lib/network-diagram-labels'
import { findBuildingId, indexBuilding, resolveBuildingFocus } from '@/features/dashboard/lib/building-layout'
import { loadBuildingLayout } from '@/features/dashboard/data/buildings'
import { getCycleLabel } from '@/features/dashboard/lib/billing-format'
import { usePersistFilterSelection } from '@/hooks/use-persist-filter-selection'
import { Card, CardContent } from '@/components/ui/card'

/** Lienzo del mapa: fondo punteado de plano técnico, debajo del diagrama y de su leyenda. */
const CANVAS_STYLE: CSSProperties = {
  backgroundColor: '#FBFCFC',
  backgroundImage: 'radial-gradient(circle, rgba(136,147,155,0.22) 1px, transparent 1px)',
  backgroundSize: '18px 18px',
}

/**
 * Dónde va el detalle. Desde 1160 px, en una columna al lado del mapa que queda
 * fija al hacer scroll (el mapa se angosta para hacerle lugar). En pantallas más
 * angostas, como panel sobre el lado derecho.
 */
const INSPECTOR_PLACEMENT = cn(
  'network-drawer-panel fixed inset-y-0 right-0 z-40 w-full max-w-[400px] border-l border-border shadow-2xl',
  'min-[1160px]:sticky min-[1160px]:bottom-auto min-[1160px]:right-auto min-[1160px]:top-0 min-[1160px]:z-auto',
  'min-[1160px]:w-auto min-[1160px]:max-w-none min-[1160px]:max-h-[calc(100dvh-7rem)]',
  'min-[1160px]:rounded-xl min-[1160px]:border min-[1160px]:shadow-soft'
)

/** Red = quién depende de quién; Edificio = dónde está (solo sedes con planos cargados). */
const VIEW_OPTIONS: ReadonlyArray<{ value: MapaView; label: string; icon: LucideIcon; title: string }> = [
  { value: 'red', label: 'Red', icon: Network, title: 'Quién depende de quién' },
  { value: 'edificio', label: 'Edificio', icon: Building, title: 'En qué piso y en qué lugar del plano está cada tablero' },
]

/** La red del tablero elegido en el edificio no compara puntos. */
const NO_COMPARE_COLORS: ReadonlyMap<number, string> = new Map()

/** Con todas las sedes no se elige nada en el mapa: un clic baja a la sede o al tablero. */
const NO_SELECTION: NetworkSelection = { kind: 'none' }
const IGNORE = () => {}

export function MapaPage() {
  const filters = useMapaFilters()
  const { sedeId, currentHeadquarter, range, periodStatus, layer, selection, compareIds, today, setSelection, isAllSedes } = filters
  const todayKey = toDateKey(today)
  const [detail, setDetail] = useState<NetworkDetailKind | null>(null)

  // Primero lo que se ve: el diagrama (consumo) y la capa elegida; lo demás espera su turno.
  const { model } = useNetworkMap(sedeId, range, todayKey)
  const power = useNetworkPower(sedeId, range, model, currentHeadquarter, todayKey, layer === 'potencia' ? 'high' : 'normal')
  const unbalance = useNetworkUnbalance(sedeId, range, todayKey, layer === 'desbalance' ? 'high' : 'low')
  const cost = useNetworkEnergyCost(sedeId, range, todayKey, layer === 'costo' ? 'high' : 'normal')

  // ─── Todas las sedes: lo más general (empresa → sedes → tableros) ────────
  // Mismos datos que el mapa de cada sede: al entrar a una ya está cargada.
  const company = useCompanyNetwork(filters.activeHeadquarters, range, todayKey, isAllSedes)
  const companyCost = useCompanyEnergyCost(
    filters.activeHeadquarters,
    range,
    todayKey,
    layer === 'costo' || detail === 'sedes' ? 'high' : 'normal',
    isAllSedes
  )
  const companyView = useMemo(() => buildCompanyLayerView(layer, company, companyCost), [layer, company, companyCost])

  const resolved = resolveNetworkSelection(selection, model)

  // ─── Vista Edificio (piloto): solo sedes con planos cargados en el frontend ──
  const { user } = useAuth()
  const companyNames = useMemo(() => (user?.companies ?? []).map((c) => c.name), [user])
  const companyName = companyNames[0] ?? 'Tu empresa'
  const buildingId = findBuildingId(currentHeadquarter?.name, companyNames)
  const { data: buildingLayout } = useQuery({
    queryKey: ['building-layout', buildingId],
    queryFn: () => {
      if (buildingId == null) throw new Error('Missing building')
      return loadBuildingLayout(buildingId)
    },
    enabled: buildingId != null,
    staleTime: Infinity,
  })
  const buildingIndex = useMemo(
    () => (buildingLayout && buildingLayout.id === buildingId ? indexBuilding(buildingLayout, model) : null),
    [buildingLayout, buildingId, model]
  )
  // En las sedes con planos se entra por el edificio; con algo ya elegido (o "Red" a mano), la red.
  const showBuilding =
    buildingId != null &&
    (filters.vista === 'edificio' || (filters.vista == null && resolved.kind === 'none' && compareIds.length === 0))
  // Qué muestra el edificio. Sin nada elegido abre un tablero con medidor: nunca queda en "elige un tablero".
  const building =
    showBuilding && buildingIndex
      ? resolveBuildingFocus(buildingIndex, model.panels, resolved, filters.ubicar, filters.piso)
      : null
  // Tablero con medidor en el edificio: su plano junto a su red (solo ese tablero y sus puntos).
  // El elegido en la URL no espera a los planos: su detalle se ve mientras cargan.
  const focusPanel =
    building?.panel ?? (showBuilding && (resolved.kind === 'panel' || resolved.kind === 'point') ? resolved.panel : null)
  // El tablero de entrada no está en la URL: se lleva al pasar a la red para que siga elegido.
  const entryPanel: NetworkSelection | undefined =
    building?.isDefault && building.panel ? { kind: 'panel', panelId: building.panel.id } : undefined
  const focusModel = focusPanel ? { ...model, panels: [focusPanel] } : null
  // Sus puntos ya se ven junto al plano: el detalle muestra el punto elegido o, si no, el primero.
  const focusPoint = focusPanel
    ? resolved.kind === 'point' && resolved.panel.id === focusPanel.id
      ? resolved.point
      : (focusPanel.points.find((p) => p.id != null && !p.isOtherLoads) ?? null)
    : null
  const shown: ResolvedNetworkSelection = focusPanel
    ? focusPoint
      ? { kind: 'point', panel: focusPanel, point: focusPoint }
      : { kind: 'panel', panel: focusPanel }
    : resolved
  // Lo que se elige dentro del edificio no cambia de vista (sin `vista` en la URL, elegir pasaría a la red).
  const selectInView = useCallback(
    (next: NetworkSelection) => setSelection(next, showBuilding ? 'edificio' : undefined),
    [setSelection, showBuilding]
  )

  // Sin nada elegido no hay panel de detalle: el mapa se ve solo.
  const inspected = shown.kind === 'none' ? null : shown
  const selectedPanel = shown.kind === 'panel' || shown.kind === 'point' ? shown.panel : null
  const selectedPanelId = shown.kind === 'point' ? shown.panel.id : null

  // Umbrales por punto: de todos los tableros en la capa Potencia; si no, solo del punto elegido.
  const devicePanelIds =
    layer === 'potencia' ? model.panels.map((p) => p.id) : selectedPanelId != null ? [selectedPanelId] : []
  const devicesById = useNetworkDevices(sedeId, devicePanelIds, layer === 'potencia' ? 'high' : 'normal')

  const singleDay = range?.days === 1
  const view = useMemo(
    () =>
      buildLayerView(layer, model, {
        power: { analysis: power.analysis, isLoading: power.isLoading, isError: power.isError },
        unbalance: { ranks: unbalance.ranks, isLoading: unbalance.isLoading, isError: unbalance.isError },
        cost: { sede: cost.sede, isLoading: cost.isLoading, isError: cost.isError },
        devicesById,
        singleDay,
      }),
    [
      layer,
      model,
      power.analysis,
      power.isLoading,
      power.isError,
      unbalance.ranks,
      unbalance.isLoading,
      unbalance.isError,
      cost.sede,
      cost.isLoading,
      cost.isError,
      devicesById,
      singleDay,
    ]
  )

  const comparePoints = useMemo(
    () => compareIds.map((id) => findPointById(model, id)).filter((p): p is NetworkPointNode => p != null),
    [compareIds, model]
  )
  // Mismo color por punto en el mapa, la bandeja y la gráfica (orden de la bandeja).
  const compareColors = useMemo(() => {
    const colors = new Map<number, string>()
    comparePoints.forEach((point, index) => {
      if (point.id != null) colors.set(point.id, COMPARE_COLORS[index % COMPARE_COLORS.length])
    })
    return colors
  }, [comparePoints])

  // Modo comparar: activo por el botón o porque la URL ya trae puntos (?comparar=).
  const [compareModeOn, setCompareModeOn] = useState(false)
  const isComparing = compareModeOn || compareIds.length > 0
  const exitCompare = () => {
    setCompareModeOn(false)
    filters.setCompareIds([])
  }

  const closeDetail = useCallback(() => setDetail(null), [])
  const closeInspector = useCallback(() => setSelection({ kind: 'none' }), [setSelection])

  const locationSection =
    buildingIndex && inspected && inspected.kind !== 'sede' ? (
      <BuildingLocationInsight
        index={buildingIndex}
        panel={inspected.panel}
        isPoint={inspected.kind === 'point'}
        onOpen={showBuilding ? undefined : () => filters.setVista('edificio')}
      />
    ) : null

  // La selección del mapa es el filtro de los demás módulos: se persiste igual que sus selects.
  const panelCandidates = useMemo(() => model.panels.map((p) => ({ id: p.id })), [model.panels])
  const pointCandidates = useMemo(
    () => model.panels.flatMap((p) => p.points.flatMap((pt) => (pt.id != null ? [{ id: pt.id }] : []))),
    [model.panels]
  )
  usePersistFilterSelection('energy', {
    sede: { value: sedeId, candidates: filters.headquarters },
    panel: { value: selectedPanel?.id ?? null, candidates: panelCandidates },
    punto: { value: resolved.kind === 'point' ? resolved.point.id : null, candidates: pointCandidates },
  })

  const handleSedeChange = (id: number) => {
    setDetail(null)
    setCompareModeOn(false)
    filters.setSedeId(id)
  }

  const handleAllSedes = () => {
    setDetail(null)
    setCompareModeOn(false)
    filters.setAllSedes()
  }

  // «Comparar sedes» desde cualquier sede: sube a todas y abre la comparación.
  const openSedeComparison = () => {
    setCompareModeOn(false)
    if (!isAllSedes) filters.setAllSedes()
    setDetail('sedes')
  }

  // Desde todas las sedes, un tablero abre su detalle (en el edificio, si su sede tiene planos).
  const openCompanyPanel = (targetSedeId: number, panelId: number) => {
    const hq = filters.activeHeadquarters.find((h) => h.id === targetSedeId)
    filters.openSede(targetSedeId, panelId, findBuildingId(hq?.name, companyNames) != null ? 'edificio' : undefined)
  }

  // Todas las sedes: arriba, la comparación; una sede, su red; un tablero, su detalle.
  const handleCompanySelect = (next: NetworkSelection) => {
    if (next.kind === 'sede') setDetail('sedes')
    else if (next.kind === 'panel') filters.openSede(next.panelId)
    else if (next.kind === 'point') {
      const row = company.model.panels.find((c) => c.id === next.panelId)?.points.find((p) => p.key === next.pointKey)
      if (row?.id != null) openCompanyPanel(next.panelId, row.id)
    }
  }

  // Las capas y el modo comparar solo tienen sentido con el mapa en pantalla.
  const showMap =
    !filters.isLoadingHeadquarters &&
    periodStatus === 'ready' &&
    range != null &&
    (isAllSedes
      ? company.model.panels.length > 0
      : currentHeadquarter != null && sedeId != null && model.panels.length > 0)

  // Una sola barra compacta y en gris: lo primero que se ve y lo que resalta es el mapa.
  const toolbar = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {/* Sin sidebar en el mapa: los demás módulos quedan en este menú */}
      <ModulesMenu />
      <h1 className="text-base font-semibold text-foreground">Mapa de Red</h1>
      <span aria-hidden="true" className="h-5 w-px bg-black/10" />
      <NetworkMapFilters
        headquarters={filters.headquarters}
        sedeId={sedeId}
        canSeeAll={filters.canSeeAll}
        isAllSedes={isAllSedes}
        periodo={filters.periodo}
        isLoading={filters.isLoadingHeadquarters}
        cycleAvailable={filters.cycleAvailable}
        cycleTitle={filters.currentCycle ? `Ciclo ${getCycleLabel(filters.currentCycle)}` : null}
        customStart={filters.customStart}
        customEnd={filters.customEnd}
        onSedeChange={handleSedeChange}
        onAllSedes={handleAllSedes}
        onPeriodoChange={filters.setPeriodo}
        onCustomRange={filters.setCustomRange}
      />
      {showMap && (
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          {!isAllSedes && buildingId != null && (
            <ToolbarSegmented
              label="Vista del mapa"
              options={VIEW_OPTIONS}
              value={showBuilding ? 'edificio' : 'red'}
              onChange={(value) => filters.setVista(value, value === 'red' ? entryPanel : undefined)}
            />
          )}
          {/* Las capas pintan la red; en el edificio solo cuando se ve la red del tablero elegido */}
          {(isAllSedes || !showBuilding || focusPanel) && <NetworkLayerSwitch layer={layer} onChange={filters.setLayer} />}
          {!isAllSedes && !showBuilding && (
            <NetworkCompareToggle active={isComparing} onToggle={isComparing ? exitCompare : () => setCompareModeOn(true)} />
          )}
          {filters.canSeeAll && <NetworkSedeCompareToggle active={detail === 'sedes'} onClick={openSedeComparison} />}
        </div>
      )}
    </div>
  )

  let body: ReactNode
  if (filters.isLoadingHeadquarters || periodStatus === 'loading') {
    body = (
      <Card>
        <CardContent className="flex h-[360px] items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            <p className="text-sm text-text-muted">Cargando datos...</p>
          </div>
        </CardContent>
      </Card>
    )
  } else if (isAllSedes) {
    body =
      periodStatus === 'unavailable' ? (
        <EmptyState
          icon={<CalendarDays className="mx-auto h-12 w-12 text-text-muted/40" />}
          text="Cada sede tiene su propio ciclo de facturación: elige una sede para ver el suyo."
          action={{ label: 'Ver este mes', onClick: () => filters.setPeriodo('mes') }}
        />
      ) : periodStatus === 'pick' || !range ? (
        <EmptyState
          icon={<CalendarDays className="mx-auto h-12 w-12 text-text-muted/40" />}
          text="Elige el rango de fechas en «Personalizado» para ver las sedes en ese período."
        />
      ) : company.model.panels.length === 0 ? (
        <EmptyState icon={<Building2 className="mx-auto h-12 w-12 text-text-muted/40" />} text="No hay sedes activas para tu usuario" />
      ) : (
        <div className="rounded-xl border border-border/70 shadow-soft" style={CANVAS_STYLE}>
          {companyView.error && (
            <div className="px-4 pt-2">
              <ErrorNote text={companyView.error} />
            </div>
          )}
          <NetworkMapDiagram
            sedeName={companyName}
            periodShortLabel={range.shortLabel}
            model={company.model}
            view={companyView}
            selection={NO_SELECTION}
            compareMode={false}
            compareColors={NO_COMPARE_COLORS}
            canAddCompare={false}
            onSelect={handleCompanySelect}
            onToggleCompare={IGNORE}
            onClearSelection={IGNORE}
            labels={COMPANY_DIAGRAM_LABELS}
          />
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-4 pb-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-[11px] font-medium text-text-secondary">{range.label}</span>
              <NetworkLayerLegend layer={layer} />
            </div>
            <p className="inline-flex items-center gap-1.5 text-[11px] text-text-muted">
              <MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Clic en una sede para ver su red, en un tablero para ver su detalle, o arriba para comparar las sedes
            </p>
          </div>
        </div>
      )
  } else if (!currentHeadquarter || sedeId == null) {
    body = <EmptyState icon={<Building2 className="mx-auto h-12 w-12 text-text-muted/40" />} text="No hay sedes disponibles para tu usuario" />
  } else if (periodStatus === 'unavailable') {
    body = (
      <EmptyState
        icon={<CalendarDays className="mx-auto h-12 w-12 text-text-muted/40" />}
        text={`${currentHeadquarter.name} no tiene un ciclo de facturación vigente.`}
        action={{ label: 'Ver hoy', onClick: () => filters.setPeriodo('hoy') }}
      />
    )
  } else if (periodStatus === 'pick' || !range) {
    body = (
      <EmptyState
        icon={<CalendarDays className="mx-auto h-12 w-12 text-text-muted/40" />}
        text="Elige el rango de fechas en «Personalizado» para ver la red en ese período."
      />
    )
  } else if (model.panels.length === 0) {
    body = <EmptyState icon={<Building2 className="mx-auto h-12 w-12 text-text-muted/40" />} text={`${currentHeadquarter.name} no tiene tableros activos`} />
  } else {
    body = (
      // Sin nada elegido el mapa usa todo el ancho; al elegir algo, el detalle se abre al lado.
      <div className={cn('grid items-start gap-4', inspected && 'min-[1160px]:grid-cols-[minmax(0,1fr)_360px]')}>
        <div className="min-w-0">
          <div className="rounded-xl border border-border/70 shadow-soft" style={CANVAS_STYLE}>
            {view.error && (
              <div className="px-4 pt-2">
                <ErrorNote text={view.error} />
              </div>
            )}
            {showBuilding ? (
              building && buildingIndex ? (
                <NetworkBuildingView
                  index={buildingIndex}
                  networkPanels={model.panels}
                  locatedKey={building.locatedKey}
                  focusPanel={focusPanel}
                  floorId={building.floorId}
                  focusDiagram={
                    focusModel && focusPanel ? (
                      <NetworkMapDiagram
                        sedeName={currentHeadquarter.name}
                        periodShortLabel={range.shortLabel}
                        model={focusModel}
                        view={view}
                        selection={toNetworkSelection(shown)}
                        compareMode={false}
                        compareColors={NO_COMPARE_COLORS}
                        canAddCompare={false}
                        onSelect={selectInView}
                        onToggleCompare={filters.toggleCompare}
                        // Fuera de los nodos: vuelve al tablero (no sale de él).
                        onClearSelection={() => selectInView({ kind: 'panel', panelId: focusPanel.id })}
                        showSede={false}
                      />
                    ) : null
                  }
                  onSelectPanel={(panel) => filters.selectInBuilding({ kind: 'panel', panelId: panel.id })}
                  onLocate={filters.setLocate}
                  onOpenFloor={filters.setFloor}
                />
              ) : (
                <div className="flex h-[360px] flex-col items-center justify-center gap-3">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                  <p className="text-sm text-text-muted">Cargando los planos del edificio...</p>
                </div>
              )
            ) : (
              <>
                <NetworkMapDiagram
                  sedeName={currentHeadquarter.name}
                  periodShortLabel={range.shortLabel}
                  model={model}
                  view={view}
                  selection={toNetworkSelection(resolved)}
                  compareMode={isComparing}
                  compareColors={compareColors}
                  canAddCompare={compareIds.length < MAX_COMPARE_POINTS}
                  onSelect={setSelection}
                  onToggleCompare={filters.toggleCompare}
                  onClearSelection={closeInspector}
                />
                {/* Pie del lienzo: período, leyenda e indicación, pequeños y en gris para no competir con el mapa */}
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-4 pb-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="text-[11px] font-medium text-text-secondary">{range.label}</span>
                    <NetworkLayerLegend layer={layer} />
                  </div>
                  {!inspected && !isComparing && (
                    <p className="inline-flex items-center gap-1.5 text-[11px] text-text-muted">
                      <MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Haz clic en la sede, un tablero o un punto para ver su detalle
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
          {isComparing && !showBuilding && (
            <NetworkCompareTray
              points={comparePoints}
              onRemove={filters.toggleCompare}
              onExit={exitCompare}
              onCompare={() => setDetail('comparar')}
            />
          )}
        </div>

        {inspected && (
          <NetworkMapInspector
            sedeId={sedeId}
            headquarter={currentHeadquarter}
            model={model}
            selection={inspected}
            range={range}
            today={today}
            power={power}
            unbalance={unbalance}
            cost={cost}
            devicesById={devicesById}
            compareIds={compareIds}
            onSelect={selectInView}
            // En el edificio no se compara: "Comparar con otros puntos" lleva a la red con el punto agregado.
            onToggleCompare={focusPanel ? (pointId) => filters.compareInNetwork(pointId, entryPanel) : filters.toggleCompare}
            onOpenDetail={setDetail}
            onClose={closeInspector}
            // En el edificio el detalle del punto acompaña al tablero elegido: no se cierra solo (ni con Esc).
            closable={!focusPanel}
            locationSection={locationSection}
            className={INSPECTOR_PLACEMENT}
          />
        )}
      </div>
    )
  }

  // ─── Detalle a pedido (sin salir del mapa) ────────────────────────────────
  let drawer: ReactNode = null
  if (detail === 'sedes') {
    if (isAllSedes && range) {
      drawer = (
        <NetworkDrawer eyebrow={`Comparar sedes · ${range.label}`} title={companyName} onClose={closeDetail}>
          <NetworkSedeComparePanel
            company={company}
            cost={companyCost}
            range={range}
            onOpenSede={(id) => {
              setDetail(null)
              filters.openSede(id)
            }}
            onOpenPanel={(targetSedeId, panelId) => {
              setDetail(null)
              openCompanyPanel(targetSedeId, panelId)
            }}
          />
        </NetworkDrawer>
      )
    }
  } else if (detail && range && sedeId != null && currentHeadquarter) {
    const point = shown.kind === 'point' && shown.point.id != null ? shown.point : null
    const panel = selectedPanel

    if (detail === 'comparar' && comparePoints.length >= 2) {
      drawer = (
        <NetworkDrawer eyebrow={`Comparar puntos · ${range.label}`} title={comparePoints.map((p) => p.name).join(' · ')} onClose={closeDetail}>
          <NetworkComparePanel sedeId={sedeId} points={comparePoints} model={model} range={range} power={power} />
        </NetworkDrawer>
      )
    } else if (detail === 'curva') {
      const channel = point ? point.name : panel?.mainMeterName ?? null
      const focus =
        channel && !model.ambiguousNames.has(channel)
          ? { label: point ? point.name : `Medidor general · ${panel?.name ?? ''}`, channel }
          : null
      drawer = (
        <NetworkDrawer
          eyebrow={`Curva de potencia · ${range.label}`}
          title={point ? `${point.name} · ${panel?.name}` : panel ? panel.name : currentHeadquarter.name}
          onClose={closeDetail}
        >
          <NetworkPowerCurvePanel power={power} focus={focus} singleDay={singleDay} />
        </NetworkDrawer>
      )
    } else if (point && panel && point.id != null) {
      const title = `${point.name} · ${panel.name}`
      if (detail === 'lecturas') {
        drawer = (
          <NetworkDrawer eyebrow={`Lecturas · ${range.label}`} title={title} onClose={closeDetail}>
            <NetworkReadingsPanel sedeId={sedeId} panelId={panel.id} pointId={point.id} range={range} />
          </NetworkDrawer>
        )
      } else if (detail === 'eventos') {
        drawer = (
          <NetworkDrawer eyebrow={`Desbalance entre fases · ${range.label}`} title={title} onClose={closeDetail}>
            <NetworkUnbalancePanel sedeId={sedeId} panelId={panel.id} pointId={point.id} range={range} />
          </NetworkDrawer>
        )
      } else if (detail === 'dias') {
        drawer = (
          <NetworkDrawer eyebrow="Comparar días · últimas 5 semanas" title={title} onClose={closeDetail}>
            <NetworkDayComparisonPanel sedeId={sedeId} panelId={panel.id} pointId={point.id} today={today} />
          </NetworkDrawer>
        )
      }
    }
  }

  return (
    <DashboardShell showSidebar={false}>
      <div className="space-y-3">
        {toolbar}
        {body}
      </div>
      {drawer}
    </DashboardShell>
  )
}

function EmptyState({ icon, text, action }: { icon: ReactNode; text: string; action?: { label: string; onClick: () => void } }) {
  return (
    <Card>
      <CardContent className="flex h-[300px] items-center justify-center text-text-muted">
        <div className="space-y-3 text-center">
          {icon}
          <p>{text}</p>
          {action && (
            <button
              type="button"
              onClick={action.onClick}
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
            >
              {action.label}
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
