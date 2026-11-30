import { describe, expect, it } from 'vitest'
import type { BillingCalculateResponse } from '../types'
import {
  allocateEnergyCost,
  extractEnergyCharges,
  formatCostLine,
  formatMoneyCompact,
  formatPricePerKwh,
  mergeEnergyCharges,
  summarizeEnergyCost,
} from './network-cost'

/** Misma forma que `billing-calculate` de una sede con tarifa libre (energía en USD/MWh). */
const billing: BillingCalculateResponse = {
  headquarter_id: 67,
  start_date: '2026-11-01',
  end_date: '2026-11-29',
  results: [
    {
      code: 'energia_activa_horas_fuera_punta',
      name: 'Energía activa HFP',
      value: 800,
      currency: 'USD',
      details: { consumption: 10, unit: 'MWh', rate: 80, rate_unit: 'USD/MWh' },
    },
    {
      code: 'energia_activa_horas_punta',
      name: 'Energía activa HP',
      value: 200,
      currency: 'USD',
      details: { consumption: 2, unit: 'MWh', rate: 100, rate_unit: 'USD/MWh' },
    },
    {
      code: 'energia_reactiva_inductiva',
      name: 'Energía reactiva',
      value: 50,
      currency: 'PEN',
      details: {
        consumption: 4000,
        active_energy_consumption: 12000,
        threshold_percent: 30,
        excess_consumption: 400,
        unit: 'kVArh',
        rate: 0.05,
        rate_unit: 'PEN/kVArh',
      },
    },
    {
      code: 'potencia_activa_generacion_punta',
      name: 'Potencia HP',
      value: 3000,
      currency: 'USD',
      details: { max_power: 500, max_power_datetime: '2026-11-25T19:00:00', rate: 6, rate_unit: 'USD/kW' },
    },
  ],
  total_amount: null,
  currency: null,
  totals_by_currency: { USD: 4000, PEN: 50 },
}

describe('extractEnergyCharges', () => {
  it('toma solo la energía activa y pasa los MWh a kWh', () => {
    expect(extractEnergyCharges(billing).charges).toEqual([
      { code: 'energia_activa_horas_fuera_punta', name: 'Energía activa HFP', currency: 'USD', value: 800, consumptionKwh: 10_000 },
      { code: 'energia_activa_horas_punta', name: 'Energía activa HP', currency: 'USD', value: 200, consumptionKwh: 2_000 },
    ])
  })

  it('ignora cargos sin importe (sin consumo registrado)', () => {
    const withoutValue = { ...billing, results: billing.results.map((r) => ({ ...r, value: null })) }
    expect(extractEnergyCharges(withoutValue).charges).toEqual([])
  })
})

describe('summarizeEnergyCost', () => {
  it('suma por moneda y calcula el precio medio del kWh', () => {
    expect(summarizeEnergyCost(extractEnergyCharges(billing))).toEqual([{ currency: 'USD', amount: 1000, pricePerKwh: 1000 / 12_000 }])
  })

  it('sin tarifa no hay costo', () => {
    expect(summarizeEnergyCost(undefined)).toEqual([])
  })
})

describe('mergeEnergyCharges', () => {
  it('suma importe y energía de dos períodos seguidos', () => {
    const a = extractEnergyCharges(billing)
    const merged = summarizeEnergyCost(mergeEnergyCharges(a, a))
    expect(merged[0].amount).toBe(2000)
    expect(merged[0].pricePerKwh).toBeCloseTo(1000 / 12_000)
  })
})

describe('allocateEnergyCost', () => {
  it('kWh del punto por el precio medio del kWh', () => {
    const sede = summarizeEnergyCost(extractEnergyCharges(billing))
    const [point] = allocateEnergyCost(1_200, 12_000, sede)
    expect(point.amount).toBeCloseTo(100)
  })

  it('sin la energía facturada, reparte por participación', () => {
    const [point] = allocateEnergyCost(250, 1_000, [{ currency: 'PEN', amount: 400, pricePerKwh: null }])
    expect(point.amount).toBe(100)
  })
})

describe('formato', () => {
  it('sin decimales desde 100 y con el símbolo de cada moneda', () => {
    expect(formatMoneyCompact(1234.56, 'USD')).toBe('$1,235')
    expect(formatMoneyCompact(48.2, 'PEN')).toBe('S/48.20')
    expect(formatCostLine([
      { currency: 'USD', amount: 1234.56, pricePerKwh: null },
      { currency: 'PEN', amount: 48.2, pricePerKwh: null },
    ])).toBe('$1,235 + S/48.20')
  })

  it('precio del kWh con 3 decimales', () => {
    expect(formatPricePerKwh({ currency: 'USD', amount: 1000, pricePerKwh: 0.0833 })).toBe('$0.083 por kWh')
    expect(formatPricePerKwh({ currency: 'USD', amount: 1000, pricePerKwh: null })).toBeNull()
  })
})
