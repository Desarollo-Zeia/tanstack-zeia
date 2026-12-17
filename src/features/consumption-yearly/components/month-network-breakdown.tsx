import { useMemo, useState, type CSSProperties } from 'react'
import { Droplets, MousePointerClick, Zap, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useInView } from '@/hooks/use-in-view'
import { NetworkMapDiagram } from '@/features/dashboard/components/network-map-diagram'
import { NetworkLayerLegend } from '@/features/dashboard/components/network-map-layers'
import { ToolbarSegmented } from '@/features/dashboard/components/network-map-ui'
import {
  COMPANY_DIAGRAM_LABELS,
  SEDE_DIAGRAM_LABELS,
  type NetworkDiagramLabels,
} from '@/features/dashboard/lib/network-diagram-labels'
import { toDateKey, type NetworkSelection } from '@/features/dashboard/lib/network-map'
import { ENERGY_NETWORK_TEXT, WATER_NETWORK_TEXT, type NetworkResourceText } from '@/features/dashboard/lib/network-resource-text'
import type { Headquarter } from '@/features/dashboard/types'
import type { ConsumptionYearlyYear, Resource } from '../types'
import { useMonthNetwork } from '../hooks/use-month-network'
import { buildMonthNetworkView, monthCycleSedes, yearCycleSedes, type BreakdownLayer } from '../lib/month-network'
import { monthOf } from '../lib/yearly-data'
import { monthName } from '../lib/yearly-format'
import { ErrorLine, SectionCard } from './year-ui'

/** El mismo lienzo del Mapa de Red: fondo punteado de plano técnico. */
const CANVAS_STYLE: CSSProperties = {
  backgroundColor: '#FBFCFC',
  backgroundImage: 'radial-gradient(circle, rgba(136,147,155,0.22) 1px, transparent 1px)',
  backgroundSize: '18px 18px',
}

/** Lo que cambia entre la red eléctrica y la de agua: textos, nombres del diagrama y unidad. */
interface NetworkCopy {
  text: NetworkResourceText
  /** Arriba van las sedes a la vista (todas o las de una ubicación); un clic ahí no hace nada. */
  sedesLabels: NetworkDiagramLabels
  sedeLabels: NetworkDiagramLabels
  service: string
  spend: string
  aColumn: string
  noneActive: string
  loadError: string
}

const COPY: Record<Resource, NetworkCopy> = {
  energy: {
    text: ENERGY_NETWORK_TEXT,
    sedesLabels: {
      ...COMPANY_DIAGRAM_LABELS,
      root: 'Sedes',
      rootHint: undefined,
      diagram: (name) => `Red eléctrica de ${name}`,
    },
    sedeLabels: SEDE_DIAGRAM_LABELS,
    service: 'luz',
    spend: 'Gasto de energía',
    aColumn: 'un tablero',
    noneActive: 'Sin tableros activos',
    loadError: 'No se pudo cargar el consumo de los tableros.',
  },
  water: {
    text: WATER_NETWORK_TEXT,
    sedesLabels: {
      ...COMPANY_DIAGRAM_LABELS,
      root: 'Sedes',
      rootHint: undefined,
      row: 'Tubería',
      moreRows: (count) => `+${count} tuberías más`,
      emptyColumn: () => 'Sin tuberías activas',
      diagram: (name) => `Red de agua de ${name}`,
    },
    sedeLabels: {
      ...SEDE_DIAGRAM_LABELS,
      column: 'Tubería',
      emptyColumn: (pipe) => (pipe.mainMeterName ? 'Solo tiene medidor principal' : 'Sin puntos de medición'),
      columnError: 'No se pudo cargar esta tubería',
      diagram: (name) => `Red de agua de la sede ${name}`,
    },
    service: 'agua',
    spend: 'Gasto de agua',
    aColumn: 'una tubería',
    noneActive: 'Sin tuberías activas',
    loadError: 'No se pudo cargar el consumo de las tuberías.',
  },
}

const NETWORK_OPTION: Record<Resource, { value: Resource; label: string; icon: LucideIcon }> = {
  energy: { value: 'energy', label: 'Luz', icon: Zap },
  water: { value: 'water', label: 'Agua', icon: Droplets },
}

const NONE: NetworkSelection = { kind: 'none' }
const NO_COMPARE: ReadonlyMap<number, string> = new Map()
const IGNORE = () => {}
/**
 * Columnas algo más angostas que en el Mapa de Red (208 px): al lado de la gráfica
 * el mapa tiene la mitad del ancho y así entran 3 sedes sin desplazarse.
 */
const MIN_COLUMN_WIDTH = 172

function sameSelection(a: NetworkSelection, b: NetworkSelection): boolean {
  if (a.kind !== b.kind) return false
  if (a.kind === 'panel' && b.kind === 'panel') return a.panelId === b.panelId
  if (a.kind === 'point' && b.kind === 'point') return a.pointKey === b.pointKey
  return true
}

export interface MonthNetworkBreakdownProps {
  year: number
  /** 1-12: el mes elegido en la gráfica. Sin mes (null), el año completo. */
  monthNumber: number | null
  /** Qué red se dibuja: la eléctrica (sedes → tableros → puntos) o la de agua (sedes → tuberías → puntos). */
  resource: Resource
  /** El año de ese servicio: de aquí salen los ciclos de cada sede (los del mes elegido o todos los del año). */
  yearData: ConsumptionYearlyYear | null | undefined
  /** Sedes de ese servicio a la vista en el dashboard. */
  sedeIds: number[]
  /** Las sedes con sus tableros, o con sus tuberías en el lugar de los tableros (`waterNetworkHeadquarters`). */
  headquarters: Headquarter[]
  /** Redes que se pueden ver: con las dos, el encabezado lleva el selector Luz | Agua. */
  networkOptions: Resource[]
  onNetworkChange: (resource: Resource) => void
  layer: BreakdownLayer
  /** "Todas las sedes" o la ubicación elegida: va arriba del diagrama con varias sedes. */
  scopeName: string
  /** Bajar a una sede: el dashboard pasa a esa sede, en el mismo mes o año. */
  onOpenSede: (sedeId: number) => void
  className?: string
}

/**
 * El Mapa de Red dentro del Dashboard General: con varias sedes, cada sede con sus
 * tableros (o tuberías); con una, sus tableros con sus puntos. Muestra el costo o el
 * consumo según el selector del dashboard, del mes elegido en la gráfica o, sin mes,
 * del año. El período lo decide la gráfica; el encabezado solo elige la red.
 * La página lo muestra solo si alguna sede a la vista tiene tableros o tuberías (`hasActivePanels`).
 */
export function MonthNetworkBreakdown({
  year,
  monthNumber,
  resource,
  yearData,
  sedeIds,
  headquarters,
  networkOptions,
  onNetworkChange,
  layer,
  scopeName,
  onOpenSede,
  className,
}: MonthNetworkBreakdownProps) {
  const copy = COPY[resource]
  // En pantallas angostas el mapa queda más abajo: se pide al acercarse.
  const [canvasRef, inView] = useInView<HTMLDivElement>()
  const today = useMemo(() => new Date(), [])
  const scope = useMemo(
    () =>
      monthNumber != null
        ? monthCycleSedes(monthOf(yearData, monthNumber), sedeIds, headquarters, today)
        : yearCycleSedes(yearData, sedeIds, headquarters, today),
    [monthNumber, yearData, sedeIds, headquarters, today]
  )
  const { company, cost, retry } = useMonthNetwork(scope.sedes, layer === 'costo', toDateKey(today), inView, resource)
  const network = useMemo(() => buildMonthNetworkView(layer, company, cost, copy.text), [layer, company, cost, copy])

  // Lo resaltado en una sede vale para esa red, ese mes (o año) y esas sedes; al cambiar, se suelta.
  const context = `${resource}-${year}-${monthNumber ?? 'año'}-${sedeIds.join(',')}`
  const [picked, setPicked] = useState<{ context: string; selection: NetworkSelection }>({ context, selection: NONE })
  const selection = picked.context === context && network.kind === 'sede' ? picked.selection : NONE

  const handleSelect = (next: NetworkSelection) => {
    if (network.kind === 'company') {
      // Desde una sede o una de sus columnas se baja a esa sede.
      if (next.kind === 'panel' || next.kind === 'point') onOpenSede(next.panelId)
      return
    }
    // En una sede no hay panel de detalle: el clic resalta la columna o el punto (otro clic lo suelta).
    if (next.kind === 'sede') return
    setPicked({ context, selection: sameSelection(selection, next) ? NONE : next })
  }

  const isYear = monthNumber == null
  const period = isYear ? String(year) : `${monthName(monthNumber, 'title')} ${year}`
  const cycles = [...new Set(scope.sedes.map((s) => s.cycleLabel))]
  const what = layer === 'costo' ? copy.spend : 'Consumo'
  const where = network.kind === 'company' ? `cada sede y sus ${copy.text.column.many}` : `cada ${copy.text.column.one} y sus puntos`
  const when = isYear
    ? cycles.length === 1
      ? `ciclos del año: ${cycles[0]}`
      : 'cada sede en sus ciclos del año'
    : cycles.length === 1
      ? `ciclo ${cycles[0]}`
      : 'cada sede en su ciclo'
  const description =
    scope.sedes.length === 0
      ? isYear
        ? `Sin ciclos de facturación de ${copy.service} en ${year}`
        : `Sin ciclo de facturación de ${copy.service} este mes`
      : `${what} de ${where} · ${when}`
  const hint =
    network.kind === 'company'
      ? `Clic en una sede para ver sus ${copy.text.column.many} y puntos`
      : `Clic en ${copy.aColumn} o punto para resaltarlo`

  return (
    <SectionCard
      className={cn('pb-3', className)}
      title={
        <>
          Mapa de Red <span className="font-normal text-text-muted">· {period}</span>
        </>
      }
      description={description}
      actions={
        networkOptions.length > 1 ? (
          <ToolbarSegmented
            label="Red del mapa"
            options={networkOptions.map((r) => NETWORK_OPTION[r])}
            value={resource}
            onChange={onNetworkChange}
          />
        ) : undefined
      }
    >
      {scope.sedes.length > 0 && (
        <div ref={canvasRef} className="mx-3 mt-3 rounded-xl border border-border/70" style={CANVAS_STYLE}>
          {(network.failed || network.view.error) && (
            <div className="px-4 pt-3">
              <ErrorLine text={network.failed ? copy.loadError : (network.view.error ?? '')} onRetry={retry} />
            </div>
          )}
          {inView ? (
            <NetworkMapDiagram
              sedeName={network.kind === 'company' ? scopeName : network.sedeName}
              periodShortLabel={period}
              model={network.model}
              view={network.view}
              selection={selection}
              compareMode={false}
              compareColors={NO_COMPARE}
              canAddCompare={false}
              onSelect={handleSelect}
              onToggleCompare={IGNORE}
              onClearSelection={() => setPicked({ context, selection: NONE })}
              labels={network.kind === 'company' ? copy.sedesLabels : copy.sedeLabels}
              minColumnWidth={MIN_COLUMN_WIDTH}
              resourceText={copy.text}
            />
          ) : (
            <div className="flex h-[280px] flex-col items-center justify-center gap-3">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
              <p className="text-sm text-text-muted">Cargando datos...</p>
            </div>
          )}
          {/* Pie del lienzo, como en el Mapa de Red: leyenda e indicación, chicas y en gris */}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-4 pb-3">
            <NetworkLayerLegend layer={layer} text={copy.text} />
            <p className="inline-flex items-center gap-1.5 text-[11px] text-text-muted">
              <MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {hint}
            </p>
          </div>
        </div>
      )}
      {scope.withoutPanels.length > 0 && (
        <p className="px-5 pt-2 text-[11px] text-text-muted">
          {copy.noneActive}: {scope.withoutPanels.join(', ')}
        </p>
      )}
    </SectionCard>
  )
}
