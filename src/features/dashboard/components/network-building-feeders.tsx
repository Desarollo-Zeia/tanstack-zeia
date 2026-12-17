import type { ReactNode } from 'react'
import { levelTag, type BuildingIndex } from '../lib/building-layout'
import { NO_LEVEL_ROW, floorValue, type ActiveDistribution, type FloorSummary } from '../lib/building-feeders'

interface BuildingFloorDetailProps {
  index: BuildingIndex
  distribution: ActiveDistribution
  floor: FloorSummary
  /** kWh de toda la sede: base del % del piso. */
  totalKwh: number
  /**
   * La red del piso, como el Mapa de Red: el piso arriba y, uno al lado del otro,
   * sus tableros con medidor con sus puntos debajo. Al final de cada columna van
   * sus `notes`: a qué tablero con medidor del mismo piso alimenta.
   */
  renderNetwork: (floor: FloorSummary, notes: ReadonlyMap<number, readonly string[]>) => ReactNode
  /** Debajo de la red (p. ej., en los tableros sin piso, por qué no lo tienen). */
  children?: ReactNode
}

/**
 * Un piso en una sola tarjeta: arriba el piso y sus tableros con medidor en
 * columnas, con sus puntos de monitoreo debajo (el dibujo del Mapa de Red). Los
 * tableros sin medidor no se muestran: si su circuito se mide, ya están como
 * puntos del tablero que los alimenta.
 */
export function BuildingFloorDetail({ index, distribution, floor, totalKwh, renderNetwork, children }: BuildingFloorDetailProps) {
  const onFloor = new Set(floor.keys)

  // Al pie de la columna de un tablero, los tableros con medidor del mismo piso que reciben energía de él.
  const notes = new Map<number, string[]>()
  for (const key of floor.keys) {
    const own = index.measured.get(key)
    const feeder = distribution.feederOf.get(key)
    const feederPanel = own && feeder != null && onFloor.has(feeder) ? index.measured.get(feeder) : undefined
    if (own && feederPanel) notes.set(feederPanel.id, [...(notes.get(feederPanel.id) ?? []), `Alimenta a ${own.name}`])
  }

  return (
    <section
      aria-label={floor.id === NO_LEVEL_ROW ? 'Tableros con medidor sin piso en los planos' : `Tableros con medidor de ${floor.level.label}`}
      className="overflow-hidden rounded-xl border border-border/70 bg-white"
    >
      {floor.measured.length > 0 ? (
        // El piso va arriba de sus tableros, como la sede en la red: no lleva otro encabezado.
        renderNetwork(floor, notes)
      ) : (
        <>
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
          <p className="px-3 py-4 text-[12px] text-text-muted">Este piso no tiene tableros con medidor.</p>
        </>
      )}
      {children}
    </section>
  )
}
