import { useCallback, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Building2, CalendarDays, MousePointerClick } from 'lucide-react'
import { cn } from '@/lib/utils'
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
import { ModulesMenu } from '@/features/dashboard/components/modules-menu'
import { ErrorNote } from '@/features/dashboard/components/network-map-ui'
import { useMapaFilters } from '@/features/dashboard/hooks/use-mapa-filters'
import { useNetworkMap } from '@/features/dashboard/hooks/use-network-map'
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
} from '@/features/dashboard/lib/network-map'
import { buildLayerView } from '@/features/dashboard/lib/network-layers'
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

export function MapaPage() {
  const filters = useMapaFilters()
  const { sedeId, currentHeadquarter, range, periodStatus, layer, selection, compareIds, today, setSelection } = filters
  const todayKey = toDateKey(today)

  // Primero lo que se ve: el diagrama (consumo) y la capa elegida; lo demás espera su turno.
  const { model } = useNetworkMap(sedeId, range, todayKey)
  const power = useNetworkPower(sedeId, range, model, currentHeadquarter, todayKey, layer === 'potencia' ? 'high' : 'normal')
  const unbalance = useNetworkUnbalance(sedeId, range, todayKey, layer === 'desbalance' ? 'high' : 'low')
  const cost = useNetworkEnergyCost(sedeId, range, todayKey, layer === 'costo' ? 'high' : 'normal')

  const resolved = resolveNetworkSelection(selection, model)
  // Sin nada elegido no hay panel de detalle: el mapa se ve solo.
  const inspected = resolved.kind === 'none' ? null : resolved
  const selectedPanel = resolved.kind === 'panel' || resolved.kind === 'point' ? resolved.panel : null
  const selectedPanelId = resolved.kind === 'point' ? resolved.panel.id : null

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

  const [detail, setDetail] = useState<NetworkDetailKind | null>(null)
  const closeDetail = useCallback(() => setDetail(null), [])
  const closeInspector = useCallback(() => setSelection({ kind: 'none' }), [setSelection])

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

  // Las capas y el modo comparar solo tienen sentido con el mapa en pantalla.
  const showMap =
    !filters.isLoadingHeadquarters &&
    periodStatus === 'ready' &&
    range != null &&
    currentHeadquarter != null &&
    sedeId != null &&
    model.panels.length > 0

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
        periodo={filters.periodo}
        isLoading={filters.isLoadingHeadquarters}
        cycleAvailable={filters.cycleAvailable}
        cycleTitle={filters.currentCycle ? `Ciclo ${getCycleLabel(filters.currentCycle)}` : null}
        customStart={filters.customStart}
        customEnd={filters.customEnd}
        onSedeChange={handleSedeChange}
        onPeriodoChange={filters.setPeriodo}
        onCustomRange={filters.setCustomRange}
      />
      {showMap && (
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <NetworkLayerSwitch layer={layer} onChange={filters.setLayer} />
          <NetworkCompareToggle active={isComparing} onToggle={isComparing ? exitCompare : () => setCompareModeOn(true)} />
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
          </div>
          {isComparing && (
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
            onSelect={setSelection}
            onToggleCompare={filters.toggleCompare}
            onOpenDetail={setDetail}
            onClose={closeInspector}
            className={INSPECTOR_PLACEMENT}
          />
        )}
      </div>
    )
  }

  // ─── Detalle a pedido (sin salir del mapa) ────────────────────────────────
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
