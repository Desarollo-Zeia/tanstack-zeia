import { describe, expect, it } from 'vitest'
import type { ConsumptionDistributionResponse, ConsumptionResult, ElectricalPanel } from '../types'
import type { CurrencyCost } from './network-cost'
import { pointKey } from './network-map'
import {
  buildCompanyLayerView,
  buildCompanyNetwork,
  compareSedes,
  companyMainCurrency,
  type CompanyCostState,
  type CompanySedeInput,
} from './network-company'

function mainRow(id: number, name: string, kwh: number): ConsumptionResult {
  return {
    measurement_point_id: id,
    measurement_point_name: name,
    device_name: null,
    is_main: true,
    is_active: true,
    consumption_kwh: kwh,
    consumption_percentage: 100,
    channel: null,
    type: null,
    capacity: null,
    hardware: null,
    first_reading_value: null,
    last_reading_value: null,
    first_reading_time: null,
    last_reading_time: null,
  }
}

function distribution(sedeId: number, panelId: number, name: string, kwh: number): ConsumptionDistributionResponse {
  return {
    headquarter_id: sedeId,
    electrical_panel_id: panelId,
    electrical_panel_name: name,
    main_consumption_kwh: kwh,
    total_measurement_points: 1,
    date_range: { type: 'custom', start_date: '2026-11-01', end_date: '2026-11-10' },
    results: [mainRow(panelId * 10, `General ${name}`, kwh)],
  }
}

type PanelSpec = { id: number; name: string; kwh?: number; error?: boolean }

function sede(id: number, name: string, panels: PanelSpec[]): CompanySedeInput {
  return {
    id,
    name,
    panels: panels.map((p) => ({
      panel: { id: p.id, name: p.name, is_active: true, type: 'trifasico', threads: 4 } as ElectricalPanel,
      isError: p.error ?? false,
      data: p.kwh == null ? undefined : distribution(id, p.id, p.name, p.kwh),
    })),
  }
}

// SITE Barranco: 800 kWh en dos tableros (600 + 200); Jockey Plaza: 200 kWh en uno.
const SITE = sede(1, 'SITE Barranco', [
  { id: 10, name: 'TG-1', kwh: 600 },
  { id: 11, name: 'TD-Aire', kwh: 200 },
])
const JOCKEY = sede(2, 'Jockey Plaza', [{ id: 20, name: 'TG-N', kwh: 200 }])

function costState(entries: Array<[number, CurrencyCost[]]>, failed: number[] = []): CompanyCostState {
  return { bySede: new Map(entries), failed: new Set(failed), isLoading: false }
}

const PEN = (amount: number, pricePerKwh: number): CurrencyCost => ({ currency: 'PEN', amount, pricePerKwh })

describe('buildCompanyNetwork', () => {
  it('cada sede es una columna con sus tableros debajo, de mayor a menor', () => {
    const { model } = buildCompanyNetwork([JOCKEY, SITE])

    expect(model.totalKwh).toBe(1000)
    expect(model.isComplete).toBe(true)
    const site = model.panels.find((c) => c.id === 1)!
    expect(site).toMatchObject({ name: 'SITE Barranco', kwh: 800, shareOfSede: 80, typeLabel: '2 tableros', isPeak: true })
    expect(site.points.map((p) => p.name)).toEqual(['TG-1', 'TD-Aire'])
    // % de su sede y % de todas las sedes
    expect(site.points[0]).toMatchObject({ key: pointKey(1, 10), id: 10, panelId: 1, shareOfPanel: 75, shareOfSede: 60, isPeak: true })
    expect(model.panels.find((c) => c.id === 2)).toMatchObject({ typeLabel: '1 tablero', isPeak: false })
    // Los que más consumen entre todas las sedes (TD-Aire y TG-N empatan en 200)
    expect(model.topPoints[0].name).toBe('TG-1')
    expect(model.topPoints).toHaveLength(3)
  })

  it('una sede a medio cargar no muestra un total parcial ni se marca el mayor consumo', () => {
    const loading = sede(3, 'Agencia Barranco', [{ id: 30, name: 'TG-N' }])
    const { model } = buildCompanyNetwork([SITE, loading])

    expect(model.isComplete).toBe(false)
    expect(model.panels.find((c) => c.id === 3)?.status).toBe('loading')
    expect(model.panels.some((c) => c.isPeak)).toBe(false)
  })

  it('una sede cuyos tableros no cargaron queda en error', () => {
    const broken = sede(3, 'Agencia Barranco', [{ id: 30, name: 'TG-N', error: true }])
    expect(buildCompanyNetwork([SITE, broken]).model.panels.find((c) => c.id === 3)?.status).toBe('error')
  })
})

describe('buildCompanyLayerView: consumo', () => {
  it('la empresa, cada sede con su % del total y cada tablero con su % de la sede', () => {
    const view = buildCompanyLayerView('consumo', buildCompanyNetwork([SITE, JOCKEY]), costState([]))

    expect(view.sede).toMatchObject({ value: '1,000', unit: 'kWh', caption: '2 sedes · 3 tableros' })
    expect(view.panels.get(1)).toMatchObject({ value: '800', secondary: '80.0%', tone: 'peak', badge: 'Mayor consumo' })
    expect(view.points.get(pointKey(1, 10))).toMatchObject({ value: '600', secondary: '75.0%', tone: 'peak' })
    expect(view.points.get(pointKey(2, 20))).toMatchObject({ value: '200', secondary: '100.0%', tone: 'flow' })
  })
})

describe('buildCompanyLayerView: costo', () => {
  it('cada sede con sus cargos de energía y cada tablero con el precio de su sede', () => {
    const company = buildCompanyNetwork([SITE, JOCKEY])
    const view = buildCompanyLayerView('costo', company, costState([[1, [PEN(400, 0.5)]], [2, [PEN(60, 0.3)]]]))

    expect(view.sede.value).toBe('S/460')
    expect(view.panels.get(1)).toMatchObject({ value: 'S/400', secondary: '87.0%', tone: 'peak', badge: 'Mayor costo' })
    // 600 kWh × S/0.50 en SITE; 200 kWh × S/0.30 en Jockey
    expect(view.points.get(pointKey(1, 10))).toMatchObject({ value: 'S/300', tone: 'peak' })
    expect(view.points.get(pointKey(2, 20))).toMatchObject({ value: 'S/60.00' })
  })

  it('una sede sin tarifa o sin datos lo dice, sin inventar un monto', () => {
    const company = buildCompanyNetwork([SITE, JOCKEY, sede(3, 'Agencia Barranco', [{ id: 30, name: 'TG-N', kwh: 50 }])])
    const view = buildCompanyLayerView('costo', company, costState([[1, [PEN(400, 0.5)]], [2, []]], [3]))

    expect(view.panels.get(2)?.secondary).toBe('Sin tarifa configurada')
    expect(view.points.get(pointKey(2, 20))?.secondary).toBe('Sin tarifa configurada')
    expect(view.panels.get(3)).toMatchObject({ secondary: 'Sin datos de costo', secondaryTone: 'warning' })
    expect(view.sede).toMatchObject({ value: 'S/400', caption: '1 sede sin tarifa' })
    expect(view.error).toBeNull()
  })

  it('mientras llegan los cargos no hay total ni "mayor costo"', () => {
    const company = buildCompanyNetwork([SITE, JOCKEY])
    const view = buildCompanyLayerView('costo', company, { ...costState([[1, [PEN(400, 0.5)]]]), isLoading: true })

    expect(view.sede.value).toBeNull()
    expect(view.panels.get(2)?.secondary).toBe('Cargando…')
    expect(view.panels.get(1)?.badge).toBeNull()
  })

  it('las monedas no se suman: la principal es la de mayor importe', () => {
    const usd: CurrencyCost = { currency: 'USD', amount: 50, pricePerKwh: null }
    expect(companyMainCurrency(new Map([[1, [PEN(400, 0.5)]], [2, [usd]]]))).toBe('PEN')
    const view = buildCompanyLayerView('costo', buildCompanyNetwork([SITE, JOCKEY]), costState([[1, [PEN(400, 0.5)]], [2, [usd]]]))
    expect(view.sede).toMatchObject({ value: 'S/400', caption: '+ $50.00' })
    expect(view.panels.get(2)).toMatchObject({ value: '$50.00', share: 0 })
  })
})

describe('compareSedes', () => {
  it('de la sede que más consume a la que menos, con su gasto, su consumo por día y sus tableros', () => {
    const company = buildCompanyNetwork([JOCKEY, SITE])
    const { rows, totalKwh, currency, totalAmount } = compareSedes(company, costState([[1, [PEN(400, 0.5)]], [2, [PEN(60, 0.3)]]]), 10)

    expect(rows.map((r) => r.name)).toEqual(['SITE Barranco', 'Jockey Plaza'])
    expect(rows[0]).toMatchObject({ kwh: 800, share: 80, kwhPerDay: 80, amount: 400, otherAmounts: null })
    expect(rows[0].panels).toEqual([
      { id: 10, name: 'TG-1', kwh: 600, share: 75 },
      { id: 11, name: 'TD-Aire', kwh: 200, share: 25 },
    ])
    expect({ totalKwh, currency, totalAmount }).toEqual({ totalKwh: 1000, currency: 'PEN', totalAmount: 460 })
  })
})
