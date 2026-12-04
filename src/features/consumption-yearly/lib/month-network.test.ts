import { describe, it, expect } from 'vitest'
import { buildCompanyNetwork, type CompanyCostState, type CompanySedeInput } from '@/features/dashboard/lib/network-company'
import type {
  ConsumptionDistributionResponse,
  ConsumptionResult,
  ElectricalPanel,
  Headquarter,
} from '@/features/dashboard/types'
import { pointKey } from '@/features/dashboard/lib/network-map'
import { buildResponse } from '../fixtures'
import { buildMonthNetworkView, monthCycleSedes, yearCycleSedes } from './month-network'

const panel = (id: number, name: string, isActive = true): ElectricalPanel => ({
  id,
  name,
  is_active: isActive,
  type: 'trifasico',
  threads: 3,
})

const headquarters: Headquarter[] = [
  { id: 199, name: 'Sede Central', is_active: true, electrical_panels: [panel(11, 'TG-Central'), panel(12, 'TD-Cocina'), panel(13, 'TD-Viejo', false)] },
  { id: 200, name: 'Sede Arequipa', is_active: true, electrical_panels: [panel(21, 'TG-Arequipa')] },
  { id: 201, name: 'Sede Cusco', is_active: true, electrical_panels: [] },
]

describe('monthCycleSedes', () => {
  const today = new Date(2026, 2, 10)

  it('con varias sedes, cada una va con su propio ciclo del mes', () => {
    const response = buildResponse({
      headquarterIds: [199, 200, 201],
      years: [
        {
          year: 2026,
          months: {
            2: {
              consumption: 1610,
              amount: 1205,
              periods: [
                { id: 199, consumption: 1200, amount: 900 },
                { id: 200, consumption: 400, amount: 300, start: '2026-01-16', end: '2026-02-15' },
                { id: 201, consumption: 10, amount: 5 },
              ],
            },
          },
        },
      ],
    })
    const scope = monthCycleSedes(response.results[0].months[1], [199, 200, 201], headquarters, today)

    expect(scope.sedes.map((s) => [s.id, s.ranges])).toEqual([
      [199, [{ dateAfter: '2026-02-01', dateBefore: '2026-02-28' }]],
      [200, [{ dateAfter: '2026-01-16', dateBefore: '2026-02-15' }]],
    ])
    expect(scope.sedes.map((s) => s.cycles)).toEqual([
      [{ start: '2026-02-01', end: '2026-02-28' }],
      [{ start: '2026-01-16', end: '2026-02-15' }],
    ])
    expect(scope.sedes[1].cycleLabel).toBe('16 ene – 15 feb')
    // Solo los tableros activos
    expect(scope.sedes[0].panels.map((p) => p.id)).toEqual([11, 12])
    expect(scope.withoutPanels).toEqual(['Sede Cusco'])
  })

  it('con una sede el ciclo es el del mes, y el ciclo en curso llega hasta hoy', () => {
    const response = buildResponse({
      headquarterIds: [200],
      years: [{ year: 2026, months: { 3: { consumption: 90, amount: 54, reasons: ['current_cycle'] } } }],
    })
    const scope = monthCycleSedes(response.results[0].months[2], [200], headquarters, today)

    expect(scope.sedes).toHaveLength(1)
    expect(scope.sedes[0].ranges).toEqual([{ dateAfter: '2026-03-01', dateBefore: '2026-03-10' }])
    expect(scope.sedes[0].cycleLabel).toBe('1 mar – 10 mar (hasta hoy)')
    // Los cargos se piden con el ciclo entero: el backend calcula hasta hoy con la tarifa del ciclo
    expect(scope.sedes[0].cycles).toEqual([{ start: '2026-03-01', end: '2026-03-31' }])
  })

  it('sin ciclo ese mes no hay nada que desglosar', () => {
    const response = buildResponse({ headquarterIds: [200], years: [{ year: 2026, months: {} }] })
    expect(monthCycleSedes(response.results[0].months[0], [200], headquarters, today)).toEqual({ sedes: [], withoutPanels: [] })
  })
})

describe('yearCycleSedes', () => {
  const today = new Date(2026, 2, 10)

  it('sin mes, cada sede va con todos sus ciclos del año y los ciclos seguidos se piden juntos', () => {
    const response = buildResponse({
      headquarterIds: [199, 200, 201],
      years: [
        {
          year: 2026,
          months: {
            1: {
              consumption: 1300,
              amount: 1000,
              periods: [
                { id: 199, consumption: 1000, amount: 800 },
                { id: 200, consumption: 300, amount: 200, start: '2025-12-16', end: '2026-01-15' },
                { id: 201, consumption: 10, amount: 5 },
              ],
            },
            2: {
              consumption: 1600,
              amount: 1200,
              periods: [
                { id: 199, consumption: 1200, amount: 900 },
                { id: 200, consumption: 400, amount: 300, start: '2026-01-16', end: '2026-02-15' },
              ],
            },
            3: {
              consumption: 500,
              amount: 400,
              periods: [
                { id: 199, consumption: 400, amount: 320 },
                { id: 200, consumption: 100, amount: 80, start: '2026-02-16', end: '2026-03-15' },
              ],
            },
          },
        },
      ],
    })
    const scope = yearCycleSedes(response.results[0], [199, 200, 201], headquarters, today)

    // Los cargos van ciclo por ciclo, con sus fechas exactas
    expect(scope.sedes.map((s) => [s.id, s.cycles])).toEqual([
      [199, [{ start: '2026-01-01', end: '2026-01-31' }, { start: '2026-02-01', end: '2026-02-28' }, { start: '2026-03-01', end: '2026-03-31' }]],
      [200, [{ start: '2025-12-16', end: '2026-01-15' }, { start: '2026-01-16', end: '2026-02-15' }, { start: '2026-02-16', end: '2026-03-15' }]],
    ])
    // El consumo en un solo tramo por sede, hasta hoy
    expect(scope.sedes.map((s) => s.ranges)).toEqual([
      [{ dateAfter: '2026-01-01', dateBefore: '2026-03-10' }],
      [{ dateAfter: '2025-12-16', dateBefore: '2026-03-10' }],
    ])
    expect(scope.sedes[0].cycleLabel).toBe('1 ene – 10 mar (hasta hoy)')
    // Una sede sin tableros se nombra una sola vez
    expect(scope.withoutPanels).toEqual(['Sede Cusco'])
  })

  it('un mes sin ciclo en medio parte el consumo en dos tramos', () => {
    const response = buildResponse({
      headquarterIds: [200],
      years: [{ year: 2026, months: { 1: { consumption: 400, amount: 200 }, 3: { consumption: 90, amount: 54 } } }],
    })
    const scope = yearCycleSedes(response.results[0], [200], headquarters, today)

    expect(scope.sedes[0].ranges).toEqual([
      { dateAfter: '2026-01-01', dateBefore: '2026-01-31' },
      { dateAfter: '2026-03-01', dateBefore: '2026-03-10' },
    ])
  })

  it('sin ciclos en el año no hay nada que dibujar', () => {
    const response = buildResponse({ headquarterIds: [200], years: [{ year: 2026, months: {} }] })
    expect(yearCycleSedes(response.results[0], [200], headquarters, today)).toEqual({ sedes: [], withoutPanels: [] })
    expect(yearCycleSedes(undefined, [200], headquarters, today)).toEqual({ sedes: [], withoutPanels: [] })
  })
})

function result(id: number | null, name: string, kwh: number, mainKwh: number, isMain = false): ConsumptionResult {
  return {
    measurement_point_id: id,
    measurement_point_name: name,
    device_name: null,
    is_main: isMain,
    is_active: true,
    is_other_loads: id == null,
    consumption_kwh: kwh,
    consumption_percentage: mainKwh > 0 ? (kwh / mainKwh) * 100 : 0,
    channel: null,
    type: 'energy',
    capacity: null,
    hardware: null,
    first_reading_value: null,
    last_reading_value: null,
    first_reading_time: null,
    last_reading_time: null,
  }
}

function distribution(panelId: number, mainKwh: number, points: Array<[number | null, string, number]>): ConsumptionDistributionResponse {
  return {
    headquarter_id: 0,
    electrical_panel_id: panelId,
    electrical_panel_name: `Tablero ${panelId}`,
    main_consumption_kwh: mainKwh,
    total_measurement_points: points.length + 1,
    date_range: { type: 'custom', start_date: '2026-02-01', end_date: '2026-02-28' },
    results: [
      result(panelId * 10, 'Medidor general', mainKwh, mainKwh, true),
      ...points.map(([id, name, kwh]) => result(id, name, kwh, mainKwh)),
    ],
  }
}

const central: CompanySedeInput = {
  id: 199,
  name: 'Sede Central',
  panels: [
    { panel: panel(12, 'TD-Cocina'), data: distribution(12, 400, [[121, 'Hornos', 300], [null, 'Otras cargas', 100]]), isError: false },
    {
      panel: panel(11, 'TG-Central'),
      data: distribution(11, 800, [[null, 'Otras cargas', 100], [112, 'Iluminación', 200], [111, 'Clima', 500]]),
      isError: false,
    },
  ],
}
const arequipa: CompanySedeInput = {
  id: 200,
  name: 'Sede Arequipa',
  panels: [{ panel: panel(21, 'TG-Arequipa'), data: distribution(21, 400, [[211, 'Bombas', 250], [null, 'Otras cargas', 150]]), isError: false }],
}

const NO_COST: CompanyCostState = { bySede: new Map(), failed: new Set(), isLoading: false }
// Central paga S/0.50 por kWh de energía y Arequipa S/0.60.
const COST: CompanyCostState = {
  bySede: new Map([
    [199, [{ currency: 'PEN', amount: 600, pricePerKwh: 0.5 }]],
    [200, [{ currency: 'PEN', amount: 240, pricePerKwh: 0.6 }]],
  ]),
  failed: new Set(),
  isLoading: false,
}

describe('buildMonthNetworkView', () => {
  it('con una sede dibuja sus tableros y sus puntos, con la capa del selector', () => {
    const network = buildMonthNetworkView('consumo', buildCompanyNetwork([central]), NO_COST)

    expect(network).toMatchObject({ kind: 'sede', sedeId: 199, sedeName: 'Sede Central', failed: false })
    expect(network.view.sede.value).toBe('1,200')
    expect(network.view.panels.get(11)).toMatchObject({ value: '800', secondary: '66.7%', badge: 'Mayor consumo' })
    expect(network.view.panels.get(12)).toMatchObject({ value: '400', badge: null })
    // Los puntos del tablero: los medidos de mayor a menor y las otras cargas al final
    expect(network.model.panels.find((p) => p.id === 11)?.points.map((p) => p.name)).toEqual(['Clima', 'Iluminación', 'Otras cargas'])
  })

  it('con varias sedes y en soles: cada sede con sus cargos y cada tablero con el precio de su sede', () => {
    const network = buildMonthNetworkView('costo', buildCompanyNetwork([arequipa, central]), COST)

    expect(network.kind).toBe('company')
    expect(network.view.sede.value).toBe('S/840')
    expect(network.view.panels.get(199)).toMatchObject({ value: 'S/600', secondary: '71.4%', badge: 'Mayor costo' })
    expect(network.view.panels.get(200)).toMatchObject({ value: 'S/240', secondary: '28.6%', badge: null })
    // TG-Central: 800 kWh × S/0.50
    expect(network.view.points.get(pointKey(199, 11))?.value).toBe('S/400')
  })

  it('espera los cargos de todas las sedes antes de mostrar el costo', () => {
    const partial: CompanyCostState = { ...COST, bySede: new Map([...COST.bySede].slice(0, 1)), isLoading: true }
    expect(buildMonthNetworkView('costo', buildCompanyNetwork([arequipa, central]), partial).view.isLoading).toBe(true)
  })

  it('avisa si ningún tablero respondió', () => {
    const failed: CompanySedeInput = { ...arequipa, panels: [{ panel: panel(21, 'TG-Arequipa'), data: undefined, isError: true }] }
    expect(buildMonthNetworkView('consumo', buildCompanyNetwork([failed]), NO_COST).failed).toBe(true)
  })
})
