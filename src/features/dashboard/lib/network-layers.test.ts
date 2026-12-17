import { describe, expect, it } from 'vitest'
import type { ConsumptionResult, ElectricalPanel } from '../types'
import { buildLayerView, isNetworkLayer, type LayerInputs } from './network-layers'
import { buildNetworkMap, panelCoverage, pointRankInPanel, sedeCoverage } from './network-map'

function row(id: number | null, name: string, kwh: number, extra: Partial<ConsumptionResult> = {}): ConsumptionResult {
  return {
    measurement_point_id: id,
    measurement_point_name: name,
    device_name: null,
    is_main: false,
    is_active: true,
    consumption_kwh: kwh,
    consumption_percentage: 0,
    channel: null,
    type: null,
    capacity: null,
    hardware: null,
    first_reading_value: null,
    last_reading_value: null,
    first_reading_time: null,
    last_reading_time: null,
    ...extra,
  }
}

function panel(id: number, name: string): ElectricalPanel {
  return { id, name, is_active: true, type: 'trifasico', threads: 4 } as ElectricalPanel
}

/** Sede con dos tableros: A (800 kWh, 600 medidos + 200 sin medición) y B (200 kWh). */
function sampleModel() {
  return buildNetworkMap([
    {
      panel: panel(1, 'TG-A'),
      isError: false,
      data: {
        headquarter_id: 67,
        electrical_panel_id: 1,
        electrical_panel_name: 'TG-A',
        main_consumption_kwh: 800,
        total_measurement_points: 3,
        date_range: { type: 'custom', start_date: '2026-11-01', end_date: '2026-11-29' },
        results: [
          row(10, 'General A', 800, { is_main: true }),
          row(11, 'Chiller', 500, { consumption_percentage: 62.5 }),
          row(12, 'Bombas', 100, { consumption_percentage: 12.5 }),
          row(null, 'Otras cargas', 200, { is_other_loads: true, consumption_percentage: 25 }),
        ],
      },
    },
    {
      panel: panel(2, 'TG-B'),
      isError: false,
      data: {
        headquarter_id: 67,
        electrical_panel_id: 2,
        electrical_panel_name: 'TG-B',
        main_consumption_kwh: 200,
        total_measurement_points: 1,
        date_range: { type: 'custom', start_date: '2026-11-01', end_date: '2026-11-29' },
        results: [row(20, 'General B', 200, { is_main: true }), row(21, 'Luces', 200, { consumption_percentage: 100 })],
      },
    },
  ])
}

const baseInputs: LayerInputs = {
  power: { analysis: null, isLoading: false, isError: false },
  unbalance: { ranks: [], isLoading: false, isError: false },
  cost: { sede: [{ currency: 'USD', amount: 100, pricePerKwh: 0.1 }], isLoading: false, isError: false },
  devicesById: new Map(),
  singleDay: false,
}

describe('cobertura de la medición', () => {
  it('cuánto del tablero pasa por puntos medidos', () => {
    const model = sampleModel()
    const coverage = panelCoverage(model.panels.find((p) => p.id === 1)!)
    expect(coverage).toMatchObject({ measuredKwh: 600, unmeasuredKwh: 200, measuredPct: 75, measuredCount: 2, overMeasured: false })
  })

  it('lo mismo para toda la sede', () => {
    expect(sedeCoverage(sampleModel())).toMatchObject({ measuredKwh: 800, unmeasuredKwh: 200, measuredPct: 80, measuredCount: 3 })
  })

  it('avisa si los puntos suman más que el medidor general', () => {
    const model = sampleModel()
    const b = model.panels.find((p) => p.id === 2)!
    b.points[0].kwh = 260
    expect(panelCoverage(b).overMeasured).toBe(true)
  })

  it('puesto del punto en su tablero', () => {
    const model = sampleModel()
    const a = model.panels.find((p) => p.id === 1)!
    expect(pointRankInPanel(a, a.points.find((p) => p.name === 'Bombas')!)).toEqual({ rank: 2, of: 2 })
    expect(pointRankInPanel(a, a.points.find((p) => p.isOtherLoads)!)).toBeNull()
  })
})

describe('capa Costo', () => {
  it('existe en la URL', () => {
    expect(isNetworkLayer('costo')).toBe(true)
  })

  it('por ahora el mapa solo ofrece consumo y costo', () => {
    expect(isNetworkLayer('consumo')).toBe(true)
    expect(isNetworkLayer('potencia')).toBe(false)
    expect(isNetworkLayer('desbalance')).toBe(false)
  })

  it('cada elemento cuesta sus kWh por el precio medio', () => {
    const model = sampleModel()
    const view = buildLayerView('costo', model, baseInputs)

    expect(view.sede.value).toBe('$100')
    expect(view.sede.caption).toBe('≈ $0.100 por kWh')
    expect(view.panels.get(1)).toMatchObject({ value: '$80.00', secondary: '80.0%', tone: 'peak', badge: 'Mayor costo' })
    const chiller = model.panels[0].points.find((p) => p.name === 'Chiller')!
    expect(view.points.get(chiller.key)?.value).toBe('$50.00')
  })

  it('sin tarifa lo dice en vez de inventar un monto', () => {
    const view = buildLayerView('costo', sampleModel(), { ...baseInputs, cost: { sede: [], isLoading: false, isError: false } })
    expect(view.sede.value).toBeNull()
    expect(view.sede.caption).toBe('Sin tarifa configurada')
    expect(view.panels.get(1)?.secondary).toBe('Sin tarifa configurada')
  })

  it('con varias monedas muestra la principal y las otras al lado, sin sumarlas', () => {
    const view = buildLayerView('costo', sampleModel(), {
      ...baseInputs,
      cost: {
        sede: [
          { currency: 'USD', amount: 100, pricePerKwh: 0.1 },
          { currency: 'PEN', amount: 10, pricePerKwh: 0.01 },
        ],
        isLoading: false,
        isError: false,
      },
    })
    expect(view.panels.get(2)).toMatchObject({ value: '$20.00', secondary: '+ S/2.00' })
  })
})
