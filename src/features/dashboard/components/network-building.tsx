import { useMemo, useState } from 'react'
import { ChevronRight, MapPin, MapPinOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { levelLabelOf, type BuildingIndex, type BuildingLevel, type BuildingPanel } from '../lib/building-layout'
import {
  NO_LEVEL_ROW,
  absenceText,
  activeDistribution,
  buildingAbsences,
  defaultFloorId,
  floorIdOf,
  floorRootView,
  floorSummaries,
  measuredFeeder,
  type BuildingAbsence,
  type FloorSummary,
} from '../lib/building-feeders'
import type { CurrencyCost } from '../lib/network-cost'
import { EMPTY_NETWORK_MODEL, formatKwh, formatShare, type NetworkPanelNode, type NetworkSelection } from '../lib/network-map'
import type { NetworkLayerView } from '../lib/network-layers'
import { SEDE_DIAGRAM_LABELS, type NetworkDiagramLabels } from '../lib/network-diagram-labels'
import { BuildingFloorDetail } from './network-building-feeders'
import { BuildingTwin } from './network-building-twin'
import { NetworkMapDiagram } from './network-map-diagram'
import { DetailRow, InsightAction, InsightSection, MutedNote } from './network-map-ui'

/** El piso arriba de sus tableros, como la sede en la red; un clic abre el resumen de la sede. */
const FLOOR_DIAGRAM_LABELS: NetworkDiagramLabels = {
  ...SEDE_DIAGRAM_LABELS,
  root: 'Piso',
  rootHint: 'Ver el resumen de la sede',
  diagram: (name) => `${name}: sus tableros y puntos de monitoreo`,
}

/**
 * Los tableros con medidor que no tienen piso en los planos, juntos como si fueran
 * un piso más: arriba lo que suman (kWh y % de la sede) y sus tableros con sus puntos.
 */
const UNPLACED_DIAGRAM_LABELS: NetworkDiagramLabels = {
  ...FLOOR_DIAGRAM_LABELS,
  root: 'Sin piso en los planos',
}
const UNPLACED_LEVEL: BuildingLevel = { id: NO_LEVEL_ROW, label: 'Sin piso en los planos', plan: '' }
/** Nombre de la tarjeta de arriba de los tableros sin piso (su rótulo dice «Sin piso en los planos»). */
const UNPLACED_NAME = 'Tableros con medidor'

const NO_SELECTION: NetworkSelection = { kind: 'none' }

interface NetworkBuildingViewProps {
  index: BuildingIndex
  /** Tableros activos de la sede en la plataforma: son los que tienen medidor. */
  networkPanels: NetworkPanelNode[]
  /** Cifras de la capa elegida (consumo o costo) de cada tablero y punto: las mismas del Mapa de Red. */
  view: NetworkLayerView
  /** Cargos de energía de la sede por moneda: con la capa Costo, lo que le toca a cada piso. */
  energyCost: CurrencyCost[]
  /** Lo elegido (sede, tablero o punto): su piso se abre y su detalle va a la derecha. */
  selection: NetworkSelection
  /** Modo comparar: un clic en un punto lo agrega o lo quita de la comparación. */
  compareMode: boolean
  compareColors: ReadonlyMap<number, string>
  canAddCompare: boolean
  /** Período del mapa ("Hoy · 9 de noviembre"), al pie del gemelo. */
  periodLabel?: string
  /** Período corto ("Hoy", "7 días"), en la tarjeta del piso. */
  periodShortLabel: string
  onSelect: (selection: NetworkSelection) => void
  onToggleCompare: (pointId: number) => void
}

/** Piso abierto en el detalle. */
interface OpenedFloor {
  floor: string
  /** Lo elegido cuando se abrió: mientras siga elegido, el piso no cambia. */
  forSelected: number | null
}

/**
 * El Mapa de Red de las sedes con planos, en una sola vista: el gemelo del
 * edificio con sus tableros con medidor (los que mide la plataforma) y, al lado,
 * la red del piso abierto: el piso arriba, sus tableros uno al lado del otro y
 * los puntos de monitoreo de cada uno debajo. Los tableros sin medidor no se
 * muestran: si su circuito se mide, ya son puntos del tablero que los alimenta.
 * Un tablero con medidor sin piso en los planos se lista aparte, para no
 * esconder su consumo. Sin planos de planta.
 */
export function NetworkBuildingView({
  index,
  networkPanels,
  view,
  energyCost,
  selection,
  compareMode,
  compareColors,
  canAddCompare,
  periodLabel,
  periodShortLabel,
  onSelect,
  onToggleCompare,
}: NetworkBuildingViewProps) {
  const { layout } = index
  const distribution = useMemo(() => activeDistribution(index, networkPanels), [index, networkPanels])
  const floors = useMemo(() => floorSummaries(index, distribution), [index, distribution])
  const absences = useMemo(() => buildingAbsences(index, networkPanels), [index, networkPanels])
  const absentIds = useMemo(() => new Set(absences.map((absence) => absence.panel.id)), [absences])
  const measuredKeys = useMemo(() => new Set(index.measured.keys()), [index])
  const totalKwh = networkPanels.reduce((sum, panel) => sum + (panel.status === 'ready' ? panel.kwh : 0), 0)
  // Los tableros con medidor sin piso en los planos, como un piso más: suman en el total de la sede.
  const unplaced = useMemo((): FloorSummary | null => {
    if (absences.length === 0) return null
    const measured = absences.map((absence) => absence.panel)
    return {
      id: NO_LEVEL_ROW,
      level: UNPLACED_LEVEL,
      keys: [],
      measured,
      kwh: measured.reduce((sum, panel) => sum + (panel.status === 'ready' ? panel.kwh : 0), 0),
      isLoading: measured.some((panel) => panel.status === 'loading'),
      fedFromSede: true,
      linkedFloors: [],
    }
  }, [absences])
  const entryFloorId = defaultFloorId(unplaced ? [...floors, unplaced] : floors)

  const selectedId = selection.kind === 'panel' || selection.kind === 'point' ? selection.panelId : null
  const focusPanel = selectedId != null ? (networkPanels.find((panel) => panel.id === selectedId) ?? null) : null
  // Si no tiene piso no se resalta nada en el edificio (uno que usa el tablero de los planos de otro tampoco).
  const selectedKey = focusPanel && !absentIds.has(focusPanel.id) ? (index.codeByPanelId.get(focusPanel.id) ?? null) : null
  /** Piso de un tablero de la plataforma: `NO_LEVEL_ROW` si no tiene piso en los planos. */
  const floorOfPanel = (id: number | null) =>
    id == null ? null : absentIds.has(id) ? NO_LEVEL_ROW : floorIdOf(index, index.codeByPanelId.get(id))

  // Piso abierto: el que se tocó, el de lo que se eligió en él o el de lo elegido en otro lado (el
  // detalle, otra sede, la URL). Al cerrar el detalle queda el que se veía; sin nada, el de entrada.
  const [opened, setOpened] = useState<OpenedFloor | null>(null)
  const [seenId, setSeenId] = useState(selectedId)
  if (seenId !== selectedId) {
    // Ajuste en el render (sin efecto): cambió lo elegido fuera del piso abierto.
    setSeenId(selectedId)
    if (opened?.forSelected !== selectedId) {
      const next = floorOfPanel(selectedId)
      const before = opened?.floor ?? floorOfPanel(seenId) ?? entryFloorId
      setOpened(next != null ? { floor: next, forSelected: selectedId } : before != null ? { floor: before, forSelected: null } : null)
    }
  }
  const wanted = opened?.floor ?? floorOfPanel(selectedId) ?? entryFloorId
  // Si ya no hay tableros sin piso (cambió la sede o los datos), se abre el de entrada.
  const floorId = wanted === NO_LEVEL_ROW && !unplaced ? entryFloorId : wanted
  const shownFloor = floorId === NO_LEVEL_ROW ? unplaced : floorId != null ? (floors.find((floor) => floor.id === floorId) ?? null) : null
  const [hovered, setHovered] = useState<string | null>(null)

  const openFloor = (id: string) => setOpened({ floor: id, forSelected: selectedId })
  // Lo que se elige dentro del piso deja abierto el mismo piso.
  const selectInFloor = (next: NetworkSelection) => {
    const panelId = next.kind === 'panel' || next.kind === 'point' ? next.panelId : null
    if (floorId != null && panelId != null) setOpened({ floor: floorId, forSelected: panelId })
    onSelect(next)
  }
  const labelOf = (key: string) => index.measured.get(key)?.name ?? index.panels.get(key)?.code ?? key

  // El piso como la red de una sede: el piso arriba y sus tableros uno al lado del otro, con sus
  // puntos debajo (sin bajar para ver el siguiente). Lo elegido en otro piso no atenúa este.
  const renderFloorNetwork = (floor: FloorSummary, notes: ReadonlyMap<number, readonly string[]>) => {
    const here = selection.kind === 'sede' || floor.measured.some((panel) => panel.id === selectedId)
    const isUnplaced = floor.id === NO_LEVEL_ROW
    return (
      <NetworkMapDiagram
        sedeName={isUnplaced ? UNPLACED_NAME : floor.level.label}
        periodShortLabel={periodShortLabel}
        model={{ ...EMPTY_NETWORK_MODEL, panels: floor.measured, totalKwh: floor.kwh, isComplete: !floor.isLoading }}
        view={{ ...view, sede: floorRootView(floor, totalKwh, view, energyCost) }}
        selection={here ? selection : NO_SELECTION}
        compareMode={compareMode}
        compareColors={compareColors}
        canAddCompare={canAddCompare}
        onSelect={selectInFloor}
        onToggleCompare={onToggleCompare}
        onClearSelection={() => onSelect(NO_SELECTION)}
        labels={isUnplaced ? UNPLACED_DIAGRAM_LABELS : FLOOR_DIAGRAM_LABELS}
        columnNotes={notes}
      />
    )
  }

  const floorsWithPanels = distribution.levelIds.length

  return (
    <div className="p-4">
      {/* El resumen de la sede se abre con un clic en la tarjeta del piso, arriba de sus tableros */}
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Edificio · tableros con medidor</p>
        <h2 className="truncate text-sm font-semibold text-foreground">{layout.name}</h2>
        <p className="text-[11px] text-text-muted">
          {networkPanels.length} {networkPanels.length === 1 ? 'tablero con medidor' : 'tableros con medidor'}
          {floorsWithPanels > 0 && `, en ${floorsWithPanels} ${floorsWithPanels === 1 ? 'piso' : 'pisos'}`}
          {absences.length > 0 && ` y ${absences.length} sin piso en los planos`}.
        </p>
      </div>

      <div className="mt-3 grid items-start gap-4 min-[1100px]:grid-cols-[minmax(280px,2fr)_minmax(0,3fr)]">
        <BuildingTwin
          floors={floors}
          measuredKeys={measuredKeys}
          labelOf={labelOf}
          totalKwh={totalKwh}
          pinnedId={floorId}
          hoveredId={hovered}
          selectedKey={selectedKey}
          title={layout.name}
          periodLabel={periodLabel}
          banner={
            unplaced ? (
              <UnplacedStrip
                floor={unplaced}
                absences={absences}
                totalKwh={totalKwh}
                isOpen={floorId === NO_LEVEL_ROW}
                onOpen={() => openFloor(NO_LEVEL_ROW)}
              />
            ) : undefined
          }
          onHover={setHovered}
          onPick={openFloor}
        />
        <div className="min-w-0 space-y-3">
          {shownFloor && (
            <BuildingFloorDetail
              index={index}
              distribution={distribution}
              floor={shownFloor}
              totalKwh={totalKwh}
              renderNetwork={renderFloorNetwork}
            >
              {shownFloor.id === NO_LEVEL_ROW && <UnplacedReasons absences={absences} />}
            </BuildingFloorDetail>
          )}
        </div>
      </div>

      <p className="mt-3 text-[11px] text-text-muted">Fuente: {layout.source}. Piloto: los datos están en el frontend.</p>
    </div>
  )
}

// ─── Tableros con medidor sin piso en los planos ────────────────────────────

/** «TFC-BAF», «A y B», «A, B y 3 más». */
function namesText(names: string[]): string {
  if (names.length <= 2) return names.join(' y ')
  return `${names.slice(0, 2).join(', ')} y ${names.length - 2} más`
}

interface UnplacedStripProps {
  /** Los tableros sin piso juntos, como un piso. */
  floor: FloorSummary
  absences: BuildingAbsence[]
  /** kWh de toda la sede: base del %. */
  totalKwh: number
  isOpen: boolean
  onOpen: () => void
}

/**
 * Arriba del edificio, a la vista: los tableros con medidor que los planos no
 * ubican en ningún piso, con lo que suman en el total de la sede. Un clic los abre
 * a la derecha, como un piso.
 */
function UnplacedStrip({ floor, absences, totalKwh, isOpen, onOpen }: UnplacedStripProps) {
  const count = absences.length
  const share = totalKwh > 0 ? (floor.kwh / totalKwh) * 100 : 0
  const waiting = floor.isLoading && floor.kwh === 0
  const value = waiting ? null : `${formatKwh(floor.kwh)} kWh`
  const boards = count === 1 ? '1 tablero con medidor' : `${count} tableros con medidor`
  return (
    <div className="px-3 pt-3">
      <button
        type="button"
        onClick={onOpen}
        aria-pressed={isOpen}
        aria-label={`Sin piso en los planos: ${boards}${value ? `, ${value}, ${formatShare(share)} del total de la sede` : ''}`}
        className={cn(
          'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
          // Abierto, como el piso abierto del edificio: borde lleno en el celeste de la marca.
          isOpen
            ? 'border-primary bg-primary/[0.08] shadow-soft'
            : 'border-dashed border-primary/50 bg-primary/[0.03] hover:border-primary hover:bg-primary/[0.06]'
        )}
      >
        <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <MapPinOff className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-semibold text-foreground">
            Sin piso en los planos <span className="font-normal text-text-muted">· {boards}</span>
          </span>
          <span className="block truncate text-[11px] text-text-muted">{namesText(absences.map((absence) => absence.name))}</span>
        </span>
        <span className="shrink-0 text-right">
          {value ? (
            <>
              <span className="block font-mono text-[13px] font-semibold tabular-nums text-foreground">{value}</span>
              <span className="block font-mono text-[10px] tabular-nums text-text-muted">{formatShare(share)} de la sede</span>
            </>
          ) : (
            <span className="block h-4 w-16 animate-pulse rounded bg-muted" />
          )}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      </button>
    </div>
  )
}

/** Qué falta para ponerlo en su piso. */
function absenceHint(absence: BuildingAbsence): string {
  if (absence.reason === 'no-floor') return 'Para ponerlo en su piso, hay que indicar en los datos del edificio en qué piso está.'
  if (absence.reason === 'shared-code') return 'Si es otro tablero, su nombre en la plataforma tiene que llevar su propio código de los planos.'
  return 'Para ponerlo en su piso, su nombre en la plataforma tiene que llevar el código que tiene en los planos, o hay que agregarlo a los datos del edificio.'
}

/** Debajo de sus tableros: por qué cada uno no tiene piso y qué falta para ubicarlo. */
function UnplacedReasons({ absences }: { absences: BuildingAbsence[] }) {
  return (
    <div className="border-t border-border/60 px-3 py-2.5">
      <p className="text-[12px] text-text-secondary">
        Tienen medidor y su consumo suma en el total de la sede, pero los planos no dicen en qué piso están.
      </p>
      <ul className="mt-1.5 space-y-1">
        {absences.map((absence) => (
          <li key={absence.id} className="text-[11px] leading-snug text-text-muted">
            <span className="font-semibold text-text-secondary">{absence.name}:</span> {absenceText(absence)} {absenceHint(absence)}
          </li>
        ))}
      </ul>
    </div>
  )
}

// ─── Sección "Ubicación" del detalle (tablero y punto) ──────────────────────

interface BuildingLocationInsightProps {
  index: BuildingIndex
  /** Tablero elegido, o el tablero donde está el medidor del punto elegido. */
  panel: NetworkPanelNode
  isPoint?: boolean
  /** Abre la vista Edificio; sin él (ya se está en esa vista) no hay acción. */
  onOpen?: () => void
}

/**
 * Dónde está lo elegido en la red: piso, de quién recibe energía y a quién
 * alimenta, según los planos. Como en el edificio, solo nombra tableros con
 * medidor (los sin medidor que haya en el medio se saltan).
 */
export function BuildingLocationInsight({ index, panel, isPoint = false, onOpen }: BuildingLocationInsightProps) {
  const key = index.codeByPanelId.get(panel.id)
  const inPlans = key ? index.panels.get(key) : undefined
  const measured = new Set(index.measured.keys())
  const parentKey = key ? measuredFeeder(index, measured, key) : undefined
  const parent = parentKey ? index.panels.get(parentKey) : undefined
  const children = key
    ? [...measured].flatMap((other) => {
        const child = other !== key && measuredFeeder(index, measured, other) === key ? index.panels.get(other) : undefined
        return child ? [child] : []
      })
    : []
  const at = (p: BuildingPanel) => `${p.code} · ${levelLabelOf(index, p)}`

  return (
    <InsightSection
      icon={MapPin}
      title="Ubicación"
      action={onOpen ? <InsightAction onClick={onOpen}>Ver en el edificio</InsightAction> : undefined}
    >
      {inPlans ? (
        <dl className="space-y-2 text-sm">
          {isPoint ? (
            <DetailRow label="Medidor en" value={`${panel.name} · ${levelLabelOf(index, inPlans)}`} />
          ) : (
            <>
              <DetailRow label="Piso" value={levelLabelOf(index, inPlans)} />
              {parent && <DetailRow label="Lo alimenta" value={at(parent)} />}
              {children.length > 0 && (
                <DetailRow
                  label="Alimenta a"
                  value={`${children
                    .slice(0, 3)
                    .map((child) => child.code)
                    .join(', ')}${children.length > 3 ? ` y ${children.length - 3} más` : ''}`}
                />
              )}
            </>
          )}
        </dl>
      ) : (
        <MutedNote>No encontramos «{panel.name}» en los planos del edificio.</MutedNote>
      )}
    </InsightSection>
  )
}
