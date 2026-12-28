import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as apiClient from '@/lib/api-client'
import { buildConsumptionYearlyPath, fetchConsumptionYearly } from './consumption-yearly'
import { buildResponse } from '../fixtures'

describe('buildConsumptionYearlyPath', () => {
  it('arma la ruta de una sede de energía y de agua', () => {
    expect(buildConsumptionYearlyPath('energy', { kind: 'headquarter', headquarterId: 67 })).toBe(
      '/headquarter/67/energy/consumption-yearly/'
    )
    expect(buildConsumptionYearlyPath('water', { kind: 'headquarter', headquarterId: 199 })).toBe(
      '/headquarter/199/water/consumption-yearly/'
    )
  })

  it('agrega el año cuando se pide', () => {
    expect(buildConsumptionYearlyPath('energy', { kind: 'headquarter', headquarterId: 67 }, { year: 2026 })).toBe(
      '/headquarter/67/energy/consumption-yearly/?year=2026'
    )
  })

  it('pide varias sedes de la empresa separadas por coma', () => {
    const path = buildConsumptionYearlyPath(
      'energy',
      { kind: 'enterprise', enterpriseId: 34, headquarterIds: [67, 68] },
      { year: 2026 }
    )
    const [base, query] = path.split('?')
    expect(base).toBe('/enterprise/34/energy/consumption-yearly/')
    const params = new URLSearchParams(query)
    expect(params.get('headquarter_ids')).toBe('67,68')
    expect(params.get('year')).toBe('2026')
  })

  it('sin lista de sedes deja que el backend use todas las de la empresa', () => {
    expect(buildConsumptionYearlyPath('water', { kind: 'enterprise', enterpriseId: 3 })).toBe(
      '/enterprise/3/water/consumption-yearly/'
    )
  })

  it('pide el Año Toronto con year_type=fiscal', () => {
    expect(
      buildConsumptionYearlyPath('energy', { kind: 'headquarter', headquarterId: 67 }, { yearType: 'fiscal' })
    ).toBe('/headquarter/67/energy/consumption-yearly/?year_type=fiscal')
    expect(
      buildConsumptionYearlyPath(
        'water',
        { kind: 'enterprise', enterpriseId: 3, headquarterIds: [1, 2] },
        { year: 2026, yearType: 'fiscal' }
      )
    ).toBe('/enterprise/3/water/consumption-yearly/?headquarter_ids=1%2C2&year=2026&year_type=fiscal')
  })

  it('rechaza lo que el backend respondería con 400', () => {
    expect(() =>
      buildConsumptionYearlyPath('energy', { kind: 'enterprise', enterpriseId: 34, headquarterIds: [] })
    ).toThrow(/vacío/)
    expect(() =>
      buildConsumptionYearlyPath('energy', { kind: 'enterprise', enterpriseId: 34, headquarterIds: [67, 0] })
    ).toThrow(/entero positivo/)
    expect(() => buildConsumptionYearlyPath('energy', { kind: 'headquarter', headquarterId: 67 }, { year: 26 })).toThrow(
      /YYYY/
    )
  })
})

describe('fetchConsumptionYearly', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('llama a apiFetch con la ruta armada y devuelve la respuesta', async () => {
    const response = buildResponse({
      headquarterIds: [67],
      years: [{ year: 2026, months: { 9: { consumption: 1234.5, amount: 456.78, rate: 0.6 } } }],
    })
    const spy = vi.spyOn(apiClient, 'apiFetch').mockResolvedValue(response)

    const result = await fetchConsumptionYearly('energy', { kind: 'headquarter', headquarterId: 67 })

    expect(spy).toHaveBeenCalledWith('/headquarter/67/energy/consumption-yearly/')
    expect(result.unit).toBe('kWh')
    expect(result.results[0].months).toHaveLength(12)
    expect(result.results[0].months[9].consumption).toBeNull()
  })
})
