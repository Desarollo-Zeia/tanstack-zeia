import { useMemo, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { MousePointerClick } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useInView } from '@/hooks/use-in-view'
import { useReducedMotion } from '@/hooks/use-reduced-motion'
import { isBelowGround, type BuildingLevel } from '../lib/building-layout'
import { floorName, floorValue, type FloorSummary } from '../lib/building-feeders'
import { buildTwin, heatAlpha, riserSpan, type StoreyKind, type TwinStoreyInput } from '../lib/building-twin'
import type { SolidPaths } from '../lib/iso-kit'
import { TONE_COLORS } from '../lib/network-layers'
import { formatKwh } from '../lib/network-map'
import './network-building-twin.css'

const FLOW = TONE_COLORS.flow
const IDLE = TONE_COLORS.idle

type Tone = 'hi' | 'mid' | 'lo' | 'faint'
type LineTone = Tone | 'lit' | 'flow'

/** Sólido extruido: relleno, caras sombreadas, tapa y contorno (como `Solid` de zeia-copilot-hackcis-2026, MIT). */
function Solid({ paths, tone = 'hi', crease = 'faint', halo = false, lit = false }: { paths: SolidPaths; tone?: Tone; crease?: Tone | 'none'; halo?: boolean; lit?: boolean }) {
  return (
    <g className="iso-solid" data-lit={lit ? '' : undefined}>
      {halo && <path className="iso-halo" d={paths.fill} />}
      <path className="iso-fill" d={paths.fill} />
      {paths.shades.map((d, shade) => (d ? <path key={shade} className="iso-shade" data-shade={shade} d={d} /> : null))}
      <path className="iso-top" d={paths.top} />
      {crease !== 'none' && paths.crease && <path className="iso-line" data-tone={crease} d={paths.crease} />}
      {crease !== 'none' && paths.bevel && <path className="iso-line" data-tone={crease} d={paths.bevel} />}
      <path className="iso-line iso-edge" data-tone={tone} d={paths.outline} />
    </g>
  )
}

function Line({ d, tone = 'lo', dashed = false, flow = false, className }: { d: string; tone?: LineTone; dashed?: boolean; flow?: boolean; className?: string }) {
  if (!d) return null
  return <path className={cn('iso-line', className)} data-tone={tone} data-dashed={dashed ? '' : undefined} data-flow={flow ? '' : undefined} d={d} />
}

function kindOf(level: BuildingLevel): StoreyKind {
  if (isBelowGround(level)) return 'basement'
  if (level.id === 'azotea' || /^azotea/i.test(level.label)) return 'roof'
  return 'storey'
}

interface BuildingTwinProps {
  /** Pisos del edificio de arriba hacia abajo (`floorSummaries`). */
  floors: FloorSummary[]
  /** Claves de los planos de los tableros con medidor: su luz va encendida. */
  measuredKeys: ReadonlySet<string>
  /** Nombre de un tablero para su tooltip. */
  labelOf: (key: string) => string
  /** kWh de toda la sede: base del % de cada piso. */
  totalKwh: number
  /** Piso abierto en el detalle. */
  pinnedId: string | null
  /** Piso bajo el cursor o con el foco del teclado: se abre (los de arriba suben). */
  hoveredId: string | null
  /** Clave del tablero elegido: su luz brilla más. */
  selectedKey: string | null
  title: string
  periodLabel?: string
  /** Debajo del edificio, antes del pie: lo que no se pudo ubicar. */
  notice?: ReactNode
  onHover: (id: string | null) => void
  onPick: (id: string) => void
}

/**
 * Gemelo del edificio: los pisos apilados en isométrico (de la azotea al
 * sótano), cada losa más celeste cuanto más consume, con sus tableros activos
 * contra la pared del fondo (luz encendida = con medidor). La energía entra por
 * la acometida y sube por el montante. Al pasar por un piso se abre (los de
 * arriba suben) y se marca el tramo del montante por el que le llega la
 * energía: desde la acometida y desde o hacia los pisos con los que se conecta
 * según los unifilares. Un clic lo abre en el detalle. Con la paleta de toda la
 * web: una tarjeta blanca como las demás. Inspirado en el gemelo eléctrico de
 * zeia-copilot-hackcis-2026 (MIT).
 */
export function BuildingTwin({
  floors,
  measuredKeys,
  labelOf,
  totalKwh,
  pinnedId,
  hoveredId,
  selectedKey,
  title,
  periodLabel,
  notice,
  onHover,
  onPick,
}: BuildingTwinProps) {
  const [inViewRef, inView] = useInView<HTMLElement>({ once: false })
  const reduced = useReducedMotion()
  const groups = useRef(new Map<string, SVGGElement>())

  // De abajo hacia arriba: así se dibujan (lo de arriba tapa a lo de abajo).
  const ordered = useMemo(() => [...floors].reverse(), [floors])
  const inputs = useMemo(
    (): TwinStoreyInput[] =>
      ordered.map((floor) => ({
        id: floor.id,
        kind: kindOf(floor.level),
        cabinets: floor.keys.map((key) => ({ key, measured: measuredKeys.has(key) })),
      })),
    [ordered, measuredKeys]
  )
  const model = useMemo(() => buildTwin(inputs), [inputs])
  const indexById = useMemo(() => new Map(ordered.map((floor, i) => [floor.id, i])), [ordered])

  const focusId = hoveredId ?? pinnedId
  const focusIndex = focusId != null ? (indexById.get(focusId) ?? -1) : -1
  const focused = ordered[focusIndex] ?? null
  const linked = focused ? focused.linkedFloors.flatMap((id) => (indexById.has(id) ? [indexById.get(id)!] : [])) : []
  const span = focused ? riserSpan(focusIndex, model.groundIndex, focused.fedFromSede, linked) : null
  const tapped = new Set(focused ? [focusIndex, ...linked] : [])
  const feedLit = focused != null && focused.fedFromSede

  const highest = Math.max(0, ...floors.map((floor) => floor.kwh))
  const activeCount = floors.reduce((sum, floor) => sum + floor.keys.length, 0)
  const readout = focused ? `${floorName(focused)} · ${floorValue(focused, totalKwh, true)}` : `Edificio · ${formatKwh(totalKwh)} kWh`

  const onKey = (event: KeyboardEvent, id: string, index: number) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onPick(id)
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const next = ordered[index + (event.key === 'ArrowUp' ? 1 : -1)]
      if (next) {
        onPick(next.id)
        groups.current.get(next.id)?.focus()
      }
    }
  }

  const storeyNodes = model.storeys.map((storey) => {
    const floor = ordered[storey.index]
    const id = floor.id
    const isPinned = id === pinnedId
    const isFocus = id === focusId
    const heat = floor.measured.length > 0 && highest > 0 ? floor.kwh / highest : null
    const lifted = focusIndex >= 0 && storey.index > focusIndex
    const riserLit = span != null && storey.index >= span[0] && storey.index < span[1]
    const tapLit = tapped.has(storey.index)
    const style = {
      '--heat-alpha': heat != null ? heatAlpha(heat) : 0,
      transform: lifted ? `translateY(${-model.lift}px)` : undefined,
    } as CSSProperties
    return (
      <g
        key={id}
        ref={(node) => {
          if (node) groups.current.set(id, node)
          else groups.current.delete(id)
        }}
        className="twin-storey"
        data-kind={storey.kind}
        data-pinned={isPinned || undefined}
        data-focus={isFocus || undefined}
        role="button"
        tabIndex={0}
        aria-pressed={isPinned}
        aria-label={`${floor.level.label}: ${floorValue(floor, totalKwh, true)}${
          floor.keys.length > 0 ? `, ${floor.keys.length} ${floor.keys.length === 1 ? 'tablero activo' : 'tableros activos'}` : ''
        }`}
        onPointerEnter={() => onHover(id)}
        onPointerLeave={() => onHover(null)}
        onFocus={() => onHover(id)}
        onBlur={() => onHover(null)}
        onClick={() => onPick(id)}
        onKeyDown={(event) => onKey(event, id, storey.index)}
        style={style}
      >
        <Solid paths={storey.slab} tone={isPinned ? 'hi' : 'mid'} crease="faint" lit={isPinned || isFocus} />
        <path className="twin-heat" d={storey.deck} />
        {floor.keys.length === 0 && <path className="twin-empty" d={storey.deck} />}
        {storey.hatch.map((d, i) => (
          <Line key={`h${i}`} d={d} tone="lo" />
        ))}
        <Solid paths={storey.backWall} tone="lo" crease="none" />
        <Solid paths={storey.sideWall} tone="lo" crease="none" />
        {storey.mullions.map((d, i) => (
          <Line key={`m${i}`} d={d} tone="faint" />
        ))}
        <Solid paths={storey.riser} tone={riserLit ? 'hi' : 'mid'} crease="none" />
        <Line d={storey.riserFlow} tone={riserLit ? 'lit' : 'flow'} flow className="twin-riser-flow" />
        <Line d={storey.tap} tone={tapLit ? 'lit' : 'faint'} flow={tapLit} />
        {storey.cabinets.map((cabinet) => (
          <g key={cabinet.key}>
            <title>{labelOf(cabinet.key)}</title>
            <Solid paths={cabinet.solid} tone={isFocus ? 'hi' : 'mid'} crease="none" lit={cabinet.key === selectedKey} />
            <Line d={cabinet.door} tone="faint" />
            <circle
              className="twin-led"
              data-on={cabinet.measured || undefined}
              data-selected={cabinet.key === selectedKey || undefined}
              cx={cabinet.led[0]}
              cy={cabinet.led[1]}
              r={1.6}
            />
          </g>
        ))}
        {storey.overflow > 0 && (
          <text className="twin-overflow" x={storey.overflowAt[0]} y={storey.overflowAt[1]}>
            +{storey.overflow}
          </text>
        )}
        {storey.frontParapet && storey.sideParapet && (
          <>
            <Solid paths={storey.sideParapet} tone="mid" crease="none" />
            <Solid paths={storey.frontParapet} tone="mid" crease="none" />
          </>
        )}
        <g className="twin-tag" transform={`translate(${storey.tag[0]} ${storey.tag[1]})`}>
          <path className="twin-tag-lead" d="M0 0h-16" />
          <text x={-20} y={-2} textAnchor="end" className="twin-tag-name">
            {floorName(floor)}
          </text>
          <text x={-20} y={11} textAnchor="end" className="twin-tag-value">
            {floorValue(floor, totalKwh)}
          </text>
        </g>
      </g>
    )
  })

  const { ground } = model
  const pulsePath = `${ground.feed}${ground.spine.replace(/^M/, 'L')}`

  return (
    <section ref={inViewRef} aria-label={`Edificio: ${title}`} className="twin min-w-0 overflow-hidden rounded-xl border border-border/70 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
        <p className="text-[12px] font-semibold text-foreground">
          Edificio <span className="font-normal text-text-muted">· sus pisos y tableros activos</span>
        </p>
        <span
          className="rounded-full bg-black/[0.05] px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-text-secondary"
          aria-live="polite"
        >
          {readout}
        </span>
      </div>

      <div className="px-2 pb-1 pt-3">
        <svg
          className="twin-svg"
          viewBox={`0 0 ${model.width} ${model.height}`}
          role="group"
          aria-label={`${title} por pisos: ${activeCount} ${activeCount === 1 ? 'tablero activo' : 'tableros activos'}. Cada losa es más celeste cuanto más consume.`}
        >
          <Solid paths={ground.pad} tone="lo" crease="faint" halo />
          <Line d={ground.spine} tone="faint" dashed />
          <Solid paths={ground.transformer} tone="mid" crease="faint" />
          {ground.fins.map((d, i) => (
            <Line key={`f${i}`} d={d} tone="lo" />
          ))}
          <Line d={ground.feed} tone={feedLit ? 'lit' : 'flow'} flow className="twin-feed" />

          {/* Bajo el terreno primero; el terreno los tiñe y después sube el edificio */}
          {storeyNodes.slice(0, model.groundIndex)}
          <path className="twin-grade" d={ground.plane} />
          <path className="iso-line" data-tone="lo" d={ground.rim} />
          {ground.ticks.map((d, i) => (
            <Line key={`t${i}`} d={d} tone="faint" />
          ))}
          {storeyNodes.slice(model.groundIndex)}

          {inView && !reduced && (
            <g className="twin-pulses" aria-hidden="true">
              {[0, 1.4, 2.8].map((delay) => (
                <circle key={delay} r={2.2} className="twin-pulse">
                  <animateMotion dur="4.2s" begin={`${delay}s`} repeatCount="indefinite" path={pulsePath} />
                </circle>
              ))}
            </g>
          )}
        </svg>
      </div>

      {notice}

      {/* Pie: período, leyenda e indicación, pequeños y en gris como el del mapa */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-t border-border/60 px-3 py-2 text-[11px] text-text-muted">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {periodLabel && <span className="font-medium text-text-secondary">{periodLabel}</span>}
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-5 rounded-full border border-border/70"
              style={{ background: 'linear-gradient(90deg, rgba(0, 183, 202, 0.06), rgba(0, 183, 202, 0.38))' }}
            />
            Más consumo, más celeste
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: FLOW }} />
            Con medidor
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: IDLE }} />
            Sin medidor: depende de uno medido
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-[3px] w-5" style={{ background: `repeating-linear-gradient(90deg, ${FLOW} 0 4px, transparent 4px 8px)` }} />
            Energía por el montante
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5">
          <MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Toca un piso para ver sus tableros y sus puntos
        </span>
      </div>
    </section>
  )
}
