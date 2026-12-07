import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { levelTag, type BuildingIndex } from '../lib/building-layout'
import { NO_LEVEL_ROW, floorValue, type ActiveDistribution, type FloorSummary } from '../lib/building-feeders'
import type { NetworkPanelNode } from '../lib/network-map'

interface BuildingFloorDetailProps {
  index: BuildingIndex
  distribution: ActiveDistribution
  floor: FloorSummary
  /** kWh de toda la sede: base del % del piso. */
  totalKwh: number
  /**
   * La red del piso, como el Mapa de Red: el piso arriba y, uno al lado del otro,
   * sus tableros con medidor con sus puntos debajo. Al final de cada columna van
   * sus `notes`: lo que cuelga de ese tablero sin medidor propio.
   */
  renderNetwork: (floor: FloorSummary, notes: ReadonlyMap<number, readonly string[]>) => ReactNode
  /** Clic en un tablero sin medidor que se mide desde otro piso: el detalle del que lo mide. */
  onSelectPanel: (panel: NetworkPanelNode) => void
  /** Clic en una conexión con otro piso: abre ese piso. */
  onOpenFloor: (floorId: string) => void
}

/**
 * Un piso con todo lo que cuelga de él, en una sola tarjeta: arriba el piso, sus
 * tableros con medidor en columnas con sus puntos de monitoreo debajo (el dibujo
 * del Mapa de Red) y los sin medidor al pie de la columna del que los mide. Los
 * que se miden desde otro piso van debajo, y al final, con qué pisos se conecta
 * según los unifilares.
 */
export function BuildingFloorDetail({ index, distribution, floor, totalKwh, renderNetwork, onSelectPanel, onOpenFloor }: BuildingFloorDetailProps) {
  const included = new Set(distribution.keys)
  const onFloor = new Set(floor.keys)
  const levelIds = new Set(index.layout.levels.map((level) => level.id))
  const floorOf = (key: string) => {
    const level = index.panels.get(key)?.level
    return level != null && levelIds.has(level) ? level : NO_LEVEL_ROW
  }
  const floorLabel = (id: string) => (id === NO_LEVEL_ROW ? 'sin piso en los planos' : (index.levels.get(id)?.label ?? id))
  const nameOf = (key: string) => index.measured.get(key)?.name ?? index.panels.get(key)?.code ?? key
  /** El tablero con medidor más cercano del que cuelga (sin contarse a sí mismo). */
  const measuredAbove = (key: string): string | null => {
    let up = index.parentOf.get(key)
    while (up != null && !index.measured.has(up)) up = index.parentOf.get(up)
    return up ?? null
  }

  // Al pie de cada columna, lo que cuelga de ese tablero en el mismo piso; aparte, lo que se mide desde otro piso.
  const notes = new Map<number, string[]>()
  const addNote = (panel: NetworkPanelNode, text: string) => notes.set(panel.id, [...(notes.get(panel.id) ?? []), text])
  const outside: Array<{ key: string; code: string; network: NetworkPanelNode | undefined; where: string | null }> = []
  for (const key of floor.keys) {
    const own = index.measured.get(key)
    if (own) {
      // Con medidor y alimentado por otro del piso: va en su columna y se dice en la del que lo alimenta.
      const feeder = measuredAbove(key)
      const feederPanel = feeder != null && onFloor.has(feeder) ? index.measured.get(feeder) : undefined
      if (feederPanel) addNote(feederPanel, `Alimenta a ${own.name}`)
      continue
    }
    const code = index.panels.get(key)?.code ?? key
    const by = distribution.measuredBy.get(key)
    const network = by != null ? index.measured.get(by) : undefined
    if (by != null && network && onFloor.has(by)) {
      const parent = index.parentOf.get(key)
      addNote(network, parent != null && parent !== by ? `${code} · sin medidor, cuelga de ${nameOf(parent)}` : `${code} · tablero sin medidor`)
    } else {
      outside.push({ key, code, network, where: by != null ? floorLabel(floorOf(by)) : null })
    }
  }

  // Con otros pisos, según los unifilares: quién alimenta a los de este piso y a quiénes alimentan.
  const incoming = new Map<string, string[]>()
  const outgoing = new Map<string, { floorId: string; children: string[] }>()
  for (const key of floor.keys) {
    const parent = index.parentOf.get(key)
    if (parent != null && included.has(parent) && !onFloor.has(parent)) incoming.set(parent, [...(incoming.get(parent) ?? []), key])
    for (const child of index.childKeys.get(key) ?? []) {
      if (!included.has(child) || onFloor.has(child)) continue
      const floorId = floorOf(child)
      const group = `${key}>${floorId}`
      const current = outgoing.get(group)
      if (current) current.children.push(child)
      else outgoing.set(group, { floorId, children: [child] })
    }
  }
  const links = [
    ...[...incoming].map(([parent, keys]) => ({
      id: `in-${parent}`,
      floorId: floorOf(parent),
      text: `${keys.length === 1 ? nameOf(keys[0]) : `${keys.length} tableros`} ${keys.length === 1 ? 'recibe' : 'reciben'} energía de ${nameOf(parent)}`,
      where: floorLabel(floorOf(parent)),
    })),
    ...[...outgoing].map(([group, { floorId, children }]) => ({
      id: `out-${group}`,
      floorId,
      text: `${nameOf(group.split('>')[0])} alimenta a ${children.length === 1 ? nameOf(children[0]) : `${children.length} tableros`}`,
      where: floorLabel(floorId),
    })),
  ]

  const hasNetwork = floor.measured.length > 0

  return (
    <section aria-label={`Tableros activos de ${floor.level.label}`} className="overflow-hidden rounded-xl border border-border/70 bg-white">
      {hasNetwork ? (
        // El piso va arriba de sus tableros, como la sede en la red: no lleva otro encabezado.
        renderNetwork(floor, notes)
      ) : (
        <div className="flex items-start justify-between gap-3 border-b border-border/60 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">Piso</p>
            <h3 className="mt-0.5 flex items-center gap-2 text-sm font-semibold text-foreground">
              <span className="rounded bg-foreground px-1 py-px font-mono text-[9px] font-bold tracking-wider text-white">{levelTag(floor.level)}</span>
              <span className="truncate">{floor.level.label}</span>
            </h3>
          </div>
          <span className="shrink-0 pt-3 font-mono text-[12px] font-semibold tabular-nums text-foreground">{floorValue(floor, totalKwh, true)}</span>
        </div>
      )}

      {floor.keys.length === 0 && (
        <p className="px-3 py-4 text-[12px] text-text-muted">
          Sin tableros activos en este piso: ninguno tiene medidor ni cuelga de uno que lo tenga.
        </p>
      )}

      {outside.length > 0 && (
        <div className={hasNetwork ? 'border-t border-border/60 px-3 py-2.5' : 'px-3 py-2.5'}>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">Sin medidor, medidos desde otro piso</p>
          <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
            {outside.map(({ key, code, network, where }) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => network && onSelectPanel(network)}
                  aria-label={[code, 'sin medidor', network ? `lo mide ${network.name}` : null].filter(Boolean).join(', ')}
                  title={network ? `Su energía la mide ${network.name}: clic para ver su detalle` : undefined}
                  className="flex w-full min-w-0 items-center gap-2.5 rounded-lg border border-dashed border-[#C9D0D4] bg-white/80 px-3 py-2 text-left transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-[#8E979C] bg-white" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-[12px] font-semibold text-foreground">{code}</span>
                    <span className="block truncate text-[11px] text-text-muted">
                      {network ? `lo mide ${network.name}${where ? ` · ${where}` : ''}` : 'sin medidor'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {links.length > 0 && (
        <div className="border-t border-border/60 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">Con otros pisos, según el unifilar</p>
          <ul className="mt-1.5 space-y-1">
            {links.map((link) =>
              // Si el otro no tiene piso en los planos, no hay piso que abrir: solo se dice.
              link.floorId === NO_LEVEL_ROW ? (
                <li key={link.id} className="px-1.5 py-1 text-[12px] text-text-secondary">
                  {link.text} <span className="text-text-muted">· {link.where}</span>
                </li>
              ) : (
                <li key={link.id}>
                  <button
                    type="button"
                    onClick={() => onOpenFloor(link.floorId)}
                    className="group flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12px] text-text-secondary transition-colors hover:bg-primary/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <span className="min-w-0 flex-1">
                      {link.text} <span className="text-text-muted">· {link.where}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                </li>
              )
            )}
          </ul>
        </div>
      )}
    </section>
  )
}
