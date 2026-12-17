import type { BillingCalculateItem, BillingCalculateResponse } from '../types'
import { CURRENCY_SYMBOLS } from './billing-format'

/**
 * La plata del Mapa de Red: lo que cuesta la energía de cada elemento.
 *
 * `billing-calculate` trae los cargos de la sede con su consumo y su precio
 * (p.ej. energía en hora punta y fuera de punta, en USD/MWh). Con eso sale el
 * precio medio del kWh de la sede y, multiplicado por los kWh de cada tablero
 * o punto, lo que le toca de los cargos de energía. Es un estimado: los cargos
 * por potencia y por energía reactiva dependen de otras cosas y no se reparten.
 * Cada moneda va por separado, como en la factura: nunca se suman ni se convierten.
 */

export interface EnergyCharge {
  code: string
  name: string
  currency: string
  /** Importe del cargo en el período. */
  value: number
  /** Energía facturada por este cargo, en kWh (null si el backend no la informa). */
  consumptionKwh: number | null
}

export interface EnergyCharges {
  charges: EnergyCharge[]
}

export interface CurrencyCost {
  currency: string
  amount: number
  /** Precio medio del kWh en esta moneda (null si no se conoce la energía facturada). */
  pricePerKwh: number | null
}

const UNIT_TO_KWH: Record<string, number> = { kwh: 1, mwh: 1000, wh: 0.001 }

function toKwh(consumption: number | null | undefined, unit: string | null | undefined): number | null {
  if (consumption == null || !Number.isFinite(consumption)) return null
  const factor = unit ? UNIT_TO_KWH[unit.trim().toLowerCase()] : undefined
  return factor != null ? consumption * factor : null
}

/** Cargo por energía activa: tiene consumo y precio, no es de potencia ni de reactiva. */
function isActiveEnergyCharge(item: BillingCalculateItem): boolean {
  const details = item.details as Record<string, unknown> | null
  if (!details || typeof details !== 'object') return false
  return 'consumption' in details && !('active_energy_consumption' in details) && !('max_power' in details)
}

export function extractEnergyCharges(response: BillingCalculateResponse | undefined): EnergyCharges {
  const charges: EnergyCharge[] = []
  for (const item of response?.results ?? []) {
    if (item.value == null || !Number.isFinite(item.value) || !isActiveEnergyCharge(item)) continue
    const details = item.details as { consumption: number | null; unit: string }
    charges.push({
      code: item.code,
      name: item.name,
      currency: item.currency,
      value: item.value,
      consumptionKwh: toKwh(details.consumption, details.unit),
    })
  }
  return { charges }
}

/** Une los cargos de dos períodos seguidos (importe y energía se suman). */
export function mergeEnergyCharges(earlier: EnergyCharges, later: EnergyCharges): EnergyCharges {
  const byKey = new Map<string, EnergyCharge>()
  for (const charge of [...earlier.charges, ...later.charges]) {
    const key = `${charge.code}|${charge.currency}`
    const prev = byKey.get(key)
    byKey.set(
      key,
      prev
        ? {
            ...prev,
            value: prev.value + charge.value,
            consumptionKwh:
              prev.consumptionKwh == null && charge.consumptionKwh == null
                ? null
                : (prev.consumptionKwh ?? 0) + (charge.consumptionKwh ?? 0),
          }
        : { ...charge }
    )
  }
  return { charges: [...byKey.values()] }
}

/** Cargos de energía de la sede por moneda, con el precio medio del kWh. */
export function summarizeEnergyCost(charges: EnergyCharges | null | undefined): CurrencyCost[] {
  const byCurrency = new Map<string, { amount: number; kwh: number; kwhKnown: boolean }>()
  for (const charge of charges?.charges ?? []) {
    const prev = byCurrency.get(charge.currency) ?? { amount: 0, kwh: 0, kwhKnown: true }
    byCurrency.set(charge.currency, {
      amount: prev.amount + charge.value,
      kwh: prev.kwh + (charge.consumptionKwh ?? 0),
      kwhKnown: prev.kwhKnown && charge.consumptionKwh != null,
    })
  }
  return [...byCurrency.entries()]
    .map(([currency, { amount, kwh, kwhKnown }]) => ({
      currency,
      amount,
      pricePerKwh: kwhKnown && kwh > 0 ? amount / kwh : null,
    }))
    .sort((a, b) => b.amount - a.amount)
}

/**
 * Lo que le toca a un tablero o punto: sus kWh por el precio medio del kWh.
 * Si no se conoce la energía facturada, se reparte por su participación en la sede.
 */
export function allocateEnergyCost(kwh: number, sedeKwh: number, sedeCost: CurrencyCost[]): CurrencyCost[] {
  return sedeCost.map((c) => ({
    currency: c.currency,
    pricePerKwh: c.pricePerKwh,
    amount: c.pricePerKwh != null ? kwh * c.pricePerKwh : sedeKwh > 0 ? (c.amount * kwh) / sedeKwh : 0,
  }))
}

/** "$1,235" / "S/48.20": sin decimales desde 100. */
export function formatMoneyCompact(value: number, currency: string): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `
  const digits = Math.abs(value) >= 100 ? 0 : 2
  return `${symbol}${value.toLocaleString('es-PE', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

/** "$0.081 por kWh" */
export function formatPricePerKwh(cost: CurrencyCost): string | null {
  return formatPricePerUnit(cost, 'kWh')
}

/** "$0.081 por kWh", "S/2.500 por m³": el precio medio en la unidad de la red. */
export function formatPricePerUnit(cost: CurrencyCost, unit: string): string | null {
  if (cost.pricePerKwh == null) return null
  const symbol = CURRENCY_SYMBOLS[cost.currency] ?? `${cost.currency} `
  return `${symbol}${cost.pricePerKwh.toLocaleString('es-PE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} por ${unit}`
}

/** Todas las monedas en una línea: "$1,235 + S/48.20". */
export function formatCostLine(costs: CurrencyCost[]): string {
  return costs.map((c) => formatMoneyCompact(c.amount, c.currency)).join(' + ')
}
