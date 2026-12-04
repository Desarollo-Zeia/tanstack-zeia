import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryStore, setPersistentStore } from '@/lib/persistent-cache'
import type { BillingCalculateResponse, ConsumptionDistributionResponse, ConsumptionResult, PowerGraphResponse } from '../types'
import {
  OLD_TTL_MS,
  RECENT_TTL_MS,
  dayTtl,
  loadCycleEnergyCharges,
  loadPanelConsumption,
  loadPointDay,
  mergeConsumption,
  mergePowerGraph,
  splitRange,
} from './network-data'

vi.mock('../api/consumption', () => ({ fetchConsumptionDistribution: vi.fn() }))
vi.mock('../api/readings-graph-especific', () => ({ fetchReadingsGraphEspecific: vi.fn() }))
vi.mock('../api/billing-calculate', () => ({ fetchBillingCalculate: vi.fn() }))

const { fetchConsumptionDistribution } = await import('../api/consumption')
const { fetchReadingsGraphEspecific } = await import('../api/readings-graph-especific')
const { fetchBillingCalculate } = await import('../api/billing-calculate')

const TODAY = '2026-11-29'

function row(overrides: Partial<ConsumptionResult>): ConsumptionResult {
  return {
    measurement_point_id: 80,
    measurement_point_name: 'Chiller 1',
    device_name: 'Medidor A',
    is_main: false,
    is_active: true,
    consumption_kwh: 0,
    consumption_percentage: 0,
    channel: '1',
    type: 'trifasico',
    capacity: '400A',
    hardware: 'HW-1',
    first_reading_value: null,
    last_reading_value: null,
    first_reading_time: null,
    last_reading_time: null,
    ...overrides,
  }
}

function distribution(start: string, end: string, main: number, chiller: number): ConsumptionDistributionResponse {
  return {
    headquarter_id: 67,
    electrical_panel_id: 39,
    electrical_panel_name: 'TG-TR1',
    main_consumption_kwh: main,
    total_measurement_points: 2,
    date_range: { type: 'custom', start_date: start, end_date: end },
    results: [
      row({ measurement_point_id: 76, measurement_point_name: 'General', is_main: true, consumption_kwh: main }),
      row({ consumption_kwh: chiller, first_reading_value: 100, last_reading_value: 100 + chiller }),
    ],
  }
}

describe('splitRange', () => {
  it('«Este mes»: días anteriores, recientes y hoy', () => {
    expect(splitRange('2026-11-01', TODAY, TODAY)).toEqual([
      { kind: 'old', start: '2026-11-01', end: '2026-11-26' },
      { kind: 'recent', start: '2026-11-27', end: '2026-11-28' },
      { kind: 'today', start: TODAY, end: TODAY },
    ])
  })

  it('«Hoy» es una sola parte', () => {
    expect(splitRange(TODAY, TODAY, TODAY)).toEqual([{ kind: 'today', start: TODAY, end: TODAY }])
  })

  it('un período que ya terminó no tiene «hoy»', () => {
    expect(splitRange('2026-10-01', '2026-10-31', TODAY)).toEqual([{ kind: 'old', start: '2026-10-01', end: '2026-10-31' }])
    expect(splitRange('2026-11-25', '2026-11-28', TODAY)).toEqual([
      { kind: 'old', start: '2026-11-25', end: '2026-11-26' },
      { kind: 'recent', start: '2026-11-27', end: '2026-11-28' },
    ])
  })
})

describe('dayTtl', () => {
  it('hoy no se guarda; ayer y anteayer poco tiempo; lo anterior, una semana', () => {
    expect(dayTtl(TODAY, TODAY)).toBeNull()
    expect(dayTtl('2026-11-28', TODAY)).toBe(RECENT_TTL_MS)
    expect(dayTtl('2026-11-27', TODAY)).toBe(RECENT_TTL_MS)
    expect(dayTtl('2026-11-26', TODAY)).toBe(OLD_TTL_MS)
  })
})

describe('mergeConsumption', () => {
  it('suma los kWh, recalcula el % sobre el medidor general y une las lecturas', () => {
    const merged = mergeConsumption(distribution('2026-11-01', '2026-11-26', 900, 300), distribution(TODAY, TODAY, 100, 100))

    expect(merged.main_consumption_kwh).toBe(1000)
    expect(merged.date_range).toEqual({ type: 'custom', start_date: '2026-11-01', end_date: TODAY })
    const chiller = merged.results.find((r) => r.measurement_point_id === 80)!
    expect(chiller.consumption_kwh).toBe(400)
    expect(chiller.consumption_percentage).toBeCloseTo(40)
    expect(chiller.first_reading_value).toBe(100)
    expect(chiller.last_reading_value).toBe(200)
  })

  it('conserva los puntos que solo aparecen en una de las partes', () => {
    const later = distribution(TODAY, TODAY, 10, 5)
    later.results.push(row({ measurement_point_id: 81, measurement_point_name: 'Bombas', consumption_kwh: 5 }))

    const merged = mergeConsumption(distribution('2026-11-01', '2026-11-26', 90, 45), later)
    expect(merged.results.map((r) => r.measurement_point_id).sort()).toEqual([76, 80, 81])
  })
})

describe('mergePowerGraph', () => {
  it('pone las horas de la segunda parte después de la primera', () => {
    const a: PowerGraphResponse = {
      power_thresholds: { power_max: null, power_contracted: 686, power_installed: null },
      results: [{ created_at: '2026-11-28T23:00:00', device: null, values_per_channel: [], unit: 'kW' }],
    }
    const b: PowerGraphResponse = {
      power_thresholds: { power_max: null, power_contracted: 686, power_installed: null },
      results: [{ created_at: '2026-11-29T00:00:00', device: null, values_per_channel: [], unit: 'kW' }],
    }
    expect(mergePowerGraph(a, b).results.map((r) => r.created_at)).toEqual(['2026-11-28T23:00:00', '2026-11-29T00:00:00'])
  })
})

describe('loadPanelConsumption', () => {
  beforeEach(() => {
    setPersistentStore(createMemoryStore())
    vi.mocked(fetchConsumptionDistribution).mockReset()
    vi.mocked(fetchConsumptionDistribution).mockImplementation(async (_sede, _panel, start, end) =>
      distribution(start, end, start === end ? 10 : 100, start === end ? 4 : 40)
    )
  })

  afterEach(() => setPersistentStore(null))

  it('la primera vez pide las 3 partes; al volver solo pide hoy', async () => {
    const ctx = { todayKey: TODAY, priority: 'high' as const }

    const first = await loadPanelConsumption(67, 39, '2026-11-01', TODAY, ctx)
    const requested = () => vi.mocked(fetchConsumptionDistribution).mock.calls.map((c) => `${c[2]}..${c[3]}`).sort()
    expect(requested()).toEqual(['2026-11-01..2026-11-26', '2026-11-27..2026-11-28', `${TODAY}..${TODAY}`])
    // 100 (anteriores) + 100 (recientes: 2 días) + 10 (hoy)
    expect(first.main_consumption_kwh).toBe(210)

    vi.mocked(fetchConsumptionDistribution).mockClear()
    const again = await loadPanelConsumption(67, 39, '2026-11-01', TODAY, ctx)
    expect(requested()).toEqual([`${TODAY}..${TODAY}`])
    expect(again.main_consumption_kwh).toBe(210)
  })
})

describe('loadPointDay', () => {
  beforeEach(() => {
    setPersistentStore(createMemoryStore())
    vi.mocked(fetchReadingsGraphEspecific).mockReset()
    vi.mocked(fetchReadingsGraphEspecific).mockResolvedValue([])
  })

  afterEach(() => setPersistentStore(null))

  it('pide un solo día y no lo vuelve a pedir si ya pasó', async () => {
    const ctx = { todayKey: TODAY, priority: 'normal' as const }

    await loadPointDay(67, 39, 80, '2026-11-22', ctx)
    await loadPointDay(67, 39, 80, '2026-11-22', ctx)

    expect(fetchReadingsGraphEspecific).toHaveBeenCalledTimes(1)
    expect(fetchReadingsGraphEspecific).toHaveBeenCalledWith(67, 39, 80, '2026-11-22', '2026-11-22')
  })

  it('hoy se pide cada vez', async () => {
    const ctx = { todayKey: TODAY, priority: 'normal' as const }

    await loadPointDay(67, 39, 80, TODAY, ctx)
    await loadPointDay(67, 39, 80, TODAY, ctx)

    expect(fetchReadingsGraphEspecific).toHaveBeenCalledTimes(2)
  })
})

describe('loadCycleEnergyCharges', () => {
  beforeEach(() => vi.mocked(fetchBillingCalculate).mockReset())

  it('pide el ciclo entero en un solo pedido, aunque siga en curso, y se queda con los cargos de energía', async () => {
    const response: BillingCalculateResponse = {
      headquarter_id: 67,
      start_date: '2026-11-29',
      end_date: '2026-12-28',
      results: [
        { code: 'energia_activa', name: 'Energía activa', value: 600, currency: 'PEN', details: { consumption: 1000, unit: 'kWh', rate: 0.6, rate_unit: 'PEN/kWh' } },
        { code: 'cargo_fijo_mensual', name: 'Cargo fijo mensual', value: 5, currency: 'PEN', details: null },
      ],
      total_amount: 605,
      currency: 'PEN',
      totals_by_currency: { PEN: 605 },
    }
    vi.mocked(fetchBillingCalculate).mockResolvedValue(response)

    // El ciclo va del 29 nov al 28 dic y hoy es 29 nov: igual se pide con sus fechas exactas
    const charges = await loadCycleEnergyCharges(67, '2026-11-29', '2026-12-28', { priority: 'high' })

    expect(fetchBillingCalculate).toHaveBeenCalledTimes(1)
    expect(fetchBillingCalculate).toHaveBeenCalledWith(67, '2026-11-29', '2026-12-28')
    expect(charges.charges).toEqual([
      { code: 'energia_activa', name: 'Energía activa', currency: 'PEN', value: 600, consumptionKwh: 1000 },
    ])
  })
})
