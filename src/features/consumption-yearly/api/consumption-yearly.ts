import { apiFetch } from '@/lib/api-client'
import type { ConsumptionYearlyResponse, Resource, YearType } from '../types'

/**
 * A quién se le pide el histórico:
 * - `headquarter`: una sede (trae la tarifa unitaria de cada mes).
 * - `enterprise`: varias sedes de la empresa sumadas; cada mes trae el detalle por sede en `periods`.
 */
export type ConsumptionYearlyScope =
  | { kind: 'headquarter'; headquarterId: number }
  | { kind: 'enterprise'; enterpriseId: number; headquarterIds?: number[] }

export interface ConsumptionYearlyOptions {
  /** Filtra a un año. Sin él llegan todos los años disponibles. */
  year?: number
  /** `fiscal` = Año Toronto (nov–oct, por año de cierre). Sin él, año calendario. */
  yearType?: YearType
}

function assertPositiveId(value: number, label: string) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${label} debe ser un entero positivo`)
  }
}

export function buildConsumptionYearlyPath(
  resource: Resource,
  scope: ConsumptionYearlyScope,
  options: ConsumptionYearlyOptions = {}
): string {
  const params = new URLSearchParams()

  let base: string
  if (scope.kind === 'headquarter') {
    assertPositiveId(scope.headquarterId, 'headquarterId')
    base = `/headquarter/${scope.headquarterId}/${resource}/consumption-yearly/`
  } else {
    assertPositiveId(scope.enterpriseId, 'enterpriseId')
    base = `/enterprise/${scope.enterpriseId}/${resource}/consumption-yearly/`
    if (scope.headquarterIds) {
      // El backend responde 400 si `headquarter_ids` llega vacío: sin sedes no hay nada que pedir.
      if (scope.headquarterIds.length === 0) throw new Error('headquarterIds no puede venir vacío')
      scope.headquarterIds.forEach((id) => assertPositiveId(id, 'headquarterIds'))
      params.set('headquarter_ids', scope.headquarterIds.join(','))
    }
  }

  if (options.year != null) {
    if (!Number.isInteger(options.year) || options.year < 1000 || options.year > 9999) {
      throw new Error('year debe tener cuatro dígitos (YYYY)')
    }
    params.set('year', String(options.year))
  }

  if (options.yearType === 'fiscal') {
    params.set('year_type', 'fiscal')
  }

  const query = params.toString()
  return query ? `${base}?${query}` : base
}

/** Histórico de consumo y montos por año y mes (energía en kWh, agua en m³). */
export function fetchConsumptionYearly(
  resource: Resource,
  scope: ConsumptionYearlyScope,
  options?: ConsumptionYearlyOptions
): Promise<ConsumptionYearlyResponse> {
  return apiFetch<ConsumptionYearlyResponse>(buildConsumptionYearlyPath(resource, scope, options))
}
