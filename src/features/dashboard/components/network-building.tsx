import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronRight, List, MapPin, Network, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { loadFloorPlan } from '../data/buildings'
import {
  buildingPanelKey,
  chainOf,
  childrenOf,
  levelLabelOf,
  measuredBy,
  normalizePanelCode,
  type BuildingIndex,
  type BuildingLevel,
  type BuildingPanel,
} from '../lib/building-layout'
import { TONE_COLORS } from '../lib/network-layers'
import type { NetworkPanelNode } from '../lib/network-map'
import { DetailRow, InsightAction, InsightSection, MutedNote } from './network-map-ui'

const NO_LEVEL = '__sin-piso__'
const MEASURED = TONE_COLORS.flow
const PLAN_STROKE = '#B7C0C5'
const UNMEASURED = '#8E979C'

/** Sigla corta del nivel, como en los cortes de arquitectura: SS, P1… AZ. */
function levelTag(level: BuildingLevel): string {
  if (level.id === 'semisotano') return 'SS'
  if (level.id === 'azotea') return 'AZ'
  const n = level.id.match(/\d+/)
  return n ? `P${n[0]}` : level.label.slice(0, 2).toUpperCase()
}

function onActivate(handler: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      handler()
    }
  }
}

type LevelRow = { level: BuildingLevel | null; panels: BuildingPanel[] }

interface NetworkBuildingViewProps {
  index: BuildingIndex
  /** Tableros de la plataforma en la sede: son los que tienen medidor. */
  networkPanels: NetworkPanelNode[]
  /** Clave del tablero ubicado: el elegido o el de `?ubicar=`. */
  locatedKey: string | null
  /** Tablero con medidor elegido: en vez de la lista, su plano junto a su red (`focusDiagram`). */
  focusPanel: NetworkPanelNode | null
  focusDiagram: ReactNode
  /** Un tablero con medidor se elige: se ve su plano junto a su red. */
  onSelectPanel: (panel: NetworkPanelNode) => void
  /** Un tablero sin medidor solo se ubica en su plano. */
  onLocate: (code: string) => void
  onShowFullNetwork: () => void
  onClearSelection: () => void
}

/**
 * Vista Edificio, la entrada del Mapa de Red en las sedes con planos. Primero
 * la lista de pisos con sus tableros (resaltados los que mide la plataforma);
 * al elegir uno con medidor, la lista se oculta y quedan el plano de su piso y
 * su red (el tablero y los puntos de medición que salen de él), uno al lado del
 * otro. La lista vuelve con «Elegir otro tablero».
 */
export function NetworkBuildingView({
  index,
  networkPanels,
  locatedKey,
  focusPanel,
  focusDiagram,
  onSelectPanel,
  onLocate,
  onShowFullNetwork,
  onClearSelection,
}: NetworkBuildingViewProps) {
  const { layout, measured } = index
  // Piso abierto con un clic en su nombre (sin tablero elegido); si hay uno ubicado, manda su piso.
  const [floorId, setFloorId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  // Con un tablero elegido, la lista de pisos se puede volver a abrir a la izquierda del plano.
  const [pickerOpen, setPickerOpen] = useState(false)

  const located = locatedKey ? (index.panels.get(locatedKey) ?? null) : null
  const chain = useMemo(() => (locatedKey ? chainOf(index, locatedKey) : []), [index, locatedKey])
  const chainKeys = useMemo(() => new Set(chain.map(buildingPanelKey)), [chain])
  const planLevelId = located ? located.level : floorId

  const rows = useMemo((): LevelRow[] => {
    const byLevel = new Map<string, BuildingPanel[]>()
    for (const panel of layout.panels) {
      const id = panel.level ?? NO_LEVEL
      byLevel.set(id, [...(byLevel.get(id) ?? []), panel])
    }
    // Primero los que mide la plataforma; después, por código.
    const sorted = (list: BuildingPanel[]) =>
      [...list].sort(
        (a, b) =>
          Number(measured.has(buildingPanelKey(b))) - Number(measured.has(buildingPanelKey(a))) ||
          a.code.localeCompare(b.code, 'es')
      )
    const levels: LevelRow[] = layout.levels.map((level) => ({ level, panels: sorted(byLevel.get(level.id) ?? []) }))
    const loose = byLevel.get(NO_LEVEL)
    if (loose) levels.push({ level: null, panels: sorted(loose) })
    return levels
  }, [layout, measured])

  const q = normalizePanelCode(query)
  const matchesQuery = (panel: BuildingPanel) =>
    !q || buildingPanelKey(panel).includes(q) || (panel.label != null && normalizePanelCode(panel.label).includes(q))
  const searchMatches = q ? layout.panels.filter(matchesQuery) : []

  const pick = (panel: BuildingPanel) => {
    setPickerOpen(false)
    const network = measured.get(buildingPanelKey(panel))
    if (network) onSelectPanel(network)
    else onLocate(panel.code)
  }
  const selectNetworkPanel = (panel: NetworkPanelNode) => {
    setPickerOpen(false)
    onSelectPanel(panel)
  }
  const openFloor = (levelId: string) => {
    onClearSelection()
    setFloorId(levelId)
  }

  const search = (
    <SearchBox query={query} onQuery={setQuery} matches={searchMatches.length} onEnter={() => searchMatches[0] && pick(searchMatches[0])} />
  )
  const measuredList = (compact: boolean) => (
    <MeasuredPanels index={index} panels={networkPanels} focusId={focusPanel?.id ?? null} compact={compact} onSelect={selectNetworkPanel} />
  )
  const levels = (compact: boolean) => (
    <BuildingLevels
      index={index}
      rows={rows}
      chain={chain}
      locatedKey={locatedKey}
      planLevelId={planLevelId}
      dimmed={q ? (panel) => !matchesQuery(panel) : null}
      compact={compact}
      onPick={pick}
      onOpenFloor={openFloor}
    />
  )
  const plan = planLevelId ? (
    <FloorPlanPanel key={planLevelId} index={index} levelId={planLevelId} locatedKey={locatedKey} chainKeys={chainKeys} onPick={pick} />
  ) : (
    <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-dashed border-border bg-white/60 p-6 text-center">
      <p className="max-w-xs text-sm text-text-muted">
        <MapPin className="mx-auto mb-2 h-6 w-6 text-text-muted/50" aria-hidden="true" />
        {focusPanel && !located
          ? `«${focusPanel.name}» no figura en los planos del edificio: su red está al lado.`
          : located
            ? 'Los planos de planta no dicen en qué piso está este tablero.'
            : 'Elige un tablero con medidor para ver su plano y su red, uno sin medidor para ubicarlo, o el nombre de un piso para ver su plano.'}
      </p>
    </div>
  )
  const card = located ? <LocationCard index={index} panel={located} chain={chain} onPick={pick} /> : null

  // ─── Tablero con medidor elegido: plano y red, uno al lado del otro ─────
  if (focusPanel) {
    return (
      <div className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Edificio · {layout.name}</p>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: MEASURED }} />
              <span className="truncate">{focusPanel.name}</span>
              <span className="font-normal text-text-muted">· {located ? levelLabelOf(index, located) : 'no figura en los planos'}</span>
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen((open) => !open)}
              aria-expanded={pickerOpen}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                pickerOpen ? 'bg-primary text-white' : 'bg-black/[0.05] text-text-secondary hover:text-foreground'
              )}
            >
              {pickerOpen ? <X className="h-3.5 w-3.5" aria-hidden="true" /> : <List className="h-3.5 w-3.5" aria-hidden="true" />}
              {pickerOpen ? 'Ocultar tableros' : 'Elegir otro tablero'}
            </button>
            <button
              type="button"
              onClick={onShowFullNetwork}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-black/[0.05] px-2.5 text-[13px] font-medium text-text-secondary transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <Network className="h-3.5 w-3.5" aria-hidden="true" />
              Ver toda la red
            </button>
          </div>
        </div>

        <div
          className={cn(
            'mt-3 grid items-start gap-4',
            pickerOpen
              ? 'min-[1280px]:grid-cols-[17rem_minmax(0,1fr)_minmax(300px,380px)]'
              : 'min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]'
          )}
        >
          {pickerOpen && (
            <aside aria-label="Tableros del edificio" className="network-tray-in max-h-[75vh] space-y-3 overflow-y-auto rounded-xl border border-border/70 bg-white/90 p-3 scrollbar-thin">
              {search}
              {measuredList(true)}
              {levels(true)}
            </aside>
          )}
          <div className="min-w-0 space-y-3">
            {plan}
            {card}
          </div>
          <section aria-label={`Red de ${focusPanel.name}`} className="min-w-0 overflow-hidden rounded-xl border border-border/70 bg-white/80">
            <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
              <p className="text-[12px] font-semibold text-foreground">
                Red del tablero <span className="font-normal text-text-muted">· sus puntos de medición</span>
              </p>
              <span className="text-[10px] text-text-muted">{focusPanel.points.filter((p) => !p.isOtherLoads).length} puntos</span>
            </div>
            {focusDiagram}
          </section>
        </div>
        <Footer source={layout.source} />
      </div>
    )
  }

  // ─── Sin tablero con medidor elegido: la lista de pisos para elegir ────
  return (
    <div className="p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-text-muted">Edificio · según planos IIEE</p>
          <h2 className="truncate text-sm font-semibold text-foreground">{layout.name}</h2>
          <p className="text-[11px] text-text-muted">
            {layout.panels.length} tableros en {layout.levels.length} niveles. Elige uno{' '}
            <span className="font-semibold text-primary">con medidor</span> para ver su plano y su red.
          </p>
        </div>
        {search}
      </div>
      <div className="mt-3">{measuredList(false)}</div>
      <div className="mt-4 grid items-start gap-4 min-[1280px]:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {levels(false)}
        <section aria-label="Plano del piso" className="min-w-0 space-y-3 min-[1280px]:sticky min-[1280px]:top-0">
          {plan}
          {card}
        </section>
      </div>
      <Footer source={layout.source} />
    </div>
  )
}

// ─── Piezas de la vista ─────────────────────────────────────────────────────

function SearchBox({ query, onQuery, matches, onEnter }: { query: string; onQuery: (q: string) => void; matches: number; onEnter: () => void }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" aria-hidden="true" />
      <input
        type="search"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onEnter()
        }}
        placeholder="Buscar tablero (TE-P2.1)"
        aria-label="Buscar tablero en el edificio"
        className="h-8 w-full min-w-[14rem] rounded-lg border border-transparent bg-black/[0.05] pl-8 pr-2 font-mono text-[12px] text-foreground placeholder:font-sans placeholder:text-text-muted focus:border-primary/40 focus:bg-white focus:outline-none"
      />
      {query && (
        <p className="mt-1 whitespace-nowrap text-right text-[10px] text-text-muted">
          {matches === 0 ? 'Ningún tablero con ese código' : `${matches} ${matches === 1 ? 'coincide' : 'coinciden'} · Enter elige el primero`}
        </p>
      )}
    </div>
  )
}

/** Los tableros que mide la plataforma: la entrada directa, aunque no figuren en los planos. */
function MeasuredPanels({
  index,
  panels,
  focusId,
  compact,
  onSelect,
}: {
  index: BuildingIndex
  panels: NetworkPanelNode[]
  focusId: number | null
  compact: boolean
  onSelect: (panel: NetworkPanelNode) => void
}) {
  return (
    <div className={cn('flex gap-2', compact ? 'flex-col' : 'flex-wrap items-center')}>
      <span className="text-[11px] font-semibold text-text-secondary">Con medidor ({panels.length}):</span>
      {panels.map((panel) => {
        const key = index.codeByPanelId.get(panel.id)
        const inPlans = key ? index.panels.get(key) : undefined
        const isFocus = panel.id === focusId
        return (
          <button
            key={panel.id}
            type="button"
            onClick={() => onSelect(panel)}
            aria-pressed={isFocus}
            title={`Ver el plano y la red de ${panel.name}`}
            className={cn(
              'group inline-flex min-h-8 items-center gap-2 rounded-lg border px-2.5 py-1 text-left text-[12px] shadow-soft transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
              isFocus ? 'border-primary bg-primary text-white' : 'border-primary/40 bg-white hover:border-primary hover:bg-primary-light'
            )}
          >
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: isFocus ? '#FFFFFF' : MEASURED }} />
            <span className={cn('min-w-0 flex-1', compact && 'leading-tight')}>
              <span className={cn('font-semibold', !isFocus && 'text-foreground')}>{panel.name}</span>
              <span className={isFocus ? 'text-white/80' : 'text-text-muted'}> · {inPlans ? levelLabelOf(index, inPlans) : 'no figura en los planos'}</span>
            </span>
            <ArrowRight className={cn('h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5', isFocus ? 'text-white' : 'text-primary')} aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}

interface BuildingLevelsProps {
  index: BuildingIndex
  rows: LevelRow[]
  chain: BuildingPanel[]
  locatedKey: string | null
  planLevelId: string | null
  /** Con búsqueda: los que no coinciden se atenúan. */
  dimmed: ((panel: BuildingPanel) => boolean) | null
  /** Columna angosta (junto al plano): cada piso con sus tableros debajo, sin montante. */
  compact: boolean
  onPick: (panel: BuildingPanel) => void
  onOpenFloor: (levelId: string) => void
}

/** Corte del edificio: un renglón por piso con sus tableros. */
function BuildingLevels({ index, rows, chain, locatedKey, planLevelId, dimmed, compact, onPick, onOpenFloor }: BuildingLevelsProps) {
  const chainKeys = new Set(chain.map(buildingPanelKey))
  // Montante: de la fila del primer tablero de la cadena hasta la del tablero ubicado.
  const chainRows = compact ? [] : chain.map((p) => rows.findIndex((r) => (r.level?.id ?? null) === p.level)).filter((i) => i >= 0)
  const riserTop = chainRows.length > 1 ? Math.min(...chainRows) : -1
  const riserBottom = chainRows.length > 1 ? Math.max(...chainRows) : -1
  // La energía va del primero de la cadena hacia el ubicado: sube si el origen está más abajo.
  const flowsUp = chainRows.length > 1 && chainRows[0] > chainRows[chainRows.length - 1]

  return (
    <section aria-label="Corte del edificio por pisos" className={cn('overflow-hidden', !compact && 'rounded-xl border border-border/70 bg-white/80')}>
      {rows.map((row, i) => {
        const levelId = row.level?.id ?? NO_LEVEL
        const measuredHere = row.panels.filter((p) => index.measured.has(buildingPanelKey(p))).length
        const inRiser = i >= riserTop && i <= riserBottom
        const tapsRiser = chainRows.includes(i) && riserTop >= 0
        const isOpen = row.level != null && planLevelId === row.level.id
        return (
          <div
            key={levelId}
            className={cn(
              'relative border-b border-border/60 last:border-b-0',
              compact ? 'space-y-1.5 py-2' : 'grid grid-cols-[8rem_minmax(0,1fr)] gap-3 py-2.5 pr-3',
              isOpen && 'bg-primary/[0.05]'
            )}
          >
            {inRiser && (
              <svg className="pointer-events-none absolute inset-y-0 left-[13px] h-full w-2 overflow-visible" aria-hidden="true">
                <line x1="4" y1={flowsUp ? '100%' : '0'} x2="4" y2={flowsUp ? '0' : '100%'} stroke={MEASURED} strokeWidth="4" strokeLinecap="round" />
                <line
                  x1="4"
                  y1={flowsUp ? '100%' : '0'}
                  x2="4"
                  y2={flowsUp ? '0' : '100%'}
                  className="network-flow"
                  stroke="#FFFFFF"
                  strokeOpacity="0.9"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  style={{ animationDuration: '1.4s' }}
                />
              </svg>
            )}
            {row.level ? (
              <button
                type="button"
                onClick={() => onOpenFloor(row.level!.id)}
                aria-pressed={isOpen}
                title={`Ver el plano de ${row.level.label}`}
                className={cn('group relative flex items-start gap-2 text-left focus-visible:outline-none', compact ? 'pl-1' : 'pl-7')}
              >
                {tapsRiser && <span aria-hidden className="absolute left-[11px] top-2 h-3 w-3 rounded-full border-2 border-primary bg-white" />}
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span className="rounded bg-foreground px-1 py-px font-mono text-[9px] font-bold tracking-wider text-white">{levelTag(row.level)}</span>
                    <span className="text-[12px] font-semibold leading-tight text-foreground group-hover:text-primary group-focus-visible:text-primary">
                      {row.level.label}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-tight text-text-muted">
                    {row.panels.length} tableros{measuredHere > 0 ? ` · ${measuredHere} con medidor` : ''}
                  </span>
                </span>
              </button>
            ) : (
              <div className={compact ? 'pl-1' : 'pl-7'}>
                <span className="block text-[12px] font-semibold text-text-secondary">Sin piso</span>
                <span className="block text-[10px] leading-tight text-text-muted">no figuran en los planos de planta</span>
              </div>
            )}

            <div className={cn('flex flex-wrap content-start gap-1', compact && 'pl-1')}>
              {row.panels.length === 0 && <span className="text-[11px] text-text-muted">Sin tableros en los planos</span>}
              {row.panels.map((panel) => {
                const key = buildingPanelKey(panel)
                const network = index.measured.get(key)
                const isLocated = key === locatedKey
                const inChain = chainKeys.has(key)
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onPick(panel)}
                    aria-pressed={isLocated}
                    title={network ? `${panel.code}: con medidor (${network.name}). Clic para ver su plano y su red` : `${panel.code}: sin medidor. Clic para ubicarlo`}
                    className={cn(
                      'inline-flex h-6 max-w-full items-center gap-1 rounded-md border px-1.5 font-mono text-[10.5px] leading-none transition-[background-color,border-color,opacity,color] duration-200',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                      isLocated
                        ? 'border-primary bg-primary text-white shadow-glow'
                        : network
                          ? 'border-primary bg-primary-light font-semibold text-foreground shadow-soft hover:bg-primary hover:text-white'
                          : inChain
                            ? 'border-primary/70 bg-white text-foreground'
                            : 'border-dashed border-[#CDD3D6] text-text-muted hover:border-primary/50 hover:text-foreground',
                      dimmed?.(panel) && 'opacity-25'
                    )}
                  >
                    {network && (
                      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: isLocated ? '#FFFFFF' : MEASURED }} />
                    )}
                    <span className="truncate">{panel.code}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </section>
  )
}

/** Pie: leyenda y de dónde salen los datos, en gris y pequeño como el de la red. */
function Footer({ source }: { source: string }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-text-muted">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: MEASURED }} aria-hidden="true" />
        Con medidor: clic para ver su plano y su red
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full border border-dashed" style={{ borderColor: UNMEASURED }} aria-hidden="true" />
        Sin medidor: clic para ubicarlo en el plano
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-1 rounded-full" style={{ backgroundColor: MEASURED }} aria-hidden="true" />
        Montante: pisos por los que pasa su alimentación
      </span>
      <span className="basis-full">Fuente: {source}. Piloto: los datos están en el frontend.</span>
    </div>
  )
}

// ─── Plano del piso ─────────────────────────────────────────────────────────

interface FloorPlanPanelProps {
  index: BuildingIndex
  levelId: string
  locatedKey: string | null
  chainKeys: ReadonlySet<string>
  onPick: (panel: BuildingPanel) => void
}

function FloorPlanPanel({ index, levelId, locatedKey, chainKeys, onPick }: FloorPlanPanelProps) {
  const level = index.levels.get(levelId)
  const planId = level?.plan ?? ''
  const size = index.layout.plans[planId]
  // Cada plano es un archivo aparte (3 a 17 KB comprimido): se pide solo al abrir el piso.
  const plan = useQuery({
    queryKey: ['building-floor-plan', index.layout.id, planId],
    queryFn: () => loadFloorPlan(index.layout.id, planId),
    enabled: size != null,
    staleTime: Infinity,
  })

  if (!level || !size) return null
  const panels = index.layout.panels.filter((p) => p.level === levelId && p.pos)
  const r = Math.max(5, size.w / 120)
  // Encima de todo: el ubicado, después los medidos y su cadena.
  const weight = (p: BuildingPanel) => {
    const key = buildingPanelKey(p)
    return key === locatedKey ? 3 : index.measured.has(key) ? 2 : chainKeys.has(key) ? 1 : 0
  }
  const ordered = [...panels].sort((a, b) => weight(a) - weight(b))

  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
        <p className="text-[12px] font-semibold text-foreground">
          {level.label} <span className="font-normal text-text-muted">· plano de distribución de tableros</span>
        </p>
        <span className="text-[10px] text-text-muted">{panels.length} en el plano</span>
      </div>
      <div className="relative" style={{ aspectRatio: `${size.w} / ${size.h}` }}>
        {plan.isLoading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-primary border-t-transparent" />
          </div>
        )}
        {plan.isError && <p className="absolute inset-0 flex items-center justify-center text-xs text-warning">No se pudo cargar el plano</p>}
        <svg viewBox={`0 0 ${size.w} ${size.h}`} className="absolute inset-0 h-full w-full" role="img" aria-label={`Plano de ${level.label} con sus tableros`}>
          {plan.data && <path d={plan.data.d} fill="none" stroke={PLAN_STROKE} strokeWidth={1} vectorEffect="non-scaling-stroke" />}
          {ordered.map((panel) => {
            const key = buildingPanelKey(panel)
            const [cx, cy] = panel.pos!
            const network = index.measured.get(key)
            const isLocated = key === locatedKey
            const highlighted = isLocated || chainKeys.has(key) || network != null
            const select = () => onPick(panel)
            return (
              <g
                key={key}
                role="button"
                tabIndex={0}
                aria-label={`${panel.code}${network ? ', con medidor' : ', sin medidor'}`}
                onClick={select}
                onKeyDown={onActivate(select)}
                className="cursor-pointer focus:outline-none"
              >
                <title>{`${panel.code}${network ? ' · con medidor: clic para ver su red' : ''}`}</title>
                {isLocated && (
                  <circle cx={cx} cy={cy} r={r * 1.7} className="building-ping" fill="none" stroke={MEASURED} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isLocated ? r * 1.5 : network ? r * 1.3 : r}
                  fill={isLocated || network ? MEASURED : '#FFFFFF'}
                  stroke={highlighted ? MEASURED : UNMEASURED}
                  strokeWidth={highlighted ? 2.5 : 1.5}
                  vectorEffect="non-scaling-stroke"
                />
                {highlighted && (
                  <text
                    x={cx + r * 2}
                    y={cy + r * 0.9}
                    fontSize={r * (isLocated ? 2.8 : 2.2)}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight={isLocated || network ? 700 : 600}
                    fill={isLocated || network ? '#1C1C1E' : '#4D5A63'}
                    stroke="#FFFFFF"
                    strokeWidth={r * 0.8}
                    paintOrder="stroke"
                  >
                    {panel.code}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

// ─── Ficha del tablero ubicado ──────────────────────────────────────────────

interface LocationCardProps {
  index: BuildingIndex
  panel: BuildingPanel
  chain: BuildingPanel[]
  onPick: (panel: BuildingPanel) => void
}

function LocationCard({ index, panel, chain, onPick }: LocationCardProps) {
  const key = buildingPanelKey(panel)
  const own = index.measured.get(key)
  const upstream = own ? null : measuredBy(index, key)
  const children = childrenOf(index, key)
  const facts = [
    ['Tensión', panel.voltage],
    ['Potencia instalada', panel.pi],
    ['Máxima demanda', panel.md],
    ['Montaje', panel.mount],
  ].filter((fact): fact is [string, string] => fact[1] != null)

  return (
    <div className="animate-fade-in rounded-xl border border-border/70 bg-white p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label-executive">{levelLabelOf(index, panel)}</p>
          <h3 className="mt-0.5 truncate font-mono text-base font-semibold text-foreground">{panel.code}</h3>
          {panel.label && <p className="text-[11px] text-text-muted">En el plano dice «{panel.label}»</p>}
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
            own ? 'bg-primary-light text-primary' : 'bg-black/[0.05] text-text-secondary'
          )}
        >
          {own ? 'Con medidor' : 'Sin medidor'}
        </span>
      </div>

      {!own && (
        <>
          <p className="mt-2 text-[12px] leading-relaxed text-text-secondary">
            {upstream ? (
              <>
                No tiene medidor propio. Su energía pasa por <span className="font-mono font-semibold text-foreground">{upstream.panel.code}</span> (
                {levelLabelOf(index, upstream.panel)}), que sí lo tiene.
              </>
            ) : chain.length > 1 ? (
              'Ni este tablero ni los que lo alimentan tienen medidor en la plataforma.'
            ) : (
              'No tiene medidor en la plataforma.'
            )}
          </p>
          {upstream && <InsightAction onClick={() => onPick(upstream.panel)}>Ver el plano y la red de {upstream.network.name}</InsightAction>}
        </>
      )}

      <div className="mt-3">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Cómo le llega la energía</p>
        {chain.length > 1 ? (
          <ol className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1 text-[11px]">
            {chain.map((p, i) => {
              const isSelf = buildingPanelKey(p) === key
              return (
                <li key={buildingPanelKey(p)} className="inline-flex items-center gap-1">
                  {i > 0 && <ChevronRight className="h-3 w-3 text-text-muted" aria-hidden="true" />}
                  <button
                    type="button"
                    onClick={() => onPick(p)}
                    disabled={isSelf}
                    className={cn(
                      'rounded-md px-1.5 py-0.5 text-left transition-colors',
                      isSelf ? 'bg-primary-light text-foreground' : 'hover:bg-primary/5 hover:text-primary'
                    )}
                  >
                    <span className="font-mono font-semibold">{p.code}</span>
                    <span className="text-text-muted"> · {levelLabelOf(index, p)}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="mt-1 text-[11px] text-text-muted">
            {panel.feed ? `Según el unifilar: «${panel.feed}».` : 'Los unifilares no dicen qué tablero lo alimenta.'}
          </p>
        )}
        {chain.length > 1 && panel.feed && <p className="mt-1 text-[11px] text-text-muted">Según el unifilar: «{panel.feed}».</p>}
        {children.length > 0 && (
          <p className="mt-2 text-[11px] text-text-secondary">
            Alimenta a {children.length} {children.length === 1 ? 'tablero' : 'tableros'}:{' '}
            {children.slice(0, 6).map((child, i) => (
              <span key={buildingPanelKey(child)}>
                {i > 0 && ', '}
                <button type="button" onClick={() => onPick(child)} className="font-mono font-semibold text-foreground hover:text-primary hover:underline">
                  {child.code}
                </button>
              </span>
            ))}
            {children.length > 6 ? ` y ${children.length - 6} más` : ''}
          </p>
        )}
      </div>

      {facts.length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-border/60 pt-3 text-[11px]">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-text-muted">{label}</dt>
              <dd className="font-mono font-semibold text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {!panel.pos && panel.level && (
        <p className="mt-2 text-[11px] text-text-muted">No aparece en el plano de planta: el piso sale del unifilar.</p>
      )}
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

/** Dónde está lo elegido en la red: piso, de quién cuelga y a quién alimenta, según los planos. */
export function BuildingLocationInsight({ index, panel, isPoint = false, onOpen }: BuildingLocationInsightProps) {
  const key = index.codeByPanelId.get(panel.id)
  const inPlans = key ? index.panels.get(key) : undefined
  const parent = inPlans?.parent ? index.panels.get(normalizePanelCode(inPlans.parent)) : undefined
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
              <DetailRow label="Lo alimenta" value={parent ? at(parent) : 'Sin dato en los planos'} />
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
