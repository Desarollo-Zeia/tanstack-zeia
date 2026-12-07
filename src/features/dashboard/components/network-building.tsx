import { useMemo, useState, type ReactNode } from 'react'
import { Building2, MapPin, MapPinOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { childrenOf, levelLabelOf, type BuildingIndex, type BuildingPanel } from '../lib/building-layout'
import {
  absenceText,
  activeDistribution,
  buildingAbsences,
  defaultFloorId,
  floorIdOf,
  floorRootView,
  floorSummaries,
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

/** Un tablero que no está en el edificio, con sus puntos: el diagrama del Mapa de Red de un solo tablero. */
const PANEL_DIAGRAM_LABELS: NetworkDiagramLabels = {
  ...SEDE_DIAGRAM_LABELS,
  diagram: (name) => `${name} y sus puntos de monitoreo`,
}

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
 * edificio con sus tableros activos (los que mide la plataforma y los que
 * cuelgan de ellos según los unifilares) y, al lado, la red del piso abierto:
 * el piso arriba, sus tableros uno al lado del otro y los puntos de monitoreo
 * de cada uno debajo. Lo que no se puede ubicar en el edificio se lista con el
 * motivo. Sin planos de planta.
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
  const absences = useMemo(() => buildingAbsences(index, distribution, networkPanels), [index, distribution, networkPanels])
  const absentIds = useMemo(() => new Set(absences.flatMap((absence) => (absence.panel ? [absence.panel.id] : []))), [absences])
  const measuredKeys = useMemo(() => new Set(index.measured.keys()), [index])
  const totalKwh = networkPanels.reduce((sum, panel) => sum + (panel.status === 'ready' ? panel.kwh : 0), 0)

  const selectedId = selection.kind === 'panel' || selection.kind === 'point' ? selection.panelId : null
  const focusPanel = selectedId != null ? (networkPanels.find((panel) => panel.id === selectedId) ?? null) : null
  // Si no está en el edificio no se resalta nada (uno que usa el tablero de los planos de otro tampoco).
  const selectedKey = focusPanel && !absentIds.has(focusPanel.id) ? (index.codeByPanelId.get(focusPanel.id) ?? null) : null
  const selectedAbsence = focusPanel ? (absences.find((absence) => absence.panel?.id === focusPanel.id) ?? null) : null
  /** Piso de un tablero de la plataforma; null si no está en el edificio. */
  const floorOfPanel = (id: number | null) => (id == null || absentIds.has(id) ? null : floorIdOf(index, index.codeByPanelId.get(id)))

  // Piso abierto: el que se tocó, el de lo que se eligió en él o el de lo elegido en otro lado (el
  // detalle, otra sede, la URL). Al cerrar el detalle queda el que se veía; sin nada, el de entrada.
  const [opened, setOpened] = useState<OpenedFloor | null>(null)
  const [seenId, setSeenId] = useState(selectedId)
  if (seenId !== selectedId) {
    // Ajuste en el render (sin efecto): cambió lo elegido fuera del piso abierto.
    setSeenId(selectedId)
    if (opened?.forSelected !== selectedId) {
      const next = floorOfPanel(selectedId)
      const before = opened?.floor ?? floorOfPanel(seenId) ?? defaultFloorId(floors)
      setOpened(next != null ? { floor: next, forSelected: selectedId } : before != null ? { floor: before, forSelected: null } : null)
    }
  }
  // Si lo elegido no está en el edificio no se abre ningún piso (se explica por qué), salvo que se toque uno.
  const floorId = selectedAbsence
    ? opened != null && opened.forSelected === selectedId
      ? opened.floor
      : null
    : (opened?.floor ?? floorOfPanel(selectedId) ?? defaultFloorId(floors))
  const shownFloor = floorId != null ? (floors.find((floor) => floor.id === floorId) ?? null) : null
  const [hovered, setHovered] = useState<string | null>(null)

  const openFloor = (id: string) => setOpened({ floor: id, forSelected: selectedId })
  // Lo que se elige dentro del piso deja abierto el mismo piso (también uno sin medidor que mide otro piso).
  const selectInFloor = (next: NetworkSelection) => {
    const panelId = next.kind === 'panel' || next.kind === 'point' ? next.panelId : null
    if (floorId != null && panelId != null) setOpened({ floor: floorId, forSelected: panelId })
    onSelect(next)
  }
  const selectPanel = (panel: NetworkPanelNode) => onSelect({ kind: 'panel', panelId: panel.id })
  const labelOf = (key: string) => index.measured.get(key)?.name ?? index.panels.get(key)?.code ?? key

  // El piso como la red de una sede: el piso arriba y sus tableros uno al lado del otro, con sus
  // puntos debajo (sin bajar para ver el siguiente). Lo elegido en otro piso no atenúa este.
  const renderFloorNetwork = (floor: FloorSummary, notes: ReadonlyMap<number, readonly string[]>) => {
    const here = selection.kind === 'sede' || floor.measured.some((panel) => panel.id === selectedId)
    return (
      <NetworkMapDiagram
        sedeName={floor.level.label}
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
        labels={FLOOR_DIAGRAM_LABELS}
        columnNotes={notes}
      />
    )
  }

  // Un tablero que no está en el edificio, con sus puntos debajo.
  const renderPanel = (panel: NetworkPanelNode) => (
    <NetworkMapDiagram
      sedeName={panel.name}
      // Sin la sede arriba no se muestra el período.
      periodShortLabel=""
      model={{ ...EMPTY_NETWORK_MODEL, panels: [panel], totalKwh: panel.kwh, isComplete: panel.status !== 'loading' }}
      view={view}
      selection={selectedId === panel.id ? selection : NO_SELECTION}
      compareMode={compareMode}
      compareColors={compareColors}
      canAddCompare={canAddCompare}
      onSelect={selectInFloor}
      onToggleCompare={onToggleCompare}
      onClearSelection={() => onSelect(NO_SELECTION)}
      showSede={false}
      labels={PANEL_DIAGRAM_LABELS}
    />
  )

  const dependents = distribution.measuredBy.size
  const floorsWithPanels = distribution.levelIds.length
  const isSede = selection.kind === 'sede'

  return (
    <div className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Edificio · según los unifilares</p>
          <h2 className="truncate text-sm font-semibold text-foreground">{layout.name}</h2>
          <p className="text-[11px] text-text-muted">
            {networkPanels.length} {networkPanels.length === 1 ? 'tablero con medidor' : 'tableros con medidor'}
            {dependents > 0 && ` y ${dependents} sin medidor que ${dependents === 1 ? 'depende' : 'dependen'} de ellos`}
            {floorsWithPanels > 0 && `, en ${floorsWithPanels} ${floorsWithPanels === 1 ? 'piso' : 'pisos'}`}
            {absences.length > 0 && `. ${absences.length} no ${absences.length === 1 ? 'se pudo' : 'se pudieron'} ubicar en el edificio`}.
          </p>
        </div>
        {/* El resumen de la sede (consumo, potencia, ranking): en la red era la tarjeta de arriba */}
        <button
          type="button"
          onClick={() => onSelect(isSede ? NO_SELECTION : { kind: 'sede' })}
          aria-pressed={isSede}
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
            isSede
              ? 'border-primary bg-primary/5 text-foreground'
              : 'border-border bg-white text-text-secondary hover:border-primary/50 hover:text-foreground'
          )}
        >
          <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Resumen de la sede
        </button>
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
          notice={
            absences.length > 0 ? (
              <AbsenceList absences={absences} totalKwh={totalKwh} selectedId={selectedId} onSelectPanel={selectPanel} />
            ) : undefined
          }
          onHover={setHovered}
          onPick={openFloor}
        />
        <div className="min-w-0 space-y-3">
          {selectedAbsence && focusPanel && (
            <AbsenceCard absence={selectedAbsence} panel={focusPanel} totalKwh={totalKwh}>
              {renderPanel(focusPanel)}
            </AbsenceCard>
          )}
          {shownFloor && (
            <BuildingFloorDetail
              index={index}
              distribution={distribution}
              floor={shownFloor}
              totalKwh={totalKwh}
              renderNetwork={renderFloorNetwork}
              onSelectPanel={(panel) => selectInFloor({ kind: 'panel', panelId: panel.id })}
              onOpenFloor={openFloor}
            />
          )}
        </div>
      </div>

      <p className="mt-3 text-[11px] text-text-muted">Fuente: {layout.source}. Piloto: los datos están en el frontend.</p>
    </div>
  )
}

// ─── Lo que no está en el edificio ──────────────────────────────────────────

/** "21.18 kWh · 0.6%"; null mientras carga, si falló o si no tiene medidor. */
function panelValue(panel: NetworkPanelNode | null, totalKwh: number): string | null {
  if (panel == null || panel.status !== 'ready') return null
  const share = totalKwh > 0 ? Math.min(100, (panel.kwh / totalKwh) * 100) : 0
  return `${formatKwh(panel.kwh)} kWh · ${formatShare(share)}`
}

interface AbsenceListProps {
  absences: BuildingAbsence[]
  /** kWh de toda la sede: base del % de cada tablero. */
  totalKwh: number
  selectedId: number | null
  /** Clic en uno: su detalle (el del tablero con medidor del que cuelga, si no tiene). */
  onSelectPanel: (panel: NetworkPanelNode) => void
}

/** Debajo del gemelo: los tableros activos que no están en él, cada uno con el motivo. */
function AbsenceList({ absences, totalKwh, selectedId, onSelectPanel }: AbsenceListProps) {
  return (
    <section aria-label="No están en el edificio" className="border-t border-border/60 px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">
        <MapPinOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        No están en el edificio ({absences.length})
      </p>
      <ul className="mt-1.5 space-y-1">
        {absences.map((absence) => {
          const target = absence.panel ?? absence.measuredBy
          const isSelected = absence.panel != null && absence.panel.id === selectedId
          const value = panelValue(absence.panel, totalKwh)
          const content = (
            <>
              <span className="flex items-baseline justify-between gap-3">
                <span className={cn('min-w-0 truncate text-[12px] font-semibold text-foreground', absence.panel == null && 'font-mono')}>
                  {absence.name}
                </span>
                {value ? (
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-text-secondary">{value}</span>
                ) : (
                  absence.panel?.status === 'loading' && <span className="h-3 w-14 shrink-0 animate-pulse rounded bg-muted" />
                )}
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-text-muted">{absenceText(absence)}</span>
            </>
          )
          return (
            <li key={absence.id}>
              {target ? (
                <button
                  type="button"
                  onClick={() => onSelectPanel(target)}
                  aria-pressed={absence.panel ? isSelected : undefined}
                  title={absence.panel ? undefined : `Su energía la mide ${target.name}: clic para ver su detalle`}
                  className={cn(
                    'block w-full rounded-md border px-2 py-1.5 text-left transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    isSelected ? 'border-primary/60 bg-primary/5' : 'border-transparent hover:bg-black/[0.03]'
                  )}
                >
                  {content}
                </button>
              ) : (
                <div className="px-2 py-1.5">{content}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Qué falta para ponerlo en su piso. */
function absenceHint(absence: BuildingAbsence): string {
  if (absence.reason === 'no-floor') return 'Para ponerlo en su piso, hay que indicar en los datos del edificio en qué piso está.'
  if (absence.reason === 'shared-code') return 'Si es otro tablero, su nombre en la plataforma tiene que llevar su propio código de los planos.'
  return 'Para ponerlo en su piso, su nombre en la plataforma tiene que llevar el código que tiene en los planos, o hay que agregarlo a los datos del edificio.'
}

interface AbsenceCardProps {
  absence: BuildingAbsence
  panel: NetworkPanelNode
  totalKwh: number
  /** El tablero con sus puntos de monitoreo. */
  children: ReactNode
}

/** En lugar del piso, si el tablero elegido no está en el edificio: por qué, qué falta y sus puntos. */
function AbsenceCard({ absence, panel, totalKwh, children }: AbsenceCardProps) {
  const value = panelValue(panel, totalKwh)
  return (
    <section aria-label={`${panel.name} no está en el edificio`} className="overflow-hidden rounded-xl border border-border/70 bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-border/60 px-3 py-2.5">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">
            <MapPinOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            No está en el edificio
          </p>
          <h3 className="mt-0.5 truncate text-sm font-semibold text-foreground">{panel.name}</h3>
        </div>
        {value ? (
          <span className="shrink-0 pt-3 font-mono text-[12px] font-semibold tabular-nums text-foreground">{value}</span>
        ) : (
          panel.status === 'loading' && <span className="mt-4 h-3 w-16 shrink-0 animate-pulse rounded bg-muted" />
        )}
      </div>
      <div className="space-y-1 px-3 py-2.5">
        <p className="text-[12.5px] text-text-secondary">{absenceText(absence)}</p>
        <p className="text-[11px] text-text-muted">{absenceHint(absence)}</p>
      </div>
      <div className="border-t border-border/60">{children}</div>
    </section>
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

/** Está medido o cuelga de uno medido: es de los que se muestran en el edificio. */
function isActiveKey(index: BuildingIndex, key: string): boolean {
  let current: string | undefined = key
  const seen = new Set<string>()
  while (current != null && !seen.has(current)) {
    if (index.measured.has(current)) return true
    seen.add(current)
    current = index.parentOf.get(current)
  }
  return false
}

/**
 * Dónde está lo elegido en la red: piso, de quién cuelga y a quién alimenta,
 * según los planos. Como en el edificio, solo nombra tableros activos (medidos
 * o que cuelgan de uno medido).
 */
export function BuildingLocationInsight({ index, panel, isPoint = false, onOpen }: BuildingLocationInsightProps) {
  const key = index.codeByPanelId.get(panel.id)
  const inPlans = key ? index.panels.get(key) : undefined
  const parentKey = key ? index.parentOf.get(key) : undefined
  const parent = parentKey && isActiveKey(index, parentKey) ? index.panels.get(parentKey) : undefined
  const children = key ? childrenOf(index, key) : []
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
