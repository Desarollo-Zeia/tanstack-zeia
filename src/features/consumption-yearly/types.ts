import type { Resource } from '@/features/auth/hooks/use-resource'
import type { HeadquarterDepartment } from '@/features/dashboard/types'

export type { Resource }

export type YearType = 'calendar' | 'fiscal'

// ─── Respuesta de GET .../{energy|water}/consumption-yearly/ ─────────────────
// Ver CONSUMPTION_YEARLY_API.md (sección 12.1) y api/README.md.
// Regla del backend: un dato que falta llega en null, nunca en 0.

export interface ConsumptionYearlyCoverage {
  selected_headquarters: number
  headquarters_with_cycle: number
  headquarters_with_totals: number
}

/** Ciclo de una sede en un mes. Solo llega cuando la consulta tiene dos o más sedes. */
export interface ConsumptionYearlyPeriod {
  headquarter_id: number
  headquarter_name: string | null
  billing_cycle_id: number
  period_start: string
  period_end: string
  is_current: boolean
  consumption: number | null
  total_amount: number | null
  currency: string | null
  totals_by_currency: Record<string, number>
}

export interface ConsumptionYearlyMonthBase {
  /** 1 a 12. El mes de un ciclo es el de su fecha de fin. */
  month: number
  /** Posición en el año fiscal (1 = noviembre … 12 = octubre). Solo en modo fiscal. */
  fiscal_month?: number
  /** Año calendario real del mes en modo fiscal (nov–dic son del año anterior al de cierre). */
  calendar_year?: number
  has_cycle: boolean
  /** true solo si todos los ciclos del mes tienen consumo y monto. */
  has_totals: boolean
  consumption: number | null
  /** Solo si todos los montos quedan en una moneda; si no, usar `totals_by_currency`. */
  total_amount: number | null
  currency: string | null
  currency_symbol: string | null
  totals_by_currency: Record<string, number>
  coverage: ConsumptionYearlyCoverage
  is_partial: boolean
  partial_reasons: string[]
  period_start: string | null
  period_end: string | null
  totals_period_end: string | null
  totals_calculated_at: string | null
  periods?: ConsumptionYearlyPeriod[]
}

export interface EnergyConsumptionYearlyMonth extends ConsumptionYearlyMonthBase {
  /** Tarifa de energía activa del ciclo. Solo con una sede y sin tarifa punta/fuera de punta. */
  active_energy_rate: number | null
  active_energy_rate_currency: string | null
  active_energy_rate_unit: 'kWh' | 'MWh' | null
}

export interface WaterConsumptionYearlyMonth extends ConsumptionYearlyMonthBase {
  /** Tarifa de agua potable del ciclo. Solo con una sede. */
  potable_rate: number | null
  potable_rate_currency: string | null
}

export type ConsumptionYearlyMonth = EnergyConsumptionYearlyMonth | WaterConsumptionYearlyMonth

export interface ConsumptionYearlyYear<M extends ConsumptionYearlyMonthBase = ConsumptionYearlyMonth> {
  year: number
  /** Rango nominal del año fiscal (solo en modo fiscal). */
  period_start?: string | null
  period_end?: string | null
  consumption: number | null
  total_amount: number | null
  currency: string | null
  currency_symbol: string | null
  totals_by_currency: Record<string, number>
  months_with_cycle: number
  is_partial: boolean
  partial_reasons: string[]
  /** Siempre 12 meses, de enero a diciembre. */
  months: M[]
}

export interface ConsumptionYearlyResponse<M extends ConsumptionYearlyMonthBase = ConsumptionYearlyMonth> {
  enterprise_id: number
  headquarter_ids: number[]
  /** 'kWh' en energía, 'm³' en agua. */
  unit: string
  /** Tipo de año pedido al backend. Sin el campo = año calendario. */
  year_type?: YearType
  /** Todos los años con ciclos de la selección, en orden ascendente (aunque se filtre por `year`). */
  available_years: number[]
  results: ConsumptionYearlyYear<M>[]
}

export type EnergyConsumptionYearlyResponse = ConsumptionYearlyResponse<EnergyConsumptionYearlyMonth>
export type WaterConsumptionYearlyResponse = ConsumptionYearlyResponse<WaterConsumptionYearlyMonth>

// ─── Sedes para los filtros ───────────────────────────────────────────────────

/** Sede de energía o de agua, con lo que necesitan los filtros (ubicación + nombre). */
export interface YearlySede {
  id: number
  name: string
  isActive: boolean
  department: HeadquarterDepartment | null
}
