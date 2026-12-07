import { codeTokens, comparePanelCodes, type BuildingIndex, type BuildingLevel } from './building-layout'
import { allocateEnergyCost, formatCostLine, formatMoneyCompact, type CurrencyCost } from './network-cost'
import type { NetworkLayerView, SedeView } from './network-layers'
import { formatKwh, formatShare, type NetworkPanelNode } from './network-map'

/**
 * Distribución de los tableros activos del edificio (piloto), según los
 * unifilares: los que mide la plataforma y los que cuelgan de ellos. Los demás
 * tableros de los planos no se muestran. El gemelo del edificio
 * (`building-twin.ts`) dibuja esto piso por piso.
 */

/** Lo que no tiene piso en los planos (o no figura en ellos). */
export const NO_LEVEL_ROW = '__sin-piso__'

/** Lo que usa la distribución de un `BuildingIndex`. */
type FeedsIndex = Pick<BuildingIndex, 'layout' | 'panels' | 'parentOf' | 'childKeys' | 'measured' | 'codeByPanelId'>

export interface ActiveDistribution {
  /** Donde empieza cada rama: tableros con medidor que no cuelgan de otro dibujado. */
  roots: string[]
  /** Todos los tableros dibujados, cada uno después del que lo alimenta (a lo ancho). */
  keys: string[]
  /** Tablero dibujado sin medidor → el tablero con medidor más cercano del que cuelga. */
  measuredBy: ReadonlyMap<string, string>
  /** Tableros de la plataforma que no figuran en los planos: no tienen piso. */
  unplaced: NetworkPanelNode[]
  /** Pisos con algún tablero dibujado, de arriba hacia abajo. */
  levelIds: string[]
  /** Algún tablero dibujado no tiene piso en los planos. */
  hasUnknownLevel: boolean
}

/**
 * Qué se muestra del edificio: cada tablero que mide la plataforma y, según los
 * unifilares, todos los que cuelgan de él (aunque no tengan medidor: su
 * energía pasa por uno que sí). Los que no dependen de ninguno medido quedan
 * fuera, también los que alimentan a uno medido.
 */
export function activeDistribution(index: FeedsIndex, panels: readonly NetworkPanelNode[]): ActiveDistribution {
  const included = new Set<string>()
  for (const start of index.measured.keys()) {
    const stack = [start]
    while (stack.length > 0) {
      const key = stack.pop()!
      if (included.has(key)) continue
      included.add(key)
      stack.push(...(index.childKeys.get(key) ?? []))
    }
  }

  const panelOf = (key: string) => index.panels.get(key)!
  const parentIn = (key: string) => {
    const parent = index.parentOf.get(key)
    return parent != null && included.has(parent) ? parent : undefined
  }
  const roots = [...included].filter((key) => parentIn(key) == null).sort((a, b) => comparePanelCodes(panelOf(a), panelOf(b)))
  // De lo que cuelga de un dibujado, todo se dibuja: alcanza con ir a lo ancho desde los inicios.
  const keys = [...roots]
  for (let i = 0; i < keys.length; i++) keys.push(...(index.childKeys.get(keys[i]) ?? []))

  const measuredBy = new Map<string, string>()
  for (const key of keys) {
    if (index.measured.has(key)) continue
    let up = index.parentOf.get(key)
    while (up != null && !index.measured.has(up)) up = index.parentOf.get(up)
    if (up != null) measuredBy.set(key, up)
  }

  const order = new Map(index.layout.levels.map((level, i) => [level.id, i]))
  const levelIds = new Set<string>()
  let hasUnknownLevel = false
  for (const key of keys) {
    const level = panelOf(key).level
    if (level != null && order.has(level)) levelIds.add(level)
    else hasUnknownLevel = true
  }

  // Sin cruce con los planos, o repetido (otro tablero de la plataforma ya ocupa ese lugar).
  const unplaced = panels.filter((panel) => {
    const key = index.codeByPanelId.get(panel.id)
    return key == null || index.measured.get(key)?.id !== panel.id
  })

  return {
    roots,
    keys,
    measuredBy,
    unplaced,
    levelIds: [...levelIds].sort((a, b) => order.get(a)! - order.get(b)!),
    hasUnknownLevel,
  }
}

/** Del primer tablero dibujado de su rama hasta él (claves). */
export function activeRoute(index: Pick<BuildingIndex, 'parentOf'>, included: ReadonlySet<string>, key: string): string[] {
  const route = [key]
  let parent = index.parentOf.get(key)
  while (parent != null && included.has(parent) && !route.includes(parent)) {
    route.unshift(parent)
    parent = index.parentOf.get(parent)
  }
  return route
}

/** El tablero y todos los que cuelgan de él (claves). */
export function activeSubtree(index: Pick<BuildingIndex, 'childKeys'>, key: string): Set<string> {
  const keys = [key]
  for (let i = 0; i < keys.length; i++) keys.push(...(index.childKeys.get(keys[i]) ?? []))
  return new Set(keys)
}

// ─── Por piso ───────────────────────────────────────────────────────────────

export interface FloorSummary {
  /** Id del nivel en los planos. */
  id: string
  level: BuildingLevel
  /** Tableros activos del piso (claves de los planos), cada uno después del que lo alimenta. */
  keys: string[]
  /** Tableros con medidor del piso. */
  measured: NetworkPanelNode[]
  /** kWh de sus tableros con medidor: suma de medidores generales, como el total de la sede. */
  kwh: number
  /** Algún tablero con medidor del piso todavía no trae su consumo. */
  isLoading: boolean
  /** Algún tablero del piso no cuelga de otro mostrado: su energía llega por el montante desde la acometida. */
  fedFromSede: boolean
  /**
   * Pisos con los que se conecta según los unifilares: el de quien alimenta a
   * uno de sus tableros y los de a quienes alimentan (`NO_LEVEL_ROW` si ese no
   * tiene piso en los planos).
   */
  linkedFloors: string[]
}

/** Cada piso del edificio, de arriba hacia abajo, con sus tableros activos. */
export function floorSummaries(index: FeedsIndex, distribution: ActiveDistribution): FloorSummary[] {
  const included = new Set(distribution.keys)
  const roots = new Set(distribution.roots)
  const levelIds = new Set(index.layout.levels.map((level) => level.id))
  const floorOf = (key: string) => {
    const level = index.panels.get(key)?.level
    return level != null && levelIds.has(level) ? level : NO_LEVEL_ROW
  }
  const byFloor = new Map<string, string[]>()
  for (const key of distribution.keys) {
    const id = floorOf(key)
    byFloor.set(id, [...(byFloor.get(id) ?? []), key])
  }

  return index.layout.levels.map((level): FloorSummary => {
    const keys = byFloor.get(level.id) ?? []
    const measured = keys.flatMap((key) => {
      const panel = index.measured.get(key)
      return panel ? [panel] : []
    })
    const linked = new Set<string>()
    for (const key of keys) {
      const parent = index.parentOf.get(key)
      if (parent != null && included.has(parent) && floorOf(parent) !== level.id) linked.add(floorOf(parent))
      for (const child of index.childKeys.get(key) ?? []) {
        if (included.has(child) && floorOf(child) !== level.id) linked.add(floorOf(child))
      }
    }
    return {
      id: level.id,
      level,
      keys,
      measured,
      kwh: measured.reduce((sum, panel) => sum + (panel.status === 'ready' ? panel.kwh : 0), 0),
      isLoading: measured.some((panel) => panel.status === 'loading'),
      fedFromSede: keys.some((key) => roots.has(key)),
      linkedFloors: [...linked],
    }
  })
}

/** "Azotea · piso 8" → "Azotea". */
export function floorName(floor: FloorSummary): string {
  return floor.level.label.split(' · ')[0]
}

/** Piso de un tablero de los planos, o null si no tiene (o no figura en los planos). */
export function floorIdOf(index: Pick<BuildingIndex, 'panels' | 'levels'>, key: string | null | undefined): string | null {
  if (key == null) return null
  const level = index.panels.get(key)?.level
  return level != null && index.levels.has(level) ? level : null
}

/**
 * Piso que se abre sin nada elegido: el que tiene más tableros con medidor (con
 * empate, el de más arriba); si ninguno tiene, el primero con tableros activos.
 * No depende del consumo: no cambia mientras carga.
 */
export function defaultFloorId(floors: readonly FloorSummary[]): string | null {
  let best: FloorSummary | null = null
  for (const floor of floors) if (floor.measured.length > (best?.measured.length ?? 0)) best = floor
  return best?.id ?? floors.find((floor) => floor.keys.length > 0)?.id ?? floors[0]?.id ?? null
}

/** Lo que se dice de un piso en su rótulo y en la lectura del gemelo. */
export function floorValue(floor: FloorSummary, totalKwh: number, precise = false): string {
  if (floor.keys.length === 0) return 'sin tableros activos'
  if (floor.measured.length === 0) return `${floor.keys.length} sin medidor`
  if (floor.isLoading && floor.kwh === 0) return 'cargando…'
  const share = totalKwh > 0 ? (floor.kwh / totalKwh) * 100 : 0
  return `${formatKwh(floor.kwh)} kWh · ${precise ? formatShare(share) : `${Math.round(share)}%`}`
}

/**
 * La tarjeta del piso, arriba de sus tableros (en la red es la de la sede): sus
 * kWh y su parte de la sede. Con la capa Costo, lo que le toca de los cargos de
 * energía (sus kWh por el precio medio del kWh de la sede, como a cada tablero);
 * sin tarifa, lo mismo que dice la sede.
 */
export function floorRootView(
  floor: FloorSummary,
  totalKwh: number,
  view: Pick<NetworkLayerView, 'layer' | 'sede'>,
  sedeCost: CurrencyCost[]
): SedeView {
  const share = `${formatShare(totalKwh > 0 ? (floor.kwh / totalKwh) * 100 : 0)} de la sede`
  const waiting = floor.isLoading && floor.kwh === 0
  if (view.layer === 'costo') {
    const [main, ...others] = allocateEnergyCost(floor.kwh, totalKwh, sedeCost)
    if (waiting || !main) return { value: null, unit: '', caption: waiting ? null : view.sede.caption, badge: null }
    return {
      value: formatMoneyCompact(main.amount, main.currency),
      unit: 'energía',
      caption: others.length > 0 ? `+ ${formatCostLine(others)} · ${share}` : share,
      badge: null,
    }
  }
  return { value: waiting ? null : formatKwh(floor.kwh), unit: 'kWh', caption: share, badge: null }
}

// ─── Lo que no se puede ubicar ──────────────────────────────────────────────

/**
 * Por qué un tablero activo no aparece en el edificio:
 * - `not-in-plans`: su nombre en la plataforma no coincide con ningún tablero de los planos.
 * - `no-floor`: está en los planos, pero no dicen en qué piso.
 * - `shared-code`: otro tablero de la plataforma ya usa ese tablero de los planos.
 */
export type AbsenceReason = 'not-in-plans' | 'no-floor' | 'shared-code'

export interface BuildingAbsence {
  id: string
  /** Tablero de la plataforma; null si es uno sin medidor de los planos. */
  panel: NetworkPanelNode | null
  /** Nombre a mostrar: el de la plataforma o el código de los planos. */
  name: string
  reason: AbsenceReason
  /** Código de los planos con que se cruzó (`no-floor` y `shared-code`). */
  code: string | null
  /** Códigos que se buscaron en los planos, como vienen en el nombre ("TFC-BAF"). */
  searched: string[]
  /** El tablero de la plataforma que ya se muestra en ese lugar (`shared-code`). */
  sharedWith: NetworkPanelNode | null
  /** Sin medidor: el tablero con medidor del que cuelga. */
  measuredBy: NetworkPanelNode | null
}

/**
 * Tableros activos que no están en el gemelo, con el motivo: los de la
 * plataforma que no se pudieron ubicar y los sin medidor que cuelgan de uno
 * medido pero no tienen piso en los planos.
 */
export function buildingAbsences(
  index: FeedsIndex & Pick<BuildingIndex, 'levels'>,
  distribution: ActiveDistribution,
  panels: readonly NetworkPanelNode[]
): BuildingAbsence[] {
  const absences: BuildingAbsence[] = []
  for (const panel of panels) {
    const key = index.codeByPanelId.get(panel.id)
    const base = { id: `panel-${panel.id}`, panel, name: panel.name, searched: [], sharedWith: null, measuredBy: null }
    if (key == null) {
      absences.push({ ...base, reason: 'not-in-plans', code: null, searched: codeTokens(panel.name) })
      continue
    }
    const code = index.panels.get(key)?.code ?? key
    const shown = index.measured.get(key)
    if (shown && shown.id !== panel.id) absences.push({ ...base, reason: 'shared-code', code, sharedWith: shown })
    else if (floorIdOf(index, key) == null) absences.push({ ...base, reason: 'no-floor', code })
  }
  for (const key of distribution.keys) {
    if (index.measured.has(key) || floorIdOf(index, key) != null) continue
    const by = distribution.measuredBy.get(key)
    const code = index.panels.get(key)?.code ?? key
    absences.push({
      id: `key-${key}`,
      panel: null,
      name: code,
      reason: 'no-floor',
      code,
      searched: [],
      sharedWith: null,
      measuredBy: by ? (index.measured.get(by) ?? null) : null,
    })
  }
  return absences
}

/** Por qué no está en el edificio, en una frase. */
export function absenceText(absence: BuildingAbsence): string {
  if (absence.reason === 'not-in-plans') {
    return absence.searched.length > 0
      ? `No figura en los planos del edificio: buscamos «${absence.searched.join('», «')}» y no está.`
      : 'Su nombre no coincide con ningún tablero de los planos del edificio.'
  }
  if (absence.reason === 'shared-code') {
    return `Usa el mismo tablero de los planos (${absence.code}) que ${absence.sharedWith?.name ?? 'otro tablero'}, que es el que se muestra.`
  }
  if (absence.panel == null) {
    return `No tiene medidor${absence.measuredBy ? ` (lo mide ${absence.measuredBy.name})` : ''} y los planos no dicen en qué piso está.`
  }
  return `Está en los planos (${absence.code}), pero no dicen en qué piso.`
}
