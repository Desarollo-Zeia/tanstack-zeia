import { describe, it, expect } from 'vitest'
import { allocateEnergyCost } from '@/features/dashboard/lib/network-cost'
import type { WaterBillingCalculateResponse, WaterDistributionResponse } from '@/features/water/types'
import { extractWaterCharges, summarizeWaterCost, waterDistributionAsNetwork, waterNetworkHeadquarters } from './water-network'

describe('waterNetworkHeadquarters', () => {
  it('pone las tuberías de cada sede en el lugar de los tableros', () => {
    const [sede] = waterNetworkHeadquarters([
      {
        id: 199,
        name: 'Sede Central',
        is_active: true,
        department: null,
        water_pipes: [
          { id: 31, name: 'Ingreso', is_active: true, is_main: true },
          { id: 32, name: 'Riego', is_active: false, is_main: false },
        ],
      },
    ])

    expect(sede).toMatchObject({ id: 199, name: 'Sede Central' })
    expect(sede.electrical_panels).toEqual([
      { id: 31, name: 'Ingreso', is_active: true, type: 'Tubería principal', threads: 0 },
      { id: 32, name: 'Riego', is_active: false, type: 'Tubería', threads: 0 },
    ])
  })
})

describe('waterDistributionAsNetwork', () => {
  it('pasa los litros a m³ y deja los puntos con la forma de los de un tablero', () => {
    const data: WaterDistributionResponse = {
      water_pipe_id: 31,
      water_pipe_name: 'Ingreso',
      main_consumption_litros: 12500,
      total_measurement_points: 2,
      date_range: { type: 'custom', start_date: '2026-02-01', end_date: '2026-02-28' },
      results: [
        { measurement_point_water_id: 310, measurement_point_water_name: 'Medidor principal', dev_eui: null, is_main: true, is_active: true, consumption_litros: 12500, consumption_percentage: 100, first_reading_value: null, last_reading_value: null, first_reading_time: null, last_reading_time: null, is_highest: false },
        { measurement_point_water_id: 311, measurement_point_water_name: 'Cocina', dev_eui: null, is_main: false, is_active: true, consumption_litros: 10000, consumption_percentage: 80, first_reading_value: null, last_reading_value: null, first_reading_time: null, last_reading_time: null, is_highest: true },
        { measurement_point_water_id: null, measurement_point_water_name: 'Otros consumos', dev_eui: null, is_main: false, is_active: true, consumption_litros: 2500, consumption_percentage: 20, first_reading_value: null, last_reading_value: null, first_reading_time: null, last_reading_time: null, is_highest: false },
      ],
    }

    const network = waterDistributionAsNetwork(199, data)

    expect(network).toMatchObject({ headquarter_id: 199, electrical_panel_id: 31, main_consumption_kwh: 12.5 })
    expect(network.results.map((r) => [r.measurement_point_id, r.is_main, r.consumption_kwh, r.is_other_loads])).toEqual([
      [310, true, 12.5, false],
      [311, false, 10, false],
      [null, false, 2.5, true],
    ])
  })
})

describe('cargos de agua', () => {
  const response: WaterBillingCalculateResponse = {
    headquarter_id: 199,
    start_date: '2026-02-01',
    end_date: '2026-02-28',
    results: [
      { code: 'agua_potable', name: 'Agua potable', value: 50, currency: 'PEN', details: { consumption: 20, unit: 'm³', rate: 2.5, rate_unit: 'PEN/m³' } },
      { code: 'alcantarillado', name: 'Alcantarillado', value: 30, currency: 'PEN', details: { consumption: 20, unit: 'm³', rate: 1.875, rate_unit: 'PEN/m³', factor: 0.8, billed_volume: 16 } },
      // Sin tarifa configurada: no entra
      { code: 'cargo_fijo', name: 'Cargo fijo', value: 0, currency: 'PEN', details: null },
      // Sin consumo registrado: no entra
      { code: 'agua_potable_2', name: 'Agua potable (2)', value: null, currency: 'PEN', details: { consumption: null, unit: 'm³', rate: 2.5, rate_unit: 'PEN/m³' } },
    ],
    total_amount: 80,
    currency: 'PEN',
    totals_by_currency: { PEN: 80 },
  }

  it('cuenta solo los cargos que dependen del volumen', () => {
    expect(extractWaterCharges(response).charges.map((c) => [c.code, c.value])).toEqual([
      ['agua_potable', 50],
      ['alcantarillado', 30],
    ])
  })

  it('cada tubería se lleva la parte del gasto que le toca por sus m³', () => {
    // Los dos cargos cobran sobre los mismos 20 m³: no hay un precio que sumar cargo por cargo
    const cost = summarizeWaterCost(extractWaterCharges(response))
    expect(cost).toEqual([{ currency: 'PEN', amount: 80, pricePerKwh: null }])
    // 5 de los 20 m³ medidos en la sede → la cuarta parte del gasto
    expect(allocateEnergyCost(5, 20, cost)[0].amount).toBe(20)
  })
})
