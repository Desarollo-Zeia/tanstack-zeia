import type { NetworkMapModel, NetworkPanelNode, ResolvedNetworkSelection } from './network-map'

/**
 * Dónde está cada tablero en el edificio (piloto): en qué piso, en qué lugar
 * del plano y de qué tablero cuelga, sacado de los planos IIEE de la sede.
 * Complementa al Mapa de Red: la red dice quién depende de quién; esto, dónde
 * encontrarlo. Los datos vienen de `data/buildings/<edificio>/`.
 */

export interface BuildingLevel {
  id: string
  label: string
  /** Plano que muestra este nivel (`plans/<plan>.json`). */
  plan: string
}

export interface BuildingPanel {
  /** Código como figura en los planos ("TE-P2.1"). */
  code: string
  /** Nivel; null si los planos no dicen en qué piso está. */
  level: string | null
  /** Posición en el plano de su piso, en decímetros desde la esquina superior izquierda. */
  pos?: [number, number]
  /** Rótulo en el plano cuando es distinto del código del unifilar ("T.MICROB"). */
  label?: string
  /** Código del tablero que lo alimenta, según los unifilares. */
  parent?: string
  /** Texto del unifilar sobre su alimentación ("Acometida TG - E1 (2)(C8)"). */
  feed?: string
  voltage?: string
  /** Potencia instalada y máxima demanda, tal como figuran en el unifilar ("15.4 kW"). */
  pi?: string
  md?: string
  mount?: string
}

export interface BuildingLayout {
  id: string
  name: string
  /** De qué planos salieron los datos. */
  source: string
  /** De arriba (azotea) hacia abajo (semisótano). */
  levels: BuildingLevel[]
  /** Ancho y alto de cada plano, en decímetros. */
  plans: Record<string, { w: number; h: number }>
  panels: BuildingPanel[]
}

/** Muros simplificados de un plano: un solo `d` de SVG, en decímetros. */
export interface FloorPlan {
  d: string
}

// ─── Qué sede tiene planos ──────────────────────────────────────────────────

interface BuildingEntry {
  id: string
  matches: (headquarterName: string, companyNames: readonly string[]) => boolean
}

/**
 * Sedes con planos cargados. Piloto: la sede se reconoce por su nombre y el de
 * la empresa, porque estos planos todavía no están asociados a un id de sede.
 */
const BUILDINGS: readonly BuildingEntry[] = [
  {
    id: 'sanna-san-borja',
    matches: (hq, companies) =>
      /san\s*borja/i.test(hq) && (/sanna|cl[ií]nica/i.test(hq) || companies.some((name) => /sanna/i.test(name))),
  },
]

export function findBuildingId(headquarterName: string | null | undefined, companyNames: readonly string[]): string | null {
  if (!headquarterName) return null
  return BUILDINGS.find((b) => b.matches(headquarterName, companyNames))?.id ?? null
}

// ─── Cruce con la plataforma ────────────────────────────────────────────────

/**
 * Clave para cruzar nombres: los planos y la plataforma escriben distinto el
 * mismo tablero ("TGN-2°PISO" / "TGN 2° P", "Tablero TE-P2.1" / "TE-P2.1").
 */
export function normalizePanelCode(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()
    .replace(/^(TABLERO|TAB\.)\s+/, '')
    .replace(/PISO/g, 'P')
    .replace(/[^A-Z0-9]/g, '')
}

export function buildingPanelKey(panel: BuildingPanel): string {
  return normalizePanelCode(panel.code)
}

/**
 * Claves con las que se busca un tablero de la plataforma en los planos: el
 * nombre completo y, si no está, cada código que traiga adentro
 * ("Tablero General TG-RT" → TG-RT; "Tablero … (TFC-BAF)" → TFC-BAF).
 */
export function codeCandidates(name: string): string[] {
  const tokens = name
    .split(/\s+/)
    .map((token) => token.replace(/^\(+|\)+$/g, ''))
    .filter((token) => /[-.\d]/.test(token) && (token.match(/[A-Za-z]/g)?.length ?? 0) >= 2)
  return [...new Set([name, ...tokens].map(normalizePanelCode).filter(Boolean))]
}

export interface BuildingIndex {
  layout: BuildingLayout
  /** Clave normalizada (del código o del rótulo del plano) → tablero de los planos. */
  panels: ReadonlyMap<string, BuildingPanel>
  levels: ReadonlyMap<string, BuildingLevel>
  /** Clave del tablero de los planos → el tablero de la plataforma que lo mide. */
  measured: ReadonlyMap<string, NetworkPanelNode>
  /** Tablero de la plataforma → clave de su tablero en los planos. */
  codeByPanelId: ReadonlyMap<number, string>
}

/**
 * Cruza los planos con los tableros de la plataforma (por nombre). Solo cuentan
 * los tableros: los puntos se nombran por su carga y los planos no los dibujan.
 */
export function indexBuilding(layout: BuildingLayout, model: NetworkMapModel): BuildingIndex {
  const panels = new Map<string, BuildingPanel>()
  for (const panel of layout.panels) {
    for (const name of [panel.code, panel.label]) {
      const key = name ? normalizePanelCode(name) : ''
      if (key && !panels.has(key)) panels.set(key, panel)
    }
  }
  const find = (name: string | null) => {
    if (!name) return undefined
    for (const key of codeCandidates(name)) {
      const panel = panels.get(key)
      if (panel) return panel
    }
    return undefined
  }

  const measured = new Map<string, NetworkPanelNode>()
  const codeByPanelId = new Map<number, string>()
  for (const panel of model.panels) {
    const match = find(panel.name) ?? find(panel.mainMeterName)
    if (!match) continue
    const key = buildingPanelKey(match)
    codeByPanelId.set(panel.id, key)
    if (!measured.has(key)) measured.set(key, panel)
  }

  return {
    layout,
    panels,
    levels: new Map(layout.levels.map((level) => [level.id, level])),
    measured,
    codeByPanelId,
  }
}

/** Cadena de alimentación según los unifilares: del primero (aguas arriba) hasta el tablero. */
export function chainOf(index: BuildingIndex, key: string): BuildingPanel[] {
  const chain: BuildingPanel[] = []
  const seen = new Set<string>()
  let current = index.panels.get(key)
  while (current && !seen.has(buildingPanelKey(current))) {
    seen.add(buildingPanelKey(current))
    chain.unshift(current)
    current = current.parent ? index.panels.get(normalizePanelCode(current.parent)) : undefined
  }
  return chain
}

/** El primero de su cadena (él mismo o, hacia arriba, el que lo alimenta) que mide la plataforma. */
export function measuredBy(
  index: BuildingIndex,
  key: string
): { panel: BuildingPanel; network: NetworkPanelNode } | null {
  const chain = chainOf(index, key)
  for (let i = chain.length - 1; i >= 0; i--) {
    const network = index.measured.get(buildingPanelKey(chain[i]))
    if (network) return { panel: chain[i], network }
  }
  return null
}

/** Tableros que cuelgan de este según los unifilares. */
export function childrenOf(index: BuildingIndex, key: string): BuildingPanel[] {
  return index.layout.panels.filter((p) => p.parent != null && normalizePanelCode(p.parent) === key)
}

/**
 * Qué se ubica en el edificio: el tablero elegido en la red (para un punto, el
 * tablero donde está su medidor) o, si es un tablero sin medidor, el de `?ubicar=`.
 */
export function locateInBuilding(
  index: BuildingIndex,
  selection: ResolvedNetworkSelection,
  ubicar: string | null
): string | null {
  if (ubicar) {
    const panel = index.panels.get(normalizePanelCode(ubicar))
    return panel ? buildingPanelKey(panel) : null
  }
  if (selection.kind === 'panel' || selection.kind === 'point') return index.codeByPanelId.get(selection.panel.id) ?? null
  return null
}

export function levelLabelOf(index: BuildingIndex, panel: BuildingPanel | null | undefined): string {
  if (!panel?.level) return 'Sin piso en los planos'
  return index.levels.get(panel.level)?.label ?? panel.level
}

// ─── Con qué se abre el edificio ────────────────────────────────────────────

/**
 * Tablero con que se abre el edificio cuando no hay nada elegido: el primero de
 * la plataforma (orden de la sede) que figura en los planos con su piso; si
 * ninguno figura, el primero. No depende del consumo: no cambia mientras carga.
 */
export function defaultBuildingPanel(index: BuildingIndex, panels: readonly NetworkPanelNode[]): NetworkPanelNode | null {
  const inPlans = panels.find((panel) => {
    const key = index.codeByPanelId.get(panel.id)
    return key != null && index.panels.get(key)?.level != null
  })
  return inPlans ?? panels[0] ?? null
}

export interface BuildingFocus {
  /** Tablero con medidor que se ve con su plano y su red; null: la lista de pisos. */
  panel: NetworkPanelNode | null
  /** `panel` no está en la URL: es el de entrada (`defaultBuildingPanel`). */
  isDefault: boolean
  /** Clave en los planos del tablero ubicado (el de `panel` o el de `?ubicar=`). */
  locatedKey: string | null
  /** Piso abierto a mano (`?piso=`), si existe en los planos. */
  floorId: string | null
}

/**
 * Qué muestra el edificio: el tablero elegido, el tablero sin medidor que se
 * ubicó o el piso que se abrió. Sin nada de eso abre un tablero con medidor,
 * así la vista nunca queda en "elige un tablero".
 */
export function resolveBuildingFocus(
  index: BuildingIndex,
  panels: readonly NetworkPanelNode[],
  selection: ResolvedNetworkSelection,
  ubicar: string | null,
  piso: string | null
): BuildingFocus {
  const floorId = piso && index.levels.has(piso) ? piso : null
  const locatedKey = locateInBuilding(index, selection, ubicar)
  if (selection.kind === 'panel' || selection.kind === 'point') {
    return { panel: selection.panel, isDefault: false, locatedKey, floorId }
  }
  if (selection.kind === 'none' && locatedKey == null && floorId == null) {
    const panel = defaultBuildingPanel(index, panels)
    if (panel) return { panel, isDefault: true, locatedKey: index.codeByPanelId.get(panel.id) ?? null, floorId: null }
  }
  return { panel: null, isDefault: false, locatedKey, floorId }
}
