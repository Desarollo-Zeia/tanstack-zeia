import { describe, it, expect } from 'vitest'
import { buildResponse, buildYear } from '../fixtures'
import { buildSedeSeries } from './yearly-data'
import { cycleRows, describeSedeGap, monthsInOtherCurrency, otherCurrencyAmounts, rankSedes, topSedes } from './sede-breakdown'

describe('cycleRows', () => {
  it('compara enero con el último ciclo del año anterior y ordena del más reciente al más antiguo', () => {
    const prev = buildYear({ year: 2025, months: { 1: { consumption: 90, amount: 45 }, 12: { consumption: 100, amount: 50 } } })
    const year = buildYear({ year: 2026, months: { 1: { consumption: 120, amount: 60, rate: 0.5 }, 3: { consumption: 60, amount: 30 } } })
    const rows = cycleRows({ yearData: year, prevYearData: prev, metric: 'monto', currency: 'PEN', unit: 'kWh' })

    expect(rows.map((r) => r.month)).toEqual([3, 1])
    // Marzo contra enero (febrero no tiene ciclo)
    expect(rows[0].diffPrevious).toBe(-30)
    expect(rows[0].pctPrevious).toBe(-50)
    // Enero contra diciembre 2025, y contra enero 2025
    expect(rows[1].diffPrevious).toBe(10)
    expect(rows[1].pctYearAgo).toBeCloseTo(33.33, 1)
    expect(rows[1].rate).toEqual({ value: 0.5, currency: 'PEN', unit: 'kWh' })
  })
})

it('cycleRows respeta el orden del Año Toronto (nov–oct) y compara contra el año fiscal anterior', () => {
  const prev = buildYear({ year: 2026, months: { 10: { consumption: 100, amount: 50 }, 11: { consumption: 90, amount: 45 } } })
  const year = buildYear({ year: 2027, months: { 11: { consumption: 120, amount: 60 }, 12: { consumption: 130, amount: 70 } } })
  const rows = cycleRows({
    yearData: year,
    prevYearData: prev,
    metric: 'monto',
    currency: 'PEN',
    unit: 'kWh',
    monthsOrder: [11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  })

  expect(rows.map((r) => r.month)).toEqual([12, 11])
  // Noviembre 2026 (FY2027) vs noviembre 2025 (FY2026): 60 vs 45
  expect(rows[1].pctYearAgo).toBeCloseTo(33.33, 1)
  // Diciembre compara contra noviembre del mismo año fiscal
  expect(rows[0].diffPrevious).toBe(10)
})

describe('rankSedes', () => {
  const response = buildResponse({
    headquarterIds: [1, 2],
    years: [
      { year: 2025, months: { 1: { consumption: 0, periods: [{ id: 1, consumption: 50, amount: 100 }] } } },
      {
        year: 2026,
        months: {
          1: { consumption: 0, periods: [{ id: 1, consumption: 60, amount: 150 }, { id: 2, consumption: 10, amount: 50 }] },
          2: { consumption: 0, periods: [{ id: 1, consumption: 70, amount: 10, isCurrent: true }] },
        },
      },
    ],
  })
  const sources = [{ key: 'energy', label: 'Luz', color: '#000', series: buildSedeSeries(response) }]
  const names = new Map([
    [1, 'A'],
    [2, 'B'],
  ])

  it('suma el año, reparte el total y compara solo los meses cerrados con dato en los dos años', () => {
    const rows = rankSedes({ sources, sedeIds: [1, 2, 3], names, year: 2026, month: null, metric: 'monto', currency: 'PEN' })
    expect(rows.map((r) => [r.name, r.total])).toEqual([
      ['A', 160],
      ['B', 50],
    ])
    expect(rows[0].share).toBeCloseTo(160 / 210)
    // Enero 150 vs 100; febrero va en curso
    expect(rows[0].change).toBe(50)
    expect(rows[1].change).toBeNull()
    expect(describeSedeGap(rows, 'monto')).toBe('A es el 76% del total · gastó 3.2× lo de B')
  })

  it('con un mes, solo ese mes; las sedes sin ciclo en él no aparecen', () => {
    const rows = rankSedes({ sources, sedeIds: [1, 2], names, year: 2026, month: 2, metric: 'consumo', currency: null })
    expect(rows.map((r) => [r.name, r.total])).toEqual([['A', 70]])
    expect(describeSedeGap(rows, 'consumo')).toBeNull()
  })

  it('el TOP de inmuebles ordena por una cifra y trae las dos (consumo y monto)', () => {
    const rows = topSedes({ series: sources[0].series, sedeIds: [1, 2], names, year: 2026, month: null, metric: 'monto', currency: 'PEN' })
    expect(rows).toEqual([
      { id: 1, name: 'A', total: 160, consumption: 130, amount: 160, share: 160 / 210, change: 50 },
      { id: 2, name: 'B', total: 50, consumption: 10, amount: 50, share: 50 / 210, change: null },
    ])
    // Por consumo, con el mes elegido
    const february = topSedes({ series: sources[0].series, sedeIds: [1, 2], names, year: 2026, month: 2, metric: 'consumo', currency: 'PEN' })
    expect(february.map((r) => [r.name, r.total, r.amount])).toEqual([['A', 70, 10]])
  })
})

describe('monthsInOtherCurrency y otherCurrencyAmounts', () => {
  it('los meses con ciclo cuyo monto no está en la moneda principal', () => {
    const year = buildYear({
      year: 2026,
      months: {
        1: { consumption: 1, amount: 1, start: '2025-12-16', end: '2026-01-15' },
        5: { consumption: 1, amounts: { USD: 3 }, reasons: ['current_cycle'], start: '2026-04-16', end: '2026-05-15' },
      },
    })
    expect(monthsInOtherCurrency(year, 'PEN')).toEqual([5])
  })

  it('suma los montos de otra moneda con sus meses', () => {
    const year = buildYear({
      year: 2026,
      months: {
        3: { consumption: 1, amount: 180, currency: 'PEN' },
        4: { consumption: 1, amount: 210, currency: 'PEN' },
        11: { consumption: 1, amount: 26528, currency: 'USD' },
        12: { consumption: 1, amount: 12023, currency: 'USD', reasons: ['current_cycle'] },
      },
    })
    expect(otherCurrencyAmounts(year, 'USD')).toEqual([{ currency: 'PEN', amount: 390, months: [3, 4] }])
  })
})
