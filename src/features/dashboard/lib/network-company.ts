import {
  buildNetworkMap,
  formatShare,
  pointKey,
  type NetworkMapModel,
  type NetworkPanelInput,
  type NetworkPanelNode,
  type NetworkPanelStatus,
  type NetworkPointNode,
} from './network-map'
import { allocateEnergyCost, formatCostLine, formatMoneyCompact, type CurrencyCost } from './network-cost'
import type { NetworkLayer, NetworkLayerView, NodeView } from './network-layers'
import { ENERGY_NETWORK_TEXT, type NetworkResourceText } from './network-resource-text'

/**
 * Todas las sedes en el Mapa de Red: el nivel más general, antes de entrar a una
 * sede. Es el mismo diagrama un nivel más arriba: la empresa arriba, una columna
 * por sede y, debajo de cada una, sus tableros (en el lugar de los puntos). Así
 * lo que el Dashboard General cuenta para todas las sedes se ve tablero por tablero.
 */

/** Valor de `?sede=` para ver todas las sedes juntas. */
export const ALL_SEDES_PARAM = 'todas'

export interface CompanySedeInput {
  id: number
  name: string
  /** Tableros activos de la sede con su consumo del período. */
  panels: NetworkPanelInput[]
}

export interface CompanySede {
  id: number
  name: string
  /** El mapa de la sede: sus tableros con sus kWh. */
  model: NetworkMapModel
}

export interface CompanyNetwork {
  sedes: CompanySede[]
  /** Con la forma del mapa de una sede: cada sede es una columna y sus tableros, las filas. */
  model: NetworkMapModel
}

/** Cargos de energía de cada sede en el período (`billing-calculate`). */
export interface CompanyCostState {
  /** Por moneda, la principal primero. Vacío: la sede no tiene tarifa. Sin la sede: todavía no llegó. */
  bySede: ReadonlyMap<number, CurrencyCost[]>
  /** Sedes cuyos cargos no se pudieron calcular. */
  failed: ReadonlySet<number>
  isLoading: boolean
}

const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0)

/** Sin `text`, la red eléctrica (sedes → tableros); con la de agua, sedes → tuberías. */
export function buildCompanyNetwork(inputs: CompanySedeInput[], text: NetworkResourceText = ENERGY_NETWORK_TEXT): CompanyNetwork {
  const sedes = inputs.map((s) => ({ id: s.id, name: s.name, model: buildNetworkMap(s.panels) }))
  const totalKwh = sedes.reduce((sum, s) => sum + s.model.totalKwh, 0)
  const isComplete = sedes.every((s) => s.model.isComplete)

  const columns: NetworkPanelNode[] = sedes.map((sede) => {
    const { panels } = sede.model
    // Una sede a medio cargar no muestra un total parcial.
    const status: NetworkPanelStatus = !sede.model.isComplete
      ? 'loading'
      : panels.length > 0 && panels.every((p) => p.status === 'error')
        ? 'error'
        : 'ready'
    const rows: NetworkPointNode[] = panels
      .map((panel) => ({
        key: pointKey(sede.id, panel.id),
        id: panel.id,
        panelId: sede.id,
        panelName: sede.name,
        name: panel.name,
        deviceName: null,
        kwh: panel.kwh,
        shareOfPanel: pct(panel.kwh, sede.model.totalKwh),
        shareOfSede: pct(panel.kwh, totalKwh),
        isActive: true,
        isOtherLoads: false,
        isPeak: false,
        description: null,
        channel: null,
        capacity: null,
        hardware: null,
        photoUrl: null,
        locationText: null,
        installationDate: null,
      }))
      .sort((a, b) => b.kwh - a.kwh)
    return {
      key: `sede-${sede.id}`,
      id: sede.id,
      name: sede.name,
      typeLabel: `${panels.length} ${panels.length === 1 ? text.column.one : text.column.many}`,
      isSinglePhase: false,
      status,
      kwh: sede.model.totalKwh,
      shareOfSede: pct(sede.model.totalKwh, totalKwh),
      isPeak: false,
      mainMeterName: null,
      mainMeterId: null,
      points: rows,
    }
  })

  // Como en una sede: "mayor consumo" solo con todo cargado y si hay contra qué comparar.
  if (isComplete) {
    const consumingSedes = columns.filter((c) => c.kwh > 0)
    if (consumingSedes.length > 1) consumingSedes.reduce((best, c) => (c.kwh > best.kwh ? c : best)).isPeak = true
    const consumingPanels = columns.flatMap((c) => c.points).filter((p) => p.kwh > 0)
    if (consumingPanels.length > 1) consumingPanels.reduce((best, p) => (p.kwh > best.kwh ? p : best)).isPeak = true
  }

  const allPanels = columns.flatMap((c) => c.points)
  return {
    sedes,
    model: {
      panels: columns,
      totalKwh,
      pointCount: allPanels.length,
      topPoints: allPanels.filter((p) => p.kwh > 0).sort((a, b) => b.kwh - a.kwh).slice(0, 5),
      isComplete,
      ambiguousNames: new Set<string>(),
    },
  }
}

/** Moneda en la que se comparan las sedes: la de mayor importe sumando todas (no se convierten monedas). */
export function companyMainCurrency(bySede: ReadonlyMap<number, CurrencyCost[]>): string | null {
  const totals = new Map<string, number>()
  for (const costs of bySede.values()) {
    for (const c of costs) totals.set(c.currency, (totals.get(c.currency) ?? 0) + c.amount)
  }
  let best: string | null = null
  for (const [currency, amount] of totals) {
    if (best == null || amount > (totals.get(best) ?? 0)) best = currency
  }
  return best
}

function amountIn(costs: CurrencyCost[] | undefined, currency: string | null): number | null {
  if (!costs || !currency) return null
  return costs.find((c) => c.currency === currency)?.amount ?? null
}

/** La moneda principal primero y el resto aparte ("+ $120"), sin sumarlas. */
function splitCurrencies(costs: CurrencyCost[], currency: string | null) {
  const own = costs.find((c) => c.currency === currency) ?? costs[0]
  const others = costs.filter((c) => c !== own)
  return { own, others: others.length > 0 ? `+ ${formatCostLine(others)}` : null }
}

const noData = (text: string, warning = false): NodeView => ({
  value: null,
  unit: '',
  secondary: text,
  secondaryTone: warning ? 'warning' : 'muted',
  share: 0,
  tone: warning ? 'warning' : 'idle',
  dashed: true,
  badge: null,
  aria: text,
})

const clamp01 = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0))

const LOADING = 'Cargando…'

function panelStatuses(company: CompanyNetwork): Map<string, NetworkPanelStatus> {
  return new Map(company.sedes.flatMap((s) => s.model.panels.map((p) => [pointKey(s.id, p.id), p.status] as const)))
}

function sedeCaption(company: CompanyNetwork, text: NetworkResourceText): string {
  const sedes = company.model.panels.length
  const columns = company.model.pointCount
  return `${sedes} ${sedes === 1 ? 'sede' : 'sedes'} · ${columns} ${columns === 1 ? text.column.one : text.column.many}`
}

function companyConsumption(company: CompanyNetwork, text: NetworkResourceText): Omit<NetworkLayerView, 'layer'> {
  const panels = new Map<number, NodeView>()
  const points = new Map<string, NodeView>()
  const statuses = panelStatuses(company)

  for (const column of company.model.panels) {
    if (column.status === 'loading') panels.set(column.id, noData(LOADING))
    else if (column.status === 'error') panels.set(column.id, noData('Sin datos para este período', true))
    else {
      const consuming = column.kwh > 0
      panels.set(column.id, {
        value: text.formatValue(column.kwh),
        unit: text.unit,
        secondary: formatShare(column.shareOfSede),
        secondaryTone: 'muted',
        share: clamp01(column.shareOfSede / 100),
        tone: column.isPeak ? 'peak' : consuming ? 'flow' : 'idle',
        dashed: !consuming,
        badge: column.isPeak ? 'Mayor consumo' : null,
        aria: `${text.formatValue(column.kwh, true)} ${text.unit}, ${formatShare(column.shareOfSede)} del total de las sedes`,
      })
    }
    for (const row of column.points) {
      const status = statuses.get(row.key)
      if (status === 'error') {
        points.set(row.key, noData('Sin datos', true))
        continue
      }
      const consuming = row.kwh > 0
      points.set(row.key, {
        value: text.formatValue(row.kwh),
        unit: text.unit,
        secondary: formatShare(row.shareOfPanel),
        secondaryTone: 'muted',
        share: clamp01(row.shareOfPanel / 100),
        tone: !consuming ? 'idle' : row.isPeak ? 'peak' : 'flow',
        dashed: !consuming,
        badge: null,
        aria: `${text.formatValue(row.kwh, true)} ${text.unit}, ${formatShare(row.shareOfPanel)} de la sede`,
      })
    }
  }

  return {
    isLoading: !company.model.isComplete,
    error: null,
    sede: {
      value: company.model.isComplete ? text.formatValue(company.model.totalKwh) : null,
      unit: text.unit,
      caption: sedeCaption(company, text),
      badge: null,
    },
    panels,
    points,
    showHiddenTotals: true,
  }
}

/**
 * La plata de todas las sedes: cada sede, sus cargos de energía del período (lo
 * mismo que muestra su mapa); cada tablero, sus kWh por el precio medio de su sede.
 * En la red de agua, lo mismo con los cargos de agua y los m³ de cada tubería.
 */
function companyCost(company: CompanyNetwork, cost: CompanyCostState, text: NetworkResourceText): Omit<NetworkLayerView, 'layer'> {
  const panels = new Map<number, NodeView>()
  const points = new Map<string, NodeView>()
  const statuses = panelStatuses(company)
  const currency = companyMainCurrency(cost.bySede)
  const columns = company.model.panels
  const settled = (sedeId: number) => cost.bySede.has(sedeId) || cost.failed.has(sedeId)
  const allLoaded = company.model.isComplete && columns.every((c) => settled(c.id))

  const mainTotal = columns.reduce((sum, c) => sum + (amountIn(cost.bySede.get(c.id), currency) ?? 0), 0)
  // Lo que más gasta, en la moneda principal: solo con todo cargado (como el "mayor consumo").
  const allocated = new Map<string, CurrencyCost[]>()
  for (const sede of company.sedes) {
    const costs = cost.bySede.get(sede.id)
    if (!costs || costs.length === 0) continue
    for (const panel of sede.model.panels) {
      if (panel.status === 'ready') allocated.set(pointKey(sede.id, panel.id), allocateEnergyCost(panel.kwh, sede.model.totalKwh, costs))
    }
  }
  const topBy = <T,>(items: T[], amountOf: (item: T) => number | null): T | null => {
    const spending = items.filter((item) => (amountOf(item) ?? 0) > 0)
    return allLoaded && spending.length > 1 ? spending.reduce((best, item) => ((amountOf(item) ?? 0) > (amountOf(best) ?? 0) ? item : best)) : null
  }
  const topSede = topBy(columns, (c) => amountIn(cost.bySede.get(c.id), currency))
  const topPanelKey = topBy([...allocated.keys()], (key) => amountIn(allocated.get(key), currency))

  for (const column of columns) {
    const costs = cost.bySede.get(column.id)
    if (column.status === 'loading' || !settled(column.id)) panels.set(column.id, noData(LOADING))
    else if (cost.failed.has(column.id)) panels.set(column.id, noData('Sin datos de costo', true))
    else if (!costs || costs.length === 0) panels.set(column.id, noData('Sin tarifa configurada'))
    else {
      const { own, others } = splitCurrencies(costs, currency)
      const comparable = own.currency === currency && mainTotal > 0
      const share = comparable ? own.amount / mainTotal : 0
      const isTop = column.id === topSede?.id
      panels.set(column.id, {
        value: formatMoneyCompact(own.amount, own.currency),
        unit: '',
        secondary: others ?? (comparable ? formatShare(share * 100) : null),
        secondaryTone: 'muted',
        share: clamp01(share),
        tone: isTop ? 'peak' : own.amount > 0 ? 'flow' : 'idle',
        dashed: own.amount <= 0,
        badge: isTop ? 'Mayor costo' : null,
        aria: `${formatCostLine(costs)} en ${text.spend}${comparable ? `, ${formatShare(share * 100)} del gasto de las sedes` : ''}`,
      })
    }

    for (const row of column.points) {
      const status = statuses.get(row.key)
      const rowCost = allocated.get(row.key)
      if (status === 'error') points.set(row.key, noData('Sin datos', true))
      else if (status !== 'ready' || !settled(column.id)) points.set(row.key, noData(LOADING))
      else if (cost.failed.has(column.id)) points.set(row.key, noData('Sin datos de costo'))
      else if (!rowCost) points.set(row.key, noData('Sin tarifa configurada'))
      else {
        const { own, others } = splitCurrencies(rowCost, currency)
        const spending = own.amount > 0
        points.set(row.key, {
          value: formatMoneyCompact(own.amount, own.currency),
          unit: '',
          secondary: others ?? formatShare(row.shareOfPanel),
          secondaryTone: 'muted',
          share: clamp01(row.shareOfPanel / 100),
          tone: !spending ? 'idle' : row.key === topPanelKey ? 'peak' : 'flow',
          dashed: !spending,
          badge: null,
          aria: `${formatCostLine(rowCost)} en ${text.spend}, ${formatShare(row.shareOfPanel)} de la sede`,
        })
      }
    }
  }

  // Lo que va en la tarjeta de arriba: el total en la moneda principal y lo que queda fuera.
  const otherTotals = new Map<string, number>()
  for (const costs of cost.bySede.values()) {
    for (const c of costs) if (c.currency !== currency) otherTotals.set(c.currency, (otherTotals.get(c.currency) ?? 0) + c.amount)
  }
  const withoutTariff = columns.filter((c) => cost.bySede.get(c.id)?.length === 0).length
  const everyFailed = columns.length > 0 && columns.every((c) => cost.failed.has(c.id))
  const caption = [
    otherTotals.size > 0 ? `+ ${formatCostLine([...otherTotals].map(([cur, amount]) => ({ currency: cur, amount, pricePerKwh: null })))}` : null,
    withoutTariff > 0 ? `${withoutTariff} ${withoutTariff === 1 ? 'sede' : 'sedes'} sin tarifa` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return {
    isLoading: !allLoaded,
    error: everyFailed ? 'No se pudo calcular el costo de las sedes' : null,
    sede: {
      value: allLoaded && currency ? formatMoneyCompact(mainTotal, currency) : null,
      unit: currency ? text.spend : '',
      caption: caption || (allLoaded ? (currency ? sedeCaption(company, text) : 'Sin tarifa configurada') : null),
      badge: null,
    },
    panels,
    points,
    showHiddenTotals: false,
  }
}

/** Las capas de todas las sedes. Solo hay consumo y costo (ver `NETWORK_LAYER_OPTIONS`). Sin `text`, la red eléctrica. */
export function buildCompanyLayerView(
  layer: NetworkLayer,
  company: CompanyNetwork,
  cost: CompanyCostState,
  text: NetworkResourceText = ENERGY_NETWORK_TEXT
): NetworkLayerView {
  return { layer, ...(layer === 'costo' ? companyCost(company, cost, text) : companyConsumption(company, text)) }
}

// ─── Comparar sedes ─────────────────────────────────────────────────────────

export interface SedeComparisonPanel {
  id: number
  name: string
  kwh: number
  /** % del consumo de su sede. */
  share: number
}

export interface SedeComparisonRow {
  id: number
  name: string
  status: NetworkPanelStatus
  kwh: number
  /** % del consumo de todas las sedes. */
  share: number
  kwhPerDay: number
  /** Cargos de energía en la moneda principal (null: sin tarifa, sin dato o todavía cargando). */
  amount: number | null
  /** Otras monedas, ya escritas ("+ $120"). */
  otherAmounts: string | null
  /** Sus tableros de mayor a menor consumo. */
  panels: SedeComparisonPanel[]
}

export interface SedeComparison {
  rows: SedeComparisonRow[]
  totalKwh: number
  currency: string | null
  totalAmount: number | null
}

/** Las sedes una al lado de la otra, de la que más consume a la que menos. */
export function compareSedes(company: CompanyNetwork, cost: CompanyCostState, days: number): SedeComparison {
  const currency = companyMainCurrency(cost.bySede)
  const rows = company.sedes
    .map((sede): SedeComparisonRow => {
      const column = company.model.panels.find((c) => c.id === sede.id)
      const costs = cost.bySede.get(sede.id) ?? []
      const split = costs.length > 0 ? splitCurrencies(costs, currency) : null
      return {
        id: sede.id,
        name: sede.name,
        status: column?.status ?? 'loading',
        kwh: sede.model.totalKwh,
        share: column?.shareOfSede ?? 0,
        kwhPerDay: days > 0 ? sede.model.totalKwh / days : 0,
        amount: amountIn(costs, currency),
        otherAmounts: split && split.own.currency === currency ? split.others : costs.length > 0 ? formatCostLine(costs) : null,
        panels: sede.model.panels
          .filter((p) => p.status === 'ready')
          .map((p) => ({ id: p.id, name: p.name, kwh: p.kwh, share: pct(p.kwh, sede.model.totalKwh) }))
          .sort((a, b) => b.kwh - a.kwh),
      }
    })
    .sort((a, b) => b.kwh - a.kwh)
  const amounts = rows.map((r) => r.amount).filter((a): a is number => a != null)
  return {
    rows,
    totalKwh: company.model.totalKwh,
    currency,
    totalAmount: amounts.length > 0 ? amounts.reduce((sum, a) => sum + a, 0) : null,
  }
}
