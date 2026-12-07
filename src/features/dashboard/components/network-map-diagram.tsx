import { useMemo, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react'
import { Building2, Check, ChevronDown, ChevronUp, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  MAX_COMPARE_POINTS,
  type NetworkMapModel,
  type NetworkPanelNode,
  type NetworkPointNode,
  type NetworkSelection,
} from '../lib/network-map'
import { TONE_COLORS, type NetworkLayerView, type NodeView } from '../lib/network-layers'
import { SEDE_DIAGRAM_LABELS, type NetworkDiagramLabels } from '../lib/network-diagram-labels'
import { ENERGY_NETWORK_TEXT, type NetworkResourceText } from '../lib/network-resource-text'
import {
  NETWORK_LAYOUT as L,
  branchPath,
  flowDuration,
  flowWidth,
  layoutNetworkMap,
  pointsLeft,
  spineX,
} from '../lib/network-map-layout'

const FLOW_STRONG = '#008C9B'

/** Puntos visibles por tablero antes de agrupar el resto en "+N puntos más". */
const MAX_VISIBLE_POINTS = 5

/** Barra de los puntos y borde izquierdo de los puntos, en px dentro de cada columna. */
const SPINE_X = spineX()
const POINTS_LEFT = pointsLeft()

const EMPTY_VIEW: NodeView = {
  value: null,
  unit: '',
  secondary: null,
  secondaryTone: 'muted',
  share: 0,
  tone: 'idle',
  dashed: true,
  badge: null,
  aria: 'sin datos',
}

/** En modo comparar no se enfoca nada: se eligen puntos de varios tableros a la vez. */
const NO_FOCUS: NetworkSelection = { kind: 'none' }

type RowItem =
  | { kind: 'point'; key: string; point: NetworkPointNode }
  | { kind: 'more'; key: string; hiddenCount: number; hiddenKwh: number; expanded: boolean }
  | { kind: 'skeleton'; key: string }
  | { kind: 'message'; key: string; text: string; tone: 'muted' | 'warning' }

function pointRows(panel: NetworkPanelNode, expanded: boolean, labels: NetworkDiagramLabels): RowItem[] {
  if (panel.status === 'loading') {
    return [0, 1, 2].map((i): RowItem => ({ kind: 'skeleton', key: `${panel.key}-skeleton-${i}` }))
  }
  if (panel.status === 'error') {
    return [{ kind: 'message', key: `${panel.key}-error`, text: labels.columnError, tone: 'warning' }]
  }
  if (panel.points.length === 0) {
    return [{ kind: 'message', key: `${panel.key}-empty`, text: labels.emptyColumn(panel), tone: 'muted' }]
  }

  // Solo se agrupa si oculta 2 o más puntos (no tiene sentido "+1 punto más").
  const collapsible = panel.points.length > MAX_VISIBLE_POINTS + 1
  const visible = collapsible && !expanded ? panel.points.slice(0, MAX_VISIBLE_POINTS) : panel.points
  const rows = visible.map((point): RowItem => ({ kind: 'point', key: point.key, point }))
  if (collapsible) {
    const hidden = panel.points.slice(MAX_VISIBLE_POINTS)
    rows.push({
      kind: 'more',
      key: `${panel.key}-more`,
      hiddenCount: hidden.length,
      hiddenKwh: hidden.reduce((sum, p) => sum + p.kwh, 0),
      expanded,
    })
  }
  return rows
}

/** Las filas de la columna: sus puntos y, al final, las notas de la columna (`columnNotes`). */
function buildRows(panel: NetworkPanelNode, expanded: boolean, labels: NetworkDiagramLabels, notes: readonly string[] = []): RowItem[] {
  const noteRows = notes.map((text, i): RowItem => ({ kind: 'message', key: `${panel.key}-note-${i}`, text, tone: 'muted' }))
  return [...pointRows(panel, expanded, labels), ...noteRows]
}

function strokeOf(view: NodeView): { color: string; dashed: boolean } {
  return { color: TONE_COLORS[view.tone], dashed: view.dashed }
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0))
}

function delay(ms: number): CSSProperties {
  return { animationDelay: `${Math.min(ms, 1000)}ms` }
}

function fillTint(view: NodeView): string {
  if (view.tone === 'peak') return 'rgba(231,29,54,0.07)'
  if (view.tone === 'warning') return 'rgba(255,107,53,0.09)'
  return 'rgba(0,183,202,0.08)'
}

function pct(value: number): string {
  return `${value}%`
}

/** Tramo recto de conductor: x en % del ancho del diagrama, y en px. */
interface Segment {
  key: string
  x1: string
  y1: number
  x2: string
  y2: number
}

interface NetworkMapDiagramProps {
  sedeName: string
  periodShortLabel: string
  model: NetworkMapModel
  view: NetworkLayerView
  selection: NetworkSelection
  /** Modo comparar: un clic en un punto lo agrega o lo quita de la comparación (no lo selecciona). */
  compareMode: boolean
  /** Color de cada punto en comparación (id → color), el mismo de la bandeja y la gráfica. */
  compareColors: ReadonlyMap<number, string>
  canAddCompare: boolean
  onSelect: (selection: NetworkSelection) => void
  onToggleCompare: (pointId: number) => void
  /** Clic en el fondo del mapa (fuera de los nodos): cierra el detalle. */
  onClearSelection: () => void
  /**
   * Sin la sede ni la barra principal: los tableros arriba y sus puntos debajo
   * (la vista Edificio dibuja así la red del tablero elegido, junto al plano).
   */
  showSede?: boolean
  /** Nombres de cada nivel: una sede (por defecto) o todas las sedes juntas. */
  labels?: NetworkDiagramLabels
  /**
   * Ancho mínimo de cada columna antes de que el diagrama se desplace en horizontal.
   * Por defecto, el del Mapa de Red; el mapa del Dashboard General, más angosto, usa menos.
   */
  minColumnWidth?: number
  /**
   * Filas de texto al final de cada columna, por id de tablero (en el edificio, lo
   * que cuelga de ese tablero sin medidor propio). Sin esto, ninguna.
   */
  columnNotes?: ReadonlyMap<number, readonly string[]>
  /** Unidad y palabras de la red: la eléctrica por defecto; el Dashboard General también dibuja la de agua. */
  resourceText?: NetworkResourceText
}

/** Sin sede: los tableros empiezan arriba del todo. */
const PANELS_ONLY_LAYOUT = { ...L, sedeHeight: 0, trunkLength: 0, feederLength: 0 }

/**
 * Diagrama de arriba hacia abajo: la sede, la barra principal, una columna por
 * tablero y sus puntos de medición debajo. La geometría está en `network-map-layout`.
 */
export function NetworkMapDiagram({
  sedeName,
  periodShortLabel,
  model,
  view,
  selection,
  compareMode,
  compareColors,
  canAddCompare,
  onSelect,
  onToggleCompare,
  onClearSelection,
  showSede = true,
  labels = SEDE_DIAGRAM_LABELS,
  minColumnWidth,
  columnNotes,
  resourceText = ENERGY_NETWORK_TEXT,
}: NetworkMapDiagramProps) {
  const [hovered, setHovered] = useState<NetworkSelection | null>(null)
  // Solo guarda lo que el usuario abrió o cerró a mano; si no, se decide solo.
  const [expandedOverrides, setExpandedOverrides] = useState<ReadonlyMap<number, boolean>>(() => new Map())

  const pointView = (point: NetworkPointNode) => view.points.get(point.key) ?? EMPTY_VIEW
  const panelView = (panel: NetworkPanelNode) => view.panels.get(panel.id) ?? EMPTY_VIEW

  const blocks = useMemo(
    () =>
      model.panels.map((panel) => {
        const hidden = panel.points.slice(MAX_VISIBLE_POINTS)
        // Se despliega solo si un punto agrupado está seleccionado, en comparación o destacado en la capa.
        const autoExpand = hidden.some((p) => {
          const tone = (view.points.get(p.key) ?? EMPTY_VIEW).tone
          return (
            (selection.kind === 'point' && selection.pointKey === p.key) ||
            (p.id != null && compareColors.has(p.id)) ||
            tone === 'peak' ||
            tone === 'warning'
          )
        })
        const expanded = expandedOverrides.get(panel.id) ?? autoExpand
        return { panel, rows: buildRows(panel, expanded, labels, columnNotes?.get(panel.id)) }
      }),
    [model.panels, expandedOverrides, selection, view.points, compareColors, labels, columnNotes]
  )

  const layout = useMemo(() => {
    const base = showSede ? L : PANELS_ONLY_LAYOUT
    return layoutNetworkMap(
      blocks.map((b) => ({ key: b.panel.key, rowCount: b.rows.length })),
      minColumnWidth != null ? { ...base, minColumnWidth } : base
    )
  }, [blocks, showSede, minColumnWidth])

  const setExpanded = (panelId: number, expanded: boolean) => {
    setExpandedOverrides((prev) => new Map(prev).set(panelId, expanded))
  }

  // Lo que se resalta: lo que está bajo el cursor o, si no, lo seleccionado.
  const active = compareMode ? NO_FOCUS : (hovered ?? selection)
  const focusPanelId = active.kind === 'panel' || active.kind === 'point' ? active.panelId : null
  const focusPointKey = active.kind === 'point' ? active.pointKey : null
  const isFocused = focusPanelId != null
  const focusIndex = isFocused ? blocks.findIndex((b) => b.panel.id === focusPanelId) : -1
  const focusBlock = focusIndex >= 0 ? blocks[focusIndex] : null
  const focusColumn = focusIndex >= 0 ? layout.columns[focusIndex] : null
  const focusStroke = focusBlock ? strokeOf(panelView(focusBlock.panel)) : null
  const focusColor = !focusStroke
    ? TONE_COLORS.flow
    : focusStroke.dashed
      ? TONE_COLORS.idle
      : focusStroke.color === TONE_COLORS.flow
        ? FLOW_STRONG
        : focusStroke.color

  const isPanelLit = (panelId: number) => !isFocused || panelId === focusPanelId
  // Dentro del tablero enfocado, si hay un punto enfocado se atenúan sus hermanos.
  const isRowLit = (panelId: number, rowKey: string) =>
    !isFocused || panelId !== focusPanelId || focusPointKey == null || rowKey === focusPointKey

  const sedeHasFlow = view.layer === 'consumo' ? model.totalKwh > 0 : view.sede.value != null

  // Tronco (sede → barra principal) y la barra, que sale del tronco hacia los dos lados.
  const trunk: Segment = { key: 'trunk', x1: '50%', y1: L.sedeHeight, x2: '50%', y2: layout.busY }
  const busSegments: Segment[] = [
    trunk,
    { key: 'bus-start', x1: '50%', y1: layout.busY, x2: pct(layout.busStartPct), y2: layout.busY },
    { key: 'bus-end', x1: '50%', y1: layout.busY, x2: pct(layout.busEndPct), y2: layout.busY },
  ]
  // Tramo que alimenta al tablero enfocado: el tronco y la barra hasta su columna.
  const focusSegments: Segment[] = focusColumn
    ? [trunk, { key: 'bus-focus', x1: '50%', y1: layout.busY, x2: pct(focusColumn.centerPct), y2: layout.busY }]
    : []

  const handleBackgroundClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (selection.kind === 'none') return
    if (event.target instanceof Element && event.target.closest('button')) return
    onClearSelection()
  }

  return (
    // El lienzo (borde y fondo punteado) lo pone la página, que suma la leyenda al pie.
    <div className="overflow-x-auto p-4" onClick={handleBackgroundClick}>
      <div
        className="relative mx-auto"
        style={{ height: layout.height, minWidth: layout.minWidth, maxWidth: layout.maxWidth }}
        role="group"
        aria-label={labels.diagram(sedeName)}
        onMouseLeave={() => setHovered(null)}
      >
        {/* ── Conductores: tronco, barra principal y alimentadores ─────── */}
        {showSede && (
          <>
        <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <g className="transition-opacity duration-300" style={{ opacity: isFocused ? 0.3 : 1 }}>
            {/* El halo va en un solo grupo: donde se juntan los tramos no se oscurece */}
            <g opacity={0.16}>
              {busSegments.map((s) => (
                <line key={s.key} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={TONE_COLORS.flow} strokeWidth={18} strokeLinecap="round" />
              ))}
            </g>
            {busSegments.map((s) => (
              <line key={s.key} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={TONE_COLORS.flow} strokeWidth={8} strokeLinecap="round" />
            ))}
            {sedeHasFlow &&
              busSegments.map((s) => (
                <line
                  key={s.key}
                  x1={s.x1}
                  y1={s.y1}
                  x2={s.x2}
                  y2={s.y2}
                  className="network-flow"
                  stroke="#FFFFFF"
                  strokeOpacity={0.85}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  style={{ animationDuration: '1.3s' }}
                />
              ))}
          </g>

          {/* Tramo que alimenta al tablero enfocado */}
          {focusSegments.map((s) => (
            <g key={s.key}>
              <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={focusColor} strokeWidth={8} strokeLinecap="round" />
              {focusStroke && !focusStroke.dashed && (
                <line
                  x1={s.x1}
                  y1={s.y1}
                  x2={s.x2}
                  y2={s.y2}
                  className="network-flow"
                  stroke="#FFFFFF"
                  strokeOpacity={0.9}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  style={{ animationDuration: '1.1s' }}
                />
              )}
            </g>
          ))}

          {blocks.map(({ panel }, i) => {
            const column = layout.columns[i]
            const pv = panelView(panel)
            const stroke = strokeOf(pv)
            const width = stroke.dashed ? 2 : flowWidth(pv.share, 2.5, 12)
            const lit = isPanelLit(panel.id)
            const x = pct(column.centerPct)

            return (
              <g key={panel.key} className="transition-opacity duration-300" style={{ opacity: lit ? 1 : 0.2 }}>
                <line
                  x1={x}
                  y1={layout.busY}
                  x2={x}
                  y2={layout.panelTop}
                  stroke={stroke.color}
                  strokeWidth={width}
                  strokeDasharray={stroke.dashed ? '4 5' : undefined}
                />
                {!stroke.dashed && lit && (
                  <line
                    x1={x}
                    y1={layout.busY}
                    x2={x}
                    y2={layout.panelTop}
                    className="network-flow"
                    stroke="#FFFFFF"
                    strokeOpacity={0.85}
                    strokeWidth={Math.max(1.5, width * 0.32)}
                    strokeLinecap="round"
                    style={{ animationDuration: flowDuration(pv.share) }}
                  />
                )}
                {/* Bornes: derivación en la barra y entrada del tablero */}
                <circle cx={x} cy={layout.busY} r={5} fill="#FFFFFF" stroke={stroke.color} strokeWidth={2.5} />
                <circle cx={x} cy={layout.panelTop} r={4} fill="#FFFFFF" stroke={stroke.color} strokeWidth={2} />
              </g>
            )
          })}

          {/* Bornes de la acometida y del empalme tronco–barra */}
          <circle cx="50%" cy={L.sedeHeight} r={6} fill="#FFFFFF" stroke={TONE_COLORS.flow} strokeWidth={3} />
          <circle cx="50%" cy={layout.busY} r={6} fill="#FFFFFF" stroke={TONE_COLORS.flow} strokeWidth={3} />
        </svg>

        {/* ── Sede (acometida) ────────────────────────────────────────── */}
        <div className="absolute inset-x-0 top-0 flex justify-center">
          <button
            type="button"
            onClick={() => onSelect({ kind: 'sede' })}
            onMouseEnter={() => setHovered(null)}
            aria-pressed={selection.kind === 'sede'}
            aria-label={`${labels.root} ${sedeName}: ${view.sede.value ? `${view.sede.value} ${view.sede.unit}` : 'cargando'}${view.sede.caption ? `, ${view.sede.caption}` : ''}${labels.rootHint ? `. ${labels.rootHint}` : ''}`}
            title={labels.rootHint}
            className={cn(
              'network-node-in relative flex w-full items-center gap-3 rounded-xl bg-primary px-4 text-left text-white shadow-medium transition-shadow duration-300',
              'hover:shadow-glow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
              selection.kind === 'sede' && 'ring-2 ring-primary/40 ring-offset-2'
            )}
            style={{ maxWidth: L.sedeWidth, height: L.sedeHeight }}
          >
            {view.sede.badge && (
              <span className="absolute -top-2.5 right-3 rounded-full bg-danger px-2 py-0.5 text-[10px] font-semibold text-white shadow-soft">
                {view.sede.badge}
              </span>
            )}
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/20">
              <Building2 className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span
                className="block truncate text-[10px] font-semibold uppercase tracking-[0.18em] text-white/75"
                title={`${labels.root} · ${periodShortLabel}`}
              >
                {labels.root} · {periodShortLabel}
              </span>
              <span className="block truncate text-base font-semibold leading-tight" title={sedeName}>
                {sedeName}
              </span>
              {view.sede.caption && (
                <span className="block truncate text-[11px] font-medium text-white/85">{view.sede.caption}</span>
              )}
            </span>
            <span className="shrink-0 text-right">
              {view.sede.value != null ? (
                <span className="block font-mono text-xl font-bold leading-tight tabular-nums">{view.sede.value}</span>
              ) : view.isLoading ? (
                <span className="block h-6 w-20 animate-pulse rounded bg-white/25" />
              ) : (
                <span className="block font-mono text-xl font-bold leading-tight text-white/70">—</span>
              )}
              <span className="block text-[10px] font-semibold tracking-wider text-white/75">{view.sede.unit}</span>
            </span>
          </button>
        </div>
          </>
        )}

        {/* ── Una columna por tablero, con sus puntos debajo ──────────── */}
        {blocks.map(({ panel, rows }, i) => {
          const column = layout.columns[i]
          const pv = panelView(panel)
          const lit = isPanelLit(panel.id)
          const stroke = strokeOf(pv)
          const isPanelSelected = selection.kind === 'panel' && selection.panelId === panel.id
          const panelDelay = i * 60
          const isDanger = pv.tone === 'peak'
          // De abajo hacia arriba: el tramo de barra bajo el tablero lo dibuja el primer punto
          // (el de más consumo) y la barra se va afinando hacia abajo.
          const branches = rows.map((row, j) => ({ row, rowLayout: column.rows[j] })).reverse()

          return (
            <div
              key={panel.key}
              className="absolute"
              style={{ left: pct(column.leftPct), width: pct(column.widthPct), top: layout.panelTop, height: column.height }}
            >
              {/* Barra de los puntos: baja del tablero y entra a cada punto */}
              <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
                <g className="transition-opacity duration-300" style={{ opacity: lit ? 1 : 0.2 }}>
                  {branches.map(({ row, rowLayout }) => {
                    const rv = row.kind === 'point' ? pointView(row.point) : EMPTY_VIEW
                    const rs = row.kind === 'more' ? { color: TONE_COLORS.flow, dashed: true } : strokeOf(rv)
                    const rowWidth = rs.dashed ? 1.5 : flowWidth(rv.share, 1.5, 7)
                    const rowLit = isRowLit(panel.id, row.key)
                    const d = branchPath(rowLayout.centerY)
                    return (
                      <g key={row.key} className="transition-opacity duration-300" style={{ opacity: rowLit ? 1 : 0.22 }}>
                        <path
                          d={d}
                          fill="none"
                          stroke={rs.color}
                          strokeWidth={rowWidth}
                          strokeDasharray={rs.dashed ? '3 4' : undefined}
                          strokeLinejoin="round"
                        />
                        {!rs.dashed && lit && rowLit && (
                          <path
                            d={d}
                            fill="none"
                            className="network-flow"
                            stroke="#FFFFFF"
                            strokeOpacity={0.85}
                            strokeWidth={Math.max(1, rowWidth * 0.35)}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            style={{ animationDuration: flowDuration(rv.share) }}
                          />
                        )}
                      </g>
                    )
                  })}
                  {/* Borne de salida del tablero */}
                  <circle cx={SPINE_X} cy={L.panelHeight} r={4} fill="#FFFFFF" stroke={stroke.color} strokeWidth={2} />
                </g>
              </svg>

              <button
                type="button"
                onClick={() => onSelect({ kind: 'panel', panelId: panel.id })}
                onMouseEnter={() => setHovered({ kind: 'panel', panelId: panel.id })}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered({ kind: 'panel', panelId: panel.id })}
                onBlur={() => setHovered(null)}
                aria-pressed={isPanelSelected}
                aria-label={`${labels.column} ${panel.name}: ${pv.aria}`}
                className={cn(
                  'network-node-in absolute flex flex-col rounded-xl border bg-card px-4 pb-3 pt-3.5 text-left shadow-soft',
                  'transition-[box-shadow,border-color,opacity] duration-300',
                  'hover:shadow-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  isPanelSelected
                    ? 'border-primary shadow-glow ring-2 ring-primary/30'
                    : isDanger
                      ? 'border-danger/40 hover:border-danger/60'
                      : pv.tone === 'warning'
                        ? 'border-warning/40 hover:border-warning/60'
                        : 'border-border hover:border-primary/40'
                )}
                style={{
                  left: L.columnPadding,
                  right: L.columnPadding,
                  top: 0,
                  height: L.panelHeight,
                  opacity: lit ? 1 : 0.45,
                  ...delay(panelDelay),
                }}
              >
                {/* Franja superior: por ahí entra el alimentador */}
                <span aria-hidden className="absolute inset-x-4 top-0 h-1 rounded-b-full" style={{ backgroundColor: stroke.color }} />
                {/* Etiqueta sobre el borde, a la derecha: el alimentador entra por el centro */}
                {pv.badge && (
                  <span
                    title={pv.badge}
                    className={cn(
                      'absolute -top-2.5 right-3 max-w-[calc(50%-1.25rem)] truncate rounded-full px-2 py-0.5 text-[10px] font-semibold text-white shadow-soft',
                      isDanger ? 'bg-danger' : 'bg-warning'
                    )}
                  >
                    {pv.badge}
                  </span>
                )}
                <span className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">
                  {labels.column}{panel.typeLabel ? ` · ${panel.typeLabel}` : ''}
                </span>
                <span className="mt-1 truncate text-sm font-semibold text-foreground" title={panel.name}>
                  {panel.name}
                </span>

                {panel.status === 'loading' || (pv.value == null && view.isLoading) ? (
                  <span className="mt-auto block space-y-1.5">
                    <span className="block h-5 w-24 animate-pulse rounded bg-muted" />
                    <span className="block h-1 w-full animate-pulse rounded bg-muted" />
                  </span>
                ) : pv.value == null ? (
                  <span
                    className={cn(
                      'mt-auto inline-flex items-center gap-1.5 text-xs font-medium',
                      pv.secondaryTone === 'warning' ? 'text-warning' : 'text-text-muted'
                    )}
                  >
                    {pv.secondaryTone === 'warning' && <TriangleAlert className="h-3.5 w-3.5" />}
                    {pv.secondary ?? 'Sin datos'}
                  </span>
                ) : (
                  <>
                    <span className="mt-auto flex items-baseline justify-between gap-2">
                      <span className="shrink-0 font-mono text-lg font-bold tabular-nums text-text-primary">
                        {pv.value} <span className="text-xs font-semibold">{pv.unit}</span>
                      </span>
                      {pv.secondary && (
                        <span
                          className={cn(
                            'truncate font-mono text-[11px] font-semibold tabular-nums',
                            pv.secondaryTone === 'warning' ? 'text-warning' : 'text-text-muted'
                          )}
                        >
                          {pv.secondary}
                        </span>
                      )}
                    </span>
                    <span className="mt-1.5 block h-1 w-full overflow-hidden rounded-full bg-muted">
                      <span
                        className="block h-full rounded-full transition-[width] duration-500"
                        style={{ width: `${clampPercent(pv.share * 100)}%`, backgroundColor: stroke.color }}
                      />
                    </span>
                  </>
                )}
              </button>

              {rows.map((row, j) => {
                const rl = column.rows[j]
                const rowStyle: CSSProperties = {
                  left: POINTS_LEFT,
                  right: L.columnPadding,
                  top: rl.top,
                  height: L.rowHeight,
                  ...delay(panelDelay + (j + 1) * 40),
                }

                if (row.kind === 'skeleton') {
                  return (
                    <div
                      key={row.key}
                      className="network-node-in absolute flex flex-col justify-center gap-1.5 rounded-lg border border-border bg-card px-3"
                      style={rowStyle}
                    >
                      <span className="block h-3 w-2/3 animate-pulse rounded bg-muted" />
                      <span className="block h-2.5 w-1/3 animate-pulse rounded bg-muted" />
                    </div>
                  )
                }

                if (row.kind === 'message') {
                  return (
                    <div
                      key={row.key}
                      className={cn(
                        'network-node-in absolute flex items-center gap-2 rounded-lg border border-dashed bg-card/80 px-3 text-xs',
                        row.tone === 'warning' ? 'border-warning/50 text-warning' : 'border-border text-text-muted'
                      )}
                      style={{ ...rowStyle, opacity: lit ? 1 : 0.45 }}
                    >
                      {row.tone === 'warning' && <TriangleAlert className="h-3.5 w-3.5 shrink-0" />}
                      {row.text}
                    </div>
                  )
                }

                if (row.kind === 'more') {
                  return (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => setExpanded(panel.id, !row.expanded)}
                      aria-expanded={row.expanded}
                      className={cn(
                        'network-node-in absolute flex items-center gap-3 rounded-lg border border-dashed border-border bg-card/80 px-3 text-left text-xs font-medium text-text-secondary',
                        'transition-[border-color,color,opacity] duration-300 hover:border-primary/50 hover:text-primary',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
                      )}
                      style={{ ...rowStyle, opacity: lit ? 1 : 0.45 }}
                    >
                      {row.expanded ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                      <span className="flex-1">{row.expanded ? 'Mostrar menos' : labels.moreRows(row.hiddenCount)}</span>
                      {!row.expanded && view.showHiddenTotals && (
                        <span className="font-mono tabular-nums text-text-muted">
                          {resourceText.formatValue(row.hiddenKwh)} {resourceText.unit}
                        </span>
                      )}
                    </button>
                  )
                }

                const { point } = row
                const rv = pointView(point)
                const rs = strokeOf(rv)
                const isSelected = !compareMode && selection.kind === 'point' && selection.pointKey === point.key
                const rowLit = lit && isRowLit(panel.id, point.key)
                const pointSelection: NetworkSelection = { kind: 'point', panelId: panel.id, pointKey: point.key }
                const canCompare = point.id != null && !point.isOtherLoads
                const compareColor = point.id != null ? compareColors.get(point.id) : undefined
                const isCompared = compareColor != null
                const compareBlocked = compareMode && (!canCompare || (!isCompared && !canAddCompare))
                const deviceLine = point.isOtherLoads ? 'Sin medición directa' : !point.isActive ? 'Inactivo' : point.deviceName
                // Sin cifra, el motivo va en la misma línea: no se repite si dice lo mismo.
                const deviceText = rv.value == null && rv.secondary === deviceLine ? null : deviceLine

                const handleClick = () => {
                  if (!compareMode) onSelect(pointSelection)
                  else if (canCompare && point.id != null) onToggleCompare(point.id)
                }

                const ariaLabel = !compareMode
                  ? `${labels.row} ${point.name}: ${rv.aria}`
                  : !canCompare
                    ? `${point.name}: sin medición directa, no se puede comparar`
                    : isCompared
                      ? `Quitar ${point.name} de la comparación`
                      : `Agregar ${point.name} a la comparación`

                return (
                  <button
                    key={row.key}
                    type="button"
                    onClick={handleClick}
                    onMouseEnter={() => setHovered(pointSelection)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(pointSelection)}
                    onBlur={() => setHovered(null)}
                    disabled={compareBlocked}
                    aria-pressed={compareMode ? isCompared : isSelected}
                    aria-label={ariaLabel}
                    title={
                      compareBlocked
                        ? canCompare
                          ? `Máximo ${MAX_COMPARE_POINTS} puntos en la comparación`
                          : 'Sin medición directa: no se puede comparar'
                        : undefined
                    }
                    className={cn(
                      'network-node-in absolute flex items-center overflow-hidden rounded-lg border bg-card pr-3 text-left',
                      compareMode && canCompare ? 'pl-10' : 'pl-3',
                      'transition-[box-shadow,border-color,opacity] duration-300 disabled:cursor-not-allowed',
                      'hover:shadow-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      isSelected ? 'border-primary shadow-glow ring-2 ring-primary/30' : !isCompared && 'border-border hover:border-primary/40',
                      point.isOtherLoads && !isSelected && 'border-dashed'
                    )}
                    style={{
                      ...rowStyle,
                      opacity: compareBlocked ? 0.45 : rowLit ? 1 : 0.4,
                      // El color del punto en la bandeja y la gráfica.
                      ...(compareColor ? { borderColor: compareColor, boxShadow: `0 0 0 1px ${compareColor}` } : null),
                    }}
                  >
                    {/* Relleno proporcional a la cifra de la capa */}
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 transition-[width] duration-500"
                      style={{ width: `${clampPercent(rv.share * 100)}%`, backgroundColor: fillTint(rv) }}
                    />
                    {/* Casilla de comparación (solo en modo comparar; toda la fila es el botón) */}
                    {compareMode && canCompare && (
                      <span
                        aria-hidden
                        className={cn(
                          'absolute left-3 top-1/2 flex h-[18px] w-[18px] -translate-y-1/2 items-center justify-center rounded-[5px] border-2 transition-colors',
                          isCompared ? 'text-white' : 'border-[#9AA4AA] bg-white'
                        )}
                        style={compareColor ? { borderColor: compareColor, backgroundColor: compareColor } : undefined}
                      >
                        {isCompared && <Check className="h-3 w-3" strokeWidth={3} />}
                      </span>
                    )}
                    <span className="relative min-w-0 flex-1">
                      {/* Línea 1: el nombre, con todo el ancho */}
                      <span className="flex items-center gap-2">
                        <span
                          aria-hidden
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={
                            rs.dashed
                              ? { border: `2px solid ${rs.color}`, backgroundColor: '#FFFFFF' }
                              : { backgroundColor: rs.color, boxShadow: `0 0 0 3px ${rs.color}26` }
                          }
                        />
                        <span className="min-w-0 truncate text-[13px] font-medium leading-tight text-foreground" title={point.name}>
                          {point.name}
                        </span>
                      </span>
                      {/* Línea 2: el medidor cede espacio a la cifra cuando la columna es angosta */}
                      <span className="mt-1 flex items-baseline gap-2 pl-[18px]">
                        <span
                          className="min-w-0 flex-1 truncate text-[11px] leading-tight text-text-muted"
                          title={deviceText ?? undefined}
                        >
                          {deviceText}
                        </span>
                        {view.isLoading && rv.value == null ? (
                          <span className="block h-3 w-14 shrink-0 animate-pulse rounded bg-muted" />
                        ) : rv.value == null ? (
                          // Sin cifra en esta capa: solo el motivo, sin un "—" suelto.
                          <span
                            className={cn(
                              'max-w-[75%] shrink-0 truncate text-[11px] leading-tight',
                              rv.secondaryTone === 'warning' ? 'font-semibold text-warning' : 'text-text-muted'
                            )}
                          >
                            {rv.secondary ?? 'Sin datos'}
                          </span>
                        ) : (
                          <span className="flex min-w-0 max-w-[80%] shrink-0 items-baseline gap-1.5">
                            <span className="shrink-0 font-mono text-[13px] font-semibold leading-tight tabular-nums text-text-primary">
                              {rv.value} <span className="text-[10px]">{rv.unit}</span>
                            </span>
                            {rv.secondary && (
                              <span
                                className={cn(
                                  'min-w-0 truncate font-mono text-[11px] leading-tight tabular-nums',
                                  rv.secondaryTone === 'warning' ? 'font-semibold text-warning' : 'text-text-muted'
                                )}
                              >
                                {rv.secondary}
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}
