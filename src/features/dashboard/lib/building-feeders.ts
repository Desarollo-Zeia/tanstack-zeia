import { codeTokens, comparePanelCodes, type BuildingIndex, type BuildingLevel } from './building-layout'
import { allocateEnergyCost, formatCostLine, formatMoneyCompact, type CurrencyCost } from './network-cost'
import type { NetworkLayerView, SedeView } from './network-layers'
import { formatKwh, formatShare, type NetworkPanelNode } from './network-map'

/**
 * Los tableros del edificio (piloto) que se muestran: solo los que mide la
 * plataforma. Los que no tienen medidor (los que reciben energía de uno medido)
 * no se dibujan: si su circuito se mide, ya aparecen como puntos de monitoreo
 * del tablero que los alimenta. El gemelo del edificio (`building-twin.ts`)
 * dibuja esto piso por piso.
 */

/** Lo que no tiene piso en los planos (o no figura en ellos). */
export const NO_LEVEL_ROW = '__sin-piso__'

/** Lo que usa la distribución de un `BuildingIndex`. */
type FeedsIndex = Pick<BuildingIndex, 'layout' | 'panels' | 'parentOf' | 'childKeys' | 'measured' | 'codeByPanelId'>

export interface ActiveDistribution {
  /** Donde empieza cada rama: tableros con medidor que no reciben energía de otro con medidor. */
  roots: string[]
  /** Los tableros con medidor de los planos, cada uno después del que lo alimenta (a lo ancho). */
  keys: string[]
  /**
   * Tablero con medidor → el tablero con medidor más cercano del que recibe energía
   * según los unifilares (saltando los sin medidor que haya en el medio).
   */
  feederOf: ReadonlyMap<string, string>
  /** Tableros de la plataforma que no figuran en los planos: no tienen piso. */
  unplaced: NetworkPanelNode[]
  /** Pisos con algún tablero dibujado, de arriba hacia abajo. */
  levelIds: string[]
  /** Algún tablero dibujado no tiene piso en los planos. */
  hasUnknownLevel: boolean
}

/** Qué se muestra del edificio: los tableros que mide la plataforma, en el orden de los unifilares. */
export function activeDistribution(index: FeedsIndex, panels: readonly NetworkPanelNode[]): ActiveDistribution {
  const included = new Set(index.measured.keys())
  const panelOf = (key: string) => index.panels.get(key)!
  const byCode = (a: string, b: string) => comparePanelCodes(panelOf(a), panelOf(b))

  const feederOf = new Map<string, string>()
  for (const key of included) {
    const feeder = measuredFeeder(index, included, key)
    if (feeder != null) feederOf.set(key, feeder)
  }
  const fed = new Map<string, string[]>()
  for (const [key, feeder] of feederOf) fed.set(feeder, [...(fed.get(feeder) ?? []), key])

  const roots = [...included].filter((key) => !feederOf.has(key)).sort(byCode)
  const keys = [...roots]
  for (let i = 0; i < keys.length; i++) keys.push(...(fed.get(keys[i]) ?? []).sort(byCode))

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
    feederOf,
    unplaced,
    levelIds: [...levelIds].sort((a, b) => order.get(a)! - order.get(b)!),
    hasUnknownLevel,
  }
}

/** El tablero con medidor más cercano del que recibe energía `key` según los unifilares. */
export function measuredFeeder(
  index: Pick<BuildingIndex, 'parentOf'>,
  measured: ReadonlySet<string>,
  key: string
): string | undefined {
  const seen = new Set([key])
  let up = index.parentOf.get(key)
  while (up != null && !measured.has(up) && !seen.has(up)) {
    seen.add(up)
    up = index.parentOf.get(up)
  }
  return up != null && measured.has(up) ? up : undefined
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
  /** Tableros con medidor del piso (claves de los planos), cada uno después del que lo alimenta. */
  keys: string[]
  /** Tableros con medidor del piso. */
  measured: NetworkPanelNode[]
  /** kWh de sus tableros con medidor: suma de medidores generales, como el total de la sede. */
  kwh: number
  /** Algún tablero con medidor del piso todavía no trae su consumo. */
  isLoading: boolean
  /** Algún tablero del piso no recibe energía de otro con medidor: le llega por el montante desde la acometida. */
  fedFromSede: boolean
  /**
   * Pisos con los que se conecta por tableros con medidor, según los unifilares: el
   * del que alimenta a uno de sus tableros y los de a quienes alimentan
   * (`NO_LEVEL_ROW` si ese no tiene piso en los planos).
   */
  linkedFloors: string[]
}

/** Cada piso del edificio, de arriba hacia abajo, con sus tableros con medidor. */
export function floorSummaries(index: FeedsIndex, distribution: ActiveDistribution): FloorSummary[] {
  const roots = new Set(distribution.roots)
  const fed = new Map<string, string[]>()
  for (const [key, feeder] of distribution.feederOf) fed.set(feeder, [...(fed.get(feeder) ?? []), key])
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
      const feeder = distribution.feederOf.get(key)
      if (feeder != null && floorOf(feeder) !== level.id) linked.add(floorOf(feeder))
      for (const child of fed.get(key) ?? []) {
        if (floorOf(child) !== level.id) linked.add(floorOf(child))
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
 * empate, el de más arriba); si ninguno tiene, el primero.
 * No depende del consumo: no cambia mientras carga.
 */
export function defaultFloorId(floors: readonly FloorSummary[]): string | null {
  let best: FloorSummary | null = null
  for (const floor of floors) if (floor.measured.length > (best?.measured.length ?? 0)) best = floor
  return best?.id ?? floors.find((floor) => floor.keys.length > 0)?.id ?? floors[0]?.id ?? null
}

/** Lo que se dice de un piso en su rótulo y en la lectura del gemelo. */
export function floorValue(floor: FloorSummary, totalKwh: number, precise = false): string {
  if (floor.measured.length === 0) return 'sin medidores'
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
 * Por qué un tablero con medidor no aparece en el edificio:
 * - `not-in-plans`: su nombre en la plataforma no coincide con ningún tablero de los planos.
 * - `no-floor`: está en los planos, pero no dicen en qué piso.
 * - `shared-code`: otro tablero de la plataforma ya usa ese tablero de los planos.
 */
export type AbsenceReason = 'not-in-plans' | 'no-floor' | 'shared-code'

export interface BuildingAbsence {
  id: string
  /** El tablero de la plataforma (tiene medidor). */
  panel: NetworkPanelNode
  name: string
  reason: AbsenceReason
  /** Código de los planos con que se cruzó (`no-floor` y `shared-code`). */
  code: string | null
  /** Códigos que se buscaron en los planos, como vienen en el nombre ("TFC-BAF"). */
  searched: string[]
  /** El tablero de la plataforma que ya se muestra en ese lugar (`shared-code`). */
  sharedWith: NetworkPanelNode | null
}

/**
 * Tableros con medidor que no están en el gemelo, con el motivo: para no
 * esconder su consumo, se listan aparte. Los sin medidor no se listan.
 */
export function buildingAbsences(
  index: FeedsIndex & Pick<BuildingIndex, 'levels'>,
  panels: readonly NetworkPanelNode[]
): BuildingAbsence[] {
  const absences: BuildingAbsence[] = []
  for (const panel of panels) {
    const key = index.codeByPanelId.get(panel.id)
    const base = { id: `panel-${panel.id}`, panel, name: panel.name, searched: [], sharedWith: null }
    if (key == null) {
      absences.push({ ...base, reason: 'not-in-plans', code: null, searched: codeTokens(panel.name) })
      continue
    }
    const code = index.panels.get(key)?.code ?? key
    const shown = index.measured.get(key)
    if (shown && shown.id !== panel.id) absences.push({ ...base, reason: 'shared-code', code, sharedWith: shown })
    else if (floorIdOf(index, key) == null) absences.push({ ...base, reason: 'no-floor', code })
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
  return `Está en los planos (${absence.code}), pero no dicen en qué piso.`
}
