import { describe, it, expect } from 'vitest'
import { buildResponse } from '../fixtures'
import {
  amountIn,
  buildSedeSeries,
  closedMonths,
  compareSameMonths,
  emptyMonthRuns,
  findYear,
  isCurrentCycle,
  isUnsettled,
  lastMonthWithCycle,
  latestCalculatedAt,
  monthOf,
  monthlyAverage,
  monthsWithCycle,
  peakMonth,
  percentChange,
  pickMainCurrency,
  rankMonths,
  resolveYear,
  sedeYearValues,
  yearValues,
} from './yearly-data'

// Dos sedes (67 Lima, 68 Arequipa) con datos en 2025 y 2026, como el ejemplo 8.2 del documento.
const multiSede = buildResponse({
  headquarterIds: [67, 68],
  years: [
    {
      year: 2025,
      months: {
        8: {
          consumption: 1800,
          amount: 900,
          periods: [
            { id: 67, name: 'Sede Lima', consumption: 1000, amount: 500 },
            { id: 68, name: 'Sede Arequipa', consumption: 800, amount: 400 },
          ],
        },
        9: {
          consumption: 2000,
          amount: 1000,
          periods: [
            { id: 67, name: 'Sede Lima', consumption: 1200, amount: 600 },
            { id: 68, name: 'Sede Arequipa', consumption: 800, amount: 400 },
          ],
        },
        10: {
          consumption: 2100,
          amount: 1050,
          periods: [
            { id: 67, name: 'Sede Lima', consumption: 1300, amount: 650 },
            { id: 68, name: 'Sede Arequipa', consumption: 800, amount: 400 },
          ],
        },
      },
    },
    {
      year: 2026,
      months: {
        8: {
          consumption: 1500,
          amount: 750,
          reasons: ['grace_period'],
          periods: [
            { id: 67, name: 'Sede Lima', consumption: 900, amount: 450 },
            { id: 68, name: 'Sede Arequipa', consumption: 600, amount: 300 },
          ],
        },
        9: {
          consumption: 2600,
          amount: 1300,
          reasons: ['current_cycle'],
          periods: [
            { id: 67, name: 'Sede Lima', consumption: 1100, amount: 550, isCurrent: true },
            { id: 68, name: 'Sede Arequipa', consumption: 1500, amount: 750, isCurrent: true },
          ],
        },
      },
      reasons: ['current_cycle', 'missing_months', 'year_in_progress'],
    },
  ],
})

describe('montos y moneda', () => {
  it('usa totals_by_currency y, si viene vacío, total_amount + currency', () => {
    expect(amountIn({ totals_by_currency: { PEN: 10, USD: 2 } }, 'USD')).toBe(2)
    expect(amountIn({ totals_by_currency: {}, total_amount: 7, currency: 'PEN' }, 'PEN')).toBe(7)
    expect(amountIn({ totals_by_currency: {} }, 'PEN')).toBeNull()
    expect(amountIn({ totals_by_currency: { PEN: 10 } }, null)).toBeNull()
  })

  it('elige como principal la moneda con más monto, sin convertir', () => {
    const mixed = buildResponse({
      headquarterIds: [67, 68],
      years: [{ year: 2026, months: { 9: { consumption: 2100.5, amounts: { PEN: 800, USD: 120 } } } }],
    })
    expect(pickMainCurrency([mixed])).toBe('PEN')
    expect(pickMainCurrency([null, undefined])).toBeNull()
  })
})

describe('años y meses', () => {
  const year2026 = findYear(multiSede, 2026)

  it('respeta el año pedido si existe; si no, usa el último hasta el año en curso', () => {
    expect(resolveYear([2025, 2026], 2025, 2026)).toBe(2025)
    expect(resolveYear([2025, 2026], 2019, 2026)).toBe(2026)
    expect(resolveYear([2025, 2026], null, 2026)).toBe(2026)
    // Un 2027 con ciclos en curso no sale primero en diciembre de 2026
    expect(resolveYear([2025, 2026, 2027], null, 2026)).toBe(2026)
    // Si se pidió 2027 a propósito, se respeta
    expect(resolveYear([2025, 2026, 2027], 2027, 2026)).toBe(2027)
    // Si solo hay años futuros, muestra el menor
    expect(resolveYear([2027, 2028], null, 2026)).toBe(2027)
    expect(resolveYear([], 2026, 2026)).toBeNull()
  })

  it('devuelve los 12 meses con null donde no hay ciclo (nunca 0)', () => {
    const values = yearValues(year2026, 'consumo', 'PEN')
    expect(values).toHaveLength(12)
    expect(values[7]).toBe(1500)
    expect(values[8]).toBe(2600)
    expect(values[9]).toBeNull()
    expect(values[0]).toBeNull()
    expect(yearValues(year2026, 'monto', 'PEN')[8]).toBe(1300)
  })

  it('dice qué meses tienen ciclo', () => {
    expect(monthsWithCycle(year2026)).toEqual([8, 9])
    // El detalle abre en el último mes con ciclo
    expect(lastMonthWithCycle(year2026)).toBe(9)
    expect(lastMonthWithCycle(null)).toBeNull()
  })

  it('promedia solo los meses con dato', () => {
    expect(monthlyAverage([null, 10, 20, ...Array(9).fill(null)])).toBe(15)
    expect(monthlyAverage(Array(12).fill(null))).toBeNull()
  })

  it('deja fuera el ciclo vigente para comparar (va a medias)', () => {
    // Septiembre 2026 es el ciclo en curso; agosto está en ventana de gracia pero ya cerró
    expect(isCurrentCycle(monthOf(year2026, 9))).toBe(true)
    expect(isCurrentCycle(monthOf(year2026, 8))).toBe(false)
    const closed = closedMonths(year2026, yearValues(year2026, 'consumo', 'PEN'))
    expect(closed[7]).toBe(1500)
    expect(closed[8]).toBeNull()
    // Comparado con 2025, solo cuenta agosto: 1500 vs 1800
    const comparison = compareSameMonths(closed, yearValues(findYear(multiSede, 2025), 'consumo', 'PEN'))
    expect(comparison.months).toEqual([8])
    expect(comparison.pct).toBeCloseTo(-16.67, 2)
  })

  it('encuentra los tramos de 3 o más meses seguidos sin dato', () => {
    const empty = (months: number[]) => Array.from({ length: 12 }, (_, i) => months.includes(i + 1))
    expect(emptyMonthRuns(empty([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]))).toEqual([{ start: 1, end: 10 }])
    expect(emptyMonthRuns(empty([1, 2, 5, 10, 11, 12]))).toEqual([{ start: 10, end: 12 }])
    expect(emptyMonthRuns(empty([]))).toEqual([])
  })

  it('compara solo los meses que tienen dato en los dos años', () => {
    const comparison = compareSameMonths(
      yearValues(year2026, 'consumo', 'PEN'),
      yearValues(findYear(multiSede, 2025), 'consumo', 'PEN')
    )
    // ago + sep: 2026 = 4100, 2025 = 3800 (octubre 2025 no cuenta: 2026 no tiene octubre)
    expect(comparison.months).toEqual([8, 9])
    expect(comparison.current).toBe(4100)
    expect(comparison.previous).toBe(3800)
    expect(comparison.diff).toBe(300)
    expect(comparison.pct).toBeCloseTo(7.89, 2)
  })

  it('sin meses comparables no inventa una variación', () => {
    expect(compareSameMonths(Array(12).fill(null), Array(12).fill(5))).toEqual({
      months: [],
      current: null,
      previous: null,
      diff: null,
      pct: null,
    })
    expect(percentChange(10, null)).toBeNull()
    expect(percentChange(10, 0)).toBeNull()
    expect(percentChange(12, 10)).toBeCloseTo(20, 5)
  })

  it('marca el mes más alto solo con al menos 3 meses de datos', () => {
    expect(peakMonth([null, 5, 9, 7, ...Array(8).fill(null)])).toBe(3)
    expect(peakMonth([5, 9, ...Array(10).fill(null)])).toBeNull()
    expect(peakMonth([0, 0, 0, ...Array(9).fill(null)])).toBeNull()
  })

  it('marca los meses que todavía pueden cambiar', () => {
    expect(isUnsettled(monthOf(year2026, 9))).toBe(true) // ciclo en curso
    expect(isUnsettled(monthOf(year2026, 8))).toBe(true) // ventana de gracia
    expect(isUnsettled(monthOf(findYear(multiSede, 2025), 9))).toBe(false)
    expect(isUnsettled(monthOf(year2026, 1))).toBe(false) // sin ciclo
  })

  it('dice cuándo se calcularon los totales por última vez', () => {
    expect(latestCalculatedAt(year2026)).toBe('2026-09-30T05:30:00-05:00')
  })

})

describe('por sede', () => {
  const series = buildSedeSeries(multiSede)

  it('sale de `periods` cuando hay varias sedes', () => {
    expect([...series.keys()].sort()).toEqual([67, 68])
    expect(series.get(68)?.get(2026)?.[8]).toMatchObject({ consumption: 1500, amounts: { PEN: 750 }, isCurrent: true })
  })

  it('con una sola sede usa el mes completo (el backend no manda periods)', () => {
    const single = buildResponse({
      headquarterIds: [67],
      years: [{ year: 2026, months: { 9: { consumption: 1234.5, amount: 456.78, reasons: ['current_cycle'] } } }],
    })
    expect(buildSedeSeries(single).get(67)?.get(2026)?.[8]).toEqual({
      consumption: 1234.5,
      amounts: { PEN: 456.78 },
      isCurrent: true,
    })
  })

  it('da los 12 valores de cada sede', () => {
    expect(sedeYearValues(series, 67, 2025, 'monto', 'PEN').slice(7, 10)).toEqual([500, 600, 650])
    // Sin el ciclo vigente de la sede
    expect(sedeYearValues(series, 67, 2026, 'consumo', 'PEN', true).slice(7, 9)).toEqual([900, null])
  })
})

describe('rankMonths', () => {
  it('ordena los meses con dato de mayor a menor con su parte del año', () => {
    const values = [100, null, 300, 100, null, null, null, null, null, null, null, 500]
    expect(rankMonths(values, 2)).toEqual([
      { month: 12, value: 500, share: 0.5 },
      { month: 3, value: 300, share: 0.3 },
    ])
    // Empates: primero el mes más temprano
    expect(rankMonths(values).map((m) => m.month)).toEqual([12, 3, 1])
  })
})
