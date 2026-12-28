import { CURRENCY_SYMBOLS } from '@/features/dashboard/lib/billing-format'
import type { Resource } from '../types'

export const RESOURCE_META: Record<Resource, { label: string; unit: string; color: string }> = {
  energy: { label: 'Luz', unit: 'kWh', color: '#F5A524' },
  water: { label: 'Agua', unit: 'm³', color: '#00B7CA' },
}

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

/** 9 → "septiembre" (`short`: "sep", `title`: "Septiembre", `axis`: "Sep"). */
export function monthName(month: number, style: 'long' | 'short' | 'title' | 'axis' = 'long'): string {
  const name = MONTHS[month - 1] ?? ''
  if (style === 'short') return name.slice(0, 3)
  if (style === 'axis') return name.charAt(0).toUpperCase() + name.slice(1, 3)
  if (style === 'title') return name.charAt(0).toUpperCase() + name.slice(1)
  return name
}

/** Meses comparados: [1..9] → "ene–sep"; [9] → "sep"; sueltos → "7 meses". */
export function monthsLabel(months: number[]): string {
  if (months.length === 0) return ''
  const sorted = [...months].sort((a, b) => a - b)
  const first = sorted[0]
  const last = sorted[sorted.length - 1]
  if (sorted.length === 1) return monthName(first, 'short')
  const contiguous = last - first + 1 === sorted.length
  return contiguous ? `${monthName(first, 'short')}–${monthName(last, 'short')}` : `${sorted.length} meses`
}

/** Como `monthsLabel`, pero en el orden del calendario (Año Toronto: nov–oct). */
export function monthsLabelInOrder(months: number[], order: number[]): string {
  const present = order.filter((m) => months.includes(m))
  if (present.length === 0) return ''
  if (present.length === 1) return monthName(present[0], 'short')
  const firstIndex = order.indexOf(present[0])
  const lastIndex = order.indexOf(present[present.length - 1])
  const contiguous = present.length === lastIndex - firstIndex + 1
  return contiguous
    ? `${monthName(present[0], 'short')}–${monthName(present[present.length - 1], 'short')}`
    : `${present.length} meses`
}

/**
 * Rótulo de un tramo de meses sin datos en la gráfica: los que todavía no llegan
 * ("Meses por venir · oct–dic") o los que no tienen ciclo ("Sin ciclo de
 * facturación · ene–oct"). `short` es para tramos angostos (3 o 4 meses).
 */
export function describeGap(
  start: number,
  end: number,
  year: number,
  today: Date = new Date()
): { long: string; short: string } {
  const months = monthsLabel(Array.from({ length: end - start + 1 }, (_, i) => start + i))
  const future = year > today.getFullYear() || (year === today.getFullYear() && start > today.getMonth() + 1)
  return future
    ? { long: `Meses por venir · ${months}`, short: `Por venir · ${months}` }
    : { long: `Sin ciclo de facturación · ${months}`, short: `Sin ciclo · ${months}` }
}

function fractionDigits(value: number): number {
  const abs = Math.abs(value)
  if (abs >= 100) return 0
  if (abs >= 10) return 1
  return 2
}

export function formatNumber(value: number | null | undefined, digits?: number): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const max = digits ?? fractionDigits(value)
  return value.toLocaleString('es-PE', { minimumFractionDigits: 0, maximumFractionDigits: max })
}

/** "12,346 kWh"; "—" si no hay dato (null nunca es 0). */
export function formatConsumption(value: number | null | undefined, unit: string): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return `${formatNumber(value)} ${unit}`
}

export function currencySymbol(currency: string): string {
  return CURRENCY_SYMBOLS[currency] ?? (currency === 'EUR' ? '€' : `${currency} `)
}

/**
 * Número corto para escribir encima de una barra: "8,311", "58.2k", "1.34M".
 * Hasta 9,999 va completo; desde ahí se abrevia para que entre en la columna.
 */
export function formatCompact(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${(value / 1_000_000).toLocaleString('es-PE', { maximumFractionDigits: 2 })}M`
  if (abs >= 10_000) return `${(value / 1000).toLocaleString('es-PE', { maximumFractionDigits: abs >= 100_000 ? 0 : 1 })}k`
  return formatNumber(value)
}

/** Monto corto: "S/4,987", "S/58.2k". */
export function formatCompactAmount(value: number | null | undefined, currency: string | null | undefined): string {
  if (value == null || !Number.isFinite(value) || !currency) return '—'
  if (Math.abs(value) < 10_000) return formatAmount(value, currency)
  return `${currencySymbol(currency)}${formatCompact(value)}`
}

/** "S/5,432" (sin decimales desde 100) / "S/48.20"; "—" si no hay dato. */
export function formatAmount(value: number | null | undefined, currency: string | null | undefined): string {
  if (value == null || !Number.isFinite(value) || !currency) return '—'
  return `${currencySymbol(currency)}${amountNumber(value)}`
}

/** Montos de un ciclo en todas sus monedas, sin convertir: "S/1,200 + $300"; "—" si no hay. */
export function formatAmounts(amounts: Record<string, number>): string {
  const entries = Object.entries(amounts)
  return entries.length > 0 ? entries.map(([currency, amount]) => formatAmount(amount, currency)).join(' + ') : '—'
}

/** Tarifa unitaria de un ciclo: "S/0.6512 por kWh". */
export function formatRate(rate: { value: number; currency: string | null; unit: string } | null | undefined): string | null {
  if (!rate) return null
  const symbol = rate.currency ? currencySymbol(rate.currency) : ''
  return `${symbol}${formatNumber(rate.value, 4)} por ${rate.unit}`
}

function amountNumber(value: number): string {
  const digits = Math.abs(value) >= 100 ? 0 : 2
  return value.toLocaleString('es-PE', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/**
 * Cifra partida en símbolo, número y unidad, para escribir el número grande y lo
 * demás chico en las tarjetas: { prefix: 'S/', value: '4,987' }, { value: '8,311', suffix: 'kWh' }.
 */
export interface FigureParts {
  prefix?: string
  value: string
  suffix?: string
}

const NO_FIGURE: FigureParts = { value: '—' }

export function amountParts(value: number | null | undefined, currency: string | null | undefined): FigureParts {
  if (value == null || !Number.isFinite(value) || !currency) return NO_FIGURE
  return { prefix: currencySymbol(currency), value: amountNumber(value) }
}

export function consumptionParts(value: number | null | undefined, unit: string): FigureParts {
  if (value == null || !Number.isFinite(value)) return NO_FIGURE
  return { value: formatNumber(value), suffix: unit }
}

/** "+8.2%" / "−8.2%" (signo menos tipográfico); "—" si no se puede calcular. */
export function formatPercentChange(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return '—'
  const sign = pct > 0 ? '+' : pct < 0 ? '−' : ''
  return `${sign}${Math.abs(pct).toFixed(1)}%`
}

function parseDate(dateStr: string | null): Date | null {
  if (!dateStr) return null
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d)
}

/** Fechas reales de los ciclos: "1 ene – 30 sep"; con años distintos, "15 dic 2025 – 14 ene". */
export function formatPeriod(start: string | null, end: string | null): string {
  const s = parseDate(start)
  const e = parseDate(end)
  if (!s || !e) return '—'
  const startYear = s.getFullYear() !== e.getFullYear() ? ` ${s.getFullYear()}` : ''
  return `${s.getDate()} ${monthName(s.getMonth() + 1, 'short')}${startYear} – ${e.getDate()} ${monthName(e.getMonth() + 1, 'short')}`
}

/** "24 de septiembre, 05:30" (hora local). */
export function formatCalculatedAt(iso: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const time = date.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${date.getDate()} de ${monthName(date.getMonth() + 1)}, ${time}`
}

/** "24 sep 2026, 05:30" (compacta, con año; hora local). */
export function formatCalculatedAtShort(iso: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const time = date.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${date.getDate()} ${monthName(date.getMonth() + 1, 'short')} ${date.getFullYear()}, ${time}`
}

/** Tiempo transcurrido desde el cálculo: "hace un momento", "hace 5 min", "hace 7 h", "hace 2 días". */
export function formatCalculatedAgo(iso: string | null, now: Date = new Date()): string | null {
  if (!iso) return null
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return null
  const seconds = Math.max(0, Math.floor((now.getTime() - time) / 1000))
  if (seconds < 60) return 'hace un momento'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  return `hace ${days} ${days === 1 ? 'día' : 'días'}`
}

// ─── Motivos de parcialidad (`partial_reasons`) ───────────────────────────────

export type PartialTone = 'neutral' | 'warning'

interface PartialReasonInfo {
  label: string
  hint: string
  tone: PartialTone
}

const PARTIAL_REASONS: Record<string, PartialReasonInfo> = {
  non_calendar_cycle: {
    label: 'Ciclo no calendario',
    hint: 'El ciclo no coincide con el mes calendario: cuenta en el mes en que termina.',
    tone: 'neutral',
  },
  missing_headquarters: {
    label: 'Sedes sin ciclo',
    hint: 'Algunas sedes elegidas no tienen ciclo de facturación en ese mes.',
    tone: 'neutral',
  },
  missing_totals: {
    label: 'Sin totales',
    hint: 'Algún ciclo todavía no tiene el consumo o el monto calculado.',
    tone: 'warning',
  },
  current_cycle: {
    label: 'Ciclo en curso',
    hint: 'Incluye el ciclo vigente: es lo acumulado hasta el último cálculo, no una proyección.',
    tone: 'neutral',
  },
  grace_period: {
    label: 'Puede cambiar',
    hint: 'El ciclo cerró hace pocos días y puede cambiar si llegan lecturas tardías.',
    tone: 'warning',
  },
  missing_months: {
    label: 'Faltan meses',
    hint: 'El año tiene meses sin ciclo de facturación.',
    tone: 'neutral',
  },
  year_in_progress: {
    label: 'Año en curso',
    hint: 'El año todavía no termina.',
    tone: 'neutral',
  },
}

const UNKNOWN_REASON: PartialReasonInfo = { label: 'Datos parciales', hint: 'El dato puede estar incompleto.', tone: 'neutral' }

/** Motivos en español (nunca el código del backend), sin repetidos y en el orden del backend. */
export function describePartialReasons(reasons: string[]): PartialReasonInfo[] {
  const seen = new Set<string>()
  const out: PartialReasonInfo[] = []
  for (const reason of reasons) {
    const info = PARTIAL_REASONS[reason] ?? UNKNOWN_REASON
    if (seen.has(info.label)) continue
    seen.add(info.label)
    out.push(info)
  }
  return out
}
