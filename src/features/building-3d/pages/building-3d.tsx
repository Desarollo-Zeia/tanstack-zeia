import { useCallback, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Box, Building2, CalendarDays, Footprints, Layers, Rotate3d } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useReducedMotion } from '@/hooks/use-reduced-motion'
import { usePersistFilterSelection } from '@/hooks/use-persist-filter-selection'
import { Card, CardContent } from '@/components/ui/card'
import { DashboardShell } from '@/features/dashboard/components/shell'
import { ModulesMenu } from '@/features/dashboard/components/modules-menu'
import { NetworkMapFilters } from '@/features/dashboard/components/network-map-filters'
import { NetworkLayerSwitch } from '@/features/dashboard/components/network-map-layers'
import { NetworkMapInspector } from '@/features/dashboard/components/network-map-inspector'
import {
  NetworkDrawer,
  NetworkPowerCurvePanel,
  NetworkReadingsPanel,
  NetworkUnbalancePanel,
  type NetworkDetailKind,
} from '@/features/dashboard/components/network-map-drawers'
import { NetworkDayComparisonPanel } from '@/features/dashboard/components/network-day-comparison'
import { NetworkComparePanel, NetworkCompareTray } from '@/features/dashboard/components/network-compare'
import { NetworkBuildingView } from '@/features/dashboard/components/network-building'
import { ErrorNote, ToolbarSegmented } from '@/features/dashboard/components/network-map-ui'
import { useNetworkMap } from '@/features/dashboard/hooks/use-network-map'
import { useNetworkDevices, useNetworkEnergyCost, useNetworkPower, useNetworkUnbalance } from '@/features/dashboard/hooks/use-network-insights'
import { defaultFloorId } from '@/features/dashboard/lib/building-feeders'
import { buildLayerView } from '@/features/dashboard/lib/network-layers'
import {
  COMPARE_COLORS,
  MAX_COMPARE_POINTS,
  findPointById,
  resolveNetworkSelection,
  toDateKey,
  toNetworkSelection,
  type NetworkPointNode,
  type NetworkSelection,
} from '@/features/dashboard/lib/network-map'
import { getCycleLabel } from '@/features/dashboard/lib/billing-format'
import { useBuilding3dFilters, type Building3dMode } from '../hooks/use-building-3d-filters'
import { useBuildingModel } from '../hooks/use-building-model'
import { useCoarsePointer } from '../hooks/use-coarse-pointer'
import { floorLooks, panelLooks } from '../lib/scene-appearance'
import { supportsWebGL } from '../lib/webgl'
import { Building3dStage } from '../components/building-3d-stage'
import { Building3dLegend } from '../components/building-3d-legend'
import { Building3dLocation } from '../components/building-3d-location'
import { FloorRail } from '../components/floor-rail'
import { PanelSearch, type SearchablePanel } from '../components/panel-search'
import { UnplacedPanels } from '../components/unplaced-panels'

/** Mismo lienzo que el Mapa de Red: fondo punteado de plano técnico. */
const CANVAS_STYLE: CSSProperties = {
  backgroundColor: '#FBFCFC',
  backgroundImage: 'radial-gradient(circle, rgba(136,147,155,0.22) 1px, transparent 1px)',
  backgroundSize: '18px 18px',
}

/** Igual que en el Mapa de Red: columna al lado desde 1160 px; panel sobre el lado derecho en pantallas más angostas. */
const INSPECTOR_PLACEMENT = cn(
  'network-drawer-panel fixed inset-y-0 right-0 z-40 w-full max-w-[400px] border-l border-border shadow-2xl',
  'min-[1160px]:sticky min-[1160px]:bottom-auto min-[1160px]:right-auto min-[1160px]:top-0 min-[1160px]:z-auto',
  'min-[1160px]:w-auto min-[1160px]:max-w-none min-[1160px]:max-h-[calc(100dvh-7rem)]',
  'min-[1160px]:rounded-xl min-[1160px]:border min-[1160px]:shadow-soft'
)

const MODE_OPTIONS = [
  { value: 'orbita' as const, label: 'Órbita', icon: Rotate3d, title: 'Girar y acercarse al edificio' },
  { value: 'recorrido' as const, label: 'Recorrido', icon: Footprints, title: 'Caminar por un piso a la altura de una persona' },
]

const IGNORE = () => {}

export function Building3dPage() {
  const filters = useBuilding3dFilters()
  const { sedeId, currentHeadquarter, range, periodStatus, layer, selection, compareIds, today, mode, piso } = filters
  const { setSelection, setPiso, setMode, setLayer, setCompareIds, toggleCompare } = filters
  const todayKey = toDateKey(today)
  const [detail, setDetail] = useState<NetworkDetailKind | null>(null)
  const [hoveredFloor, setHoveredFloor] = useState<string | null>(null)
  const [railOpen, setRailOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 768)
  // Sin WebGL, o si se pierde el contexto, se ve el edificio en 2D (el gemelo isométrico del Mapa de Red).
  const [webgl] = useState(supportsWebGL)
  const [webglFailed, setWebglFailed] = useState(false)
  const show3d = webgl && !webglFailed
  const reducedMotion = useReducedMotion()
  const coarsePointer = useCoarsePointer()

  // ─── Datos: los mismos del Mapa de Red (y su caché) ───────────────────────
  const { model } = useNetworkMap(sedeId, range, todayKey)
  const resolved = resolveNetworkSelection(selection, model)
  const inspected = resolved.kind === 'none' ? null : resolved
  const power = useNetworkPower(sedeId, range, model, currentHeadquarter, todayKey, 'normal', inspected != null || detail === 'comparar' || detail === 'curva')
  const unbalance = useNetworkUnbalance(sedeId, range, todayKey, 'low', inspected != null)
  const cost = useNetworkEnergyCost(sedeId, range, todayKey, layer === 'costo' ? 'high' : 'normal', layer === 'costo' || inspected != null)
  const selectedPanel = resolved.kind === 'panel' || resolved.kind === 'point' ? resolved.panel : null
  const devicesById = useNetworkDevices(sedeId, resolved.kind === 'point' ? [resolved.panel.id] : [], 'normal')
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
    [layer, model, power.analysis, power.isLoading, power.isError, unbalance.ranks, unbalance.isLoading, unbalance.isError, cost.sede, cost.isLoading, cost.isError, devicesById, singleDay]
  )

  // ─── El edificio ──────────────────────────────────────────────────────────
  const building = useBuildingModel(filters.buildingId, model)
  const { scene, index, distribution, floors, absences } = building
  const totalKwh = model.panels.reduce((sum, panel) => sum + (panel.status === 'ready' ? panel.kwh : 0), 0)
  const looks = useMemo(() => (scene ? panelLooks(scene.panels, view) : new Map()), [scene, view])
  const floorLookMap = useMemo(() => floorLooks(floors, totalKwh, view, cost.sede), [floors, totalKwh, view, cost.sede])
  const floorColors = useMemo(() => new Map([...floorLookMap].map(([id, look]) => [id, look.color])), [floorLookMap])

  const selectedScene = selectedPanel && scene ? (scene.panelsById.get(selectedPanel.id) ?? null) : null
  const validPiso = piso && scene?.floorsById.has(piso) ? piso : null
  const entryFloor = defaultFloorId(floors)
  // En el recorrido siempre se camina por un piso: el de la URL, el de lo elegido o el de más tableros.
  const walkFloorFor = () => validPiso ?? selectedScene?.floorId ?? entryFloor ?? scene?.floors[scene.floors.length - 1]?.id ?? null
  const isolatedFloorId = mode === 'recorrido' ? walkFloorFor() : validPiso

  // Lo elegido en otro piso que el aislado (desde el detalle o el buscador): se aísla su piso.
  const select = (next: NetworkSelection) => {
    if ((next.kind === 'panel' || next.kind === 'point') && scene && isolatedFloorId) {
      const target = scene.panelsById.get(next.panelId)
      if (target && target.floorId !== isolatedFloorId) {
        setSelection(next, target.floorId)
        return
      }
    }
    setSelection(next)
  }
  const closeInspector = useCallback(() => setSelection({ kind: 'none' }), [setSelection])
  const closeDetail = useCallback(() => setDetail(null), [])

  const comparePoints = useMemo(
    () => compareIds.map((id) => findPointById(model, id)).filter((point): point is NetworkPointNode => point != null),
    [compareIds, model]
  )

  // Lo elegido es el filtro de los demás módulos: se persiste igual que en el Mapa de Red.
  const panelCandidates = useMemo(() => model.panels.map((panel) => ({ id: panel.id })), [model.panels])
  const pointCandidates = useMemo(
    () => model.panels.flatMap((panel) => panel.points.flatMap((point) => (point.id != null ? [{ id: point.id }] : []))),
    [model.panels]
  )
  usePersistFilterSelection('energy', {
    sede: { value: sedeId, candidates: filters.headquarters },
    panel: { value: selectedPanel?.id ?? null, candidates: panelCandidates },
    punto: { value: resolved.kind === 'point' ? resolved.point.id : null, candidates: pointCandidates },
  })

  const searchable = useMemo((): SearchablePanel[] => {
    if (!scene) return []
    const valueOf = (panelId: number) => {
      const node = view.panels.get(panelId)
      return node?.value != null ? `${node.value} ${node.unit}`.trim() : null
    }
    const placed = scene.panels.map((panel) => ({
      panelId: panel.panelId,
      name: panel.name,
      code: panel.code !== panel.name ? panel.code : null,
      floor: scene.floorsById.get(panel.floorId)?.level.label ?? panel.floorId,
      value: valueOf(panel.panelId),
    }))
    const loose = absences.map((absence) => ({
      panelId: absence.panel.id,
      name: absence.name,
      code: null,
      floor: 'Sin piso en los planos',
      value: valueOf(absence.panel.id),
    }))
    return [...placed, ...loose].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }))
  }, [scene, absences, view])

  const handleMode = (next: Building3dMode) => setMode(next, next === 'recorrido' ? walkFloorFor() : undefined)
  const handleSedeChange = (id: number) => {
    setDetail(null)
    filters.setSedeId(id)
  }

  const ready =
    !filters.isLoadingHeadquarters && periodStatus === 'ready' && range != null && currentHeadquarter != null && sedeId != null && model.panels.length > 0

  // ─── Barra ────────────────────────────────────────────────────────────────
  const toolbar = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <ModulesMenu />
      <h1 className="text-base font-semibold text-foreground">Edificio 3D</h1>
      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">Beta</span>
      <span aria-hidden="true" className="h-5 w-px bg-black/10" />
      <NetworkMapFilters
        headquarters={filters.headquarters}
        sedeId={sedeId}
        canSeeAll={false}
        isAllSedes={false}
        periodo={filters.periodo}
        isLoading={filters.isLoadingHeadquarters}
        cycleAvailable={filters.cycleAvailable}
        cycleTitle={filters.currentCycle ? `Ciclo ${getCycleLabel(filters.currentCycle)}` : null}
        customStart={filters.customStart}
        customEnd={filters.customEnd}
        onSedeChange={handleSedeChange}
        onAllSedes={IGNORE}
        onPeriodoChange={filters.setPeriodo}
        onCustomRange={filters.setCustomRange}
      />
      {ready && (
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <NetworkLayerSwitch layer={layer} onChange={setLayer} />
          {show3d && scene && <ToolbarSegmented label="Vista del edificio" options={MODE_OPTIONS} value={mode} onChange={handleMode} />}
          <Link
            to="/energia/dashboard/mapa"
            search={{
              sede: String(sedeId),
              periodo: filters.search.periodo,
              desde: filters.search.desde,
              hasta: filters.search.hasta,
              capa: filters.search.capa,
              tablero: filters.search.tablero,
              punto: filters.search.punto,
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-black/[0.05] px-3 text-[13px] font-medium text-text-secondary transition-colors hover:bg-black/[0.08] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            Ver en el Mapa de Red
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  )

  // ─── Cuerpo ───────────────────────────────────────────────────────────────
  let body: ReactNode
  if (filters.isLoadingHeadquarters || periodStatus === 'loading') {
    body = <Spinner text="Cargando datos..." />
  } else if (filters.headquarters.length === 0) {
    body = (
      <EmptyState icon={<Box className="mx-auto h-12 w-12 text-text-muted/40" />} text="Ninguna de tus sedes tiene sus planos cargados para verla en 3D todavía.">
        <Link to="/energia/dashboard/mapa" className="text-sm font-semibold text-primary hover:text-primary-hover">
          Ir al Mapa de Red →
        </Link>
      </EmptyState>
    )
  } else if (!currentHeadquarter || sedeId == null) {
    body = <EmptyState icon={<Building2 className="mx-auto h-12 w-12 text-text-muted/40" />} text="No hay sedes disponibles para tu usuario" />
  } else if (periodStatus === 'unavailable') {
    body = (
      <EmptyState icon={<CalendarDays className="mx-auto h-12 w-12 text-text-muted/40" />} text={`${currentHeadquarter.name} no tiene un ciclo de facturación vigente.`}>
        <PillButton onClick={() => filters.setPeriodo('hoy')}>Ver hoy</PillButton>
      </EmptyState>
    )
  } else if (periodStatus === 'pick' || !range) {
    body = (
      <EmptyState
        icon={<CalendarDays className="mx-auto h-12 w-12 text-text-muted/40" />}
        text="Elige el rango de fechas en «Personalizado» para ver el edificio en ese período."
      />
    )
  } else if (model.panels.length === 0) {
    body = <EmptyState icon={<Building2 className="mx-auto h-12 w-12 text-text-muted/40" />} text={`${currentHeadquarter.name} no tiene tableros activos`} />
  } else if (building.isError) {
    body = <EmptyState icon={<Box className="mx-auto h-12 w-12 text-text-muted/40" />} text="No se pudo cargar el edificio. Recarga la página para intentarlo de nuevo." />
  } else if (!scene || !index || !distribution || !building.layout) {
    body = <Spinner text="Cargando el edificio..." />
  } else {
    const placedCount = scene.panels.length
    const floorCount = new Set(scene.panels.map((panel) => panel.floorId)).size
    body = (
      <div className={cn('grid items-start gap-4', inspected && 'min-[1160px]:grid-cols-[minmax(0,1fr)_360px]')}>
        <div className="min-w-0">
          {show3d ? (
            <>
              <div className="relative h-[calc(100dvh-9.5rem)] min-h-[460px] overflow-hidden rounded-xl border border-border/70 shadow-soft" style={CANVAS_STYLE}>
                <Building3dStage
                  scene={scene}
                  panelLooks={looks}
                  floorColors={floorColors}
                  selectedKey={selectedScene?.key ?? null}
                  isolatedFloorId={isolatedFloorId}
                  highlightedFloorId={hoveredFloor}
                  mode={mode}
                  reducedMotion={reducedMotion}
                  coarsePointer={coarsePointer}
                  ariaLabel={`${building.layout.name} de ${currentHeadquarter.name} en 3D: ${placedCount} tableros con medidor en ${floorCount} pisos`}
                  onSelectPanel={(key) => {
                    const panel = scene.panelsByKey.get(key)
                    if (panel) setSelection({ kind: 'panel', panelId: panel.panelId })
                  }}
                  onSelectFloor={() => setSelection({ kind: 'sede' })}
                  onClear={closeInspector}
                  onWalkFloor={setPiso}
                  onContextLost={() => setWebglFailed(true)}
                  onFailure={() => setWebglFailed(true)}
                  fallback={null}
                />

                {/* Arriba a la izquierda: qué se ve y lo que no tiene piso */}
                <div className="pointer-events-none absolute left-3 top-3 flex w-[min(17rem,calc(100%-1.5rem))] flex-col gap-2">
                  <div className="pointer-events-auto rounded-xl border border-border/70 bg-white/90 px-3 py-2 shadow-soft backdrop-blur">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Edificio · tableros con medidor</p>
                    <p className="truncate text-sm font-semibold text-foreground">{currentHeadquarter.name}</p>
                    <p className="text-[11px] text-text-muted">
                      {placedCount} {placedCount === 1 ? 'tablero' : 'tableros'} en {floorCount} {floorCount === 1 ? 'piso' : 'pisos'}
                      {absences.length > 0 && ` · ${absences.length} sin piso`}
                      {scene.schematic && ' · en esquema'}
                    </p>
                  </div>
                  <PanelSearch className="pointer-events-auto" panels={searchable} onPick={(panelId) => select({ kind: 'panel', panelId })} />
                  <UnplacedPanels
                    className="pointer-events-auto"
                    absences={absences}
                    totalKwh={totalKwh}
                    selectedPanelId={selectedPanel?.id ?? null}
                    onPick={(panelId) => select({ kind: 'panel', panelId })}
                  />
                </div>

                {/* Pie del lienzo: período, leyenda e indicación (los botones de la cámara van a la derecha) */}
                <Building3dLegend
                  // En el recorrido táctil, abajo a la izquierda va el joystick.
                  className={cn(
                    'pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-5.5rem)]',
                    mode === 'recorrido' && coarsePointer && 'hidden'
                  )}
                  layer={layer}
                  mode={mode}
                  periodLabel={range.label}
                  schematic={scene.schematic}
                />

                {/* Arriba a la derecha: los pisos */}
                <div className="pointer-events-none absolute right-3 top-3 flex max-h-[calc(100%-1.5rem)] flex-col items-end gap-2">
                  <button
                    type="button"
                    aria-expanded={railOpen}
                    onClick={() => setRailOpen((value) => !value)}
                    className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-border/70 bg-white/90 px-2.5 text-[12px] font-medium text-text-secondary shadow-soft backdrop-blur hover:text-foreground md:hidden"
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    Pisos
                  </button>
                  {railOpen && (
                    <FloorRail
                      className="pointer-events-auto w-[15.5rem] overflow-y-auto scrollbar-thin"
                      floors={floors}
                      looks={floorLookMap}
                      activeId={isolatedFloorId}
                      walking={mode === 'recorrido'}
                      onPick={setPiso}
                      onHover={setHoveredFloor}
                    />
                  )}
                </div>
              </div>
              {view.error && <ErrorNote text={view.error} />}
            </>
          ) : (
            <div className="rounded-xl border border-border/70 shadow-soft" style={CANVAS_STYLE}>
              <p className="mx-4 mt-4 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-[13px] text-text-secondary">
                {webglFailed
                  ? 'La vista 3D se detuvo (el navegador liberó la tarjeta gráfica). Te mostramos el edificio en 2D; recarga la página para volver al 3D.'
                  : 'Tu navegador no puede mostrar el 3D (WebGL está desactivado o no disponible). Te mostramos el edificio en 2D.'}
              </p>
              {/* El gemelo isométrico del Mapa de Red, con lo mismo elegido */}
              <NetworkBuildingView
                index={index}
                networkPanels={model.panels}
                view={view}
                energyCost={cost.sede}
                selection={toNetworkSelection(resolved)}
                compareMode={compareIds.length > 0}
                compareColors={new Map(comparePoints.flatMap((point, i) => (point.id != null ? [[point.id, COMPARE_COLORS[i % COMPARE_COLORS.length]]] : [])))}
                canAddCompare={compareIds.length < MAX_COMPARE_POINTS}
                periodLabel={range.label}
                periodShortLabel={range.shortLabel}
                onSelect={select}
                onToggleCompare={toggleCompare}
              />
            </div>
          )}
          {compareIds.length > 0 && (
            <NetworkCompareTray
              points={comparePoints}
              onRemove={toggleCompare}
              onExit={() => setCompareIds([])}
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
            onSelect={select}
            onToggleCompare={toggleCompare}
            onOpenDetail={setDetail}
            onClose={closeInspector}
            locationSection={
              inspected.kind !== 'sede' ? (
                <Building3dLocation
                  index={index}
                  distribution={distribution}
                  scene={scene}
                  absences={absences}
                  panel={inspected.panel}
                  isPoint={inspected.kind === 'point'}
                />
              ) : null
            }
            className={INSPECTOR_PLACEMENT}
          />
        )}
      </div>
    )
  }

  // ─── Detalle a pedido (sin salir del 3D), como en el Mapa de Red ──────────
  let drawer: ReactNode = null
  if (detail && range && sedeId != null && currentHeadquarter) {
    const point = resolved.kind === 'point' && resolved.point.id != null ? resolved.point : null
    const panel = selectedPanel
    if (detail === 'comparar' && comparePoints.length >= 2) {
      drawer = (
        <NetworkDrawer eyebrow={`Comparar puntos · ${range.label}`} title={comparePoints.map((p) => p.name).join(' · ')} onClose={closeDetail}>
          <NetworkComparePanel sedeId={sedeId} points={comparePoints} model={model} range={range} power={power} />
        </NetworkDrawer>
      )
    } else if (detail === 'curva') {
      const channel = point ? point.name : (panel?.mainMeterName ?? null)
      const focus =
        channel && !model.ambiguousNames.has(channel) ? { label: point ? point.name : `Medidor general · ${panel?.name ?? ''}`, channel } : null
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

function Spinner({ text }: { text: string }) {
  return (
    <Card>
      <CardContent className="flex h-[360px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-text-muted">{text}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function EmptyState({ icon, text, children }: { icon: ReactNode; text: string; children?: ReactNode }) {
  return (
    <Card>
      <CardContent className="flex h-[300px] items-center justify-center text-text-muted">
        <div className="space-y-3 text-center">
          {icon}
          <p>{text}</p>
          {children}
        </div>
      </CardContent>
    </Card>
  )
}

function PillButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
    >
      {children}
    </button>
  )
}
