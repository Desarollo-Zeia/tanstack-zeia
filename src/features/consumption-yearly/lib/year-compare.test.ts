import { describe, it, expect } from 'vitest'
import { buildResponse } from '../fixtures'
import { buildSedeSeries } from './yearly-data'
import {
  CALENDAR_YEAR,
  availableYears,
  calendarYearOf,
  monthOrder,
  resolveCalendar,
  resolveCompareYears,
  sedeVariations,
  yearLabel,
  yearLine,
  yearRange,
} from './year-compare'

const fiscalApril = resolveCalendar('fiscal', null)

describe('calendario', () => {
  it('el Año Perú va de enero a diciembre; el Año Toronto empieza en abril si no se elige otro mes', () => {
    expect(resolveCalendar(undefined, 7)).toEqual(CALENDAR_YEAR)
    expect(fiscalApril).toEqual({ kind: 'fiscal', startMonth: 4 })
    expect(resolveCalendar('fiscal', 1).startMonth).toBe(4)
    expect(resolveCalendar('fiscal', 9).startMonth).toBe(9)
    expect(monthOrder(fiscalApril)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3])
  })

  it('el año fiscal lleva el número del año en que termina', () => {
    expect(calendarYearOf(2026, 4, fiscalApril)).toBe(2025)
    expect(calendarYearOf(2026, 3, fiscalApril)).toBe(2026)
    expect(calendarYearOf(2026, 4, CALENDAR_YEAR)).toBe(2026)
    expect(yearLabel(2026, fiscalApril)).toBe('2025/26')
    expect(yearLabel(2026, CALENDAR_YEAR)).toBe('2026')
    expect(yearRange(2026, fiscalApril)).toBe('abr 2025 – mar 2026')
    expect(yearRange(2026, CALENDAR_YEAR)).toBe('ene–dic 2026')
  })
})

describe('años a comparar', () => {
  const response = buildResponse({
    headquarterIds: [1],
    years: [
      { year: 2025, months: { 5: { consumption: 10, amount: 5 } } },
      { year: 2026, months: { 2: { consumption: 20, amount: 8 } } },
    ],
  })

  it('solo los años con algún ciclo, según el calendario', () => {
    expect(availableYears(response, CALENDAR_YEAR)).toEqual([2025, 2026])
    // may 2025 es del 2025/26 y feb 2026 también: un solo año fiscal
    expect(availableYears(response, fiscalApril)).toEqual([2026])
  })

  it('sin pedido, el año que se ve y los dos anteriores; los pedidos que no existen se descartan', () => {
    expect(resolveCompareYears([2022, 2023, 2024, 2025, 2026], undefined, 2026)).toEqual([2024, 2025, 2026])
    expect(resolveCompareYears([2022, 2023, 2024, 2025, 2026], undefined, 2023)).toEqual([2022, 2023])
    expect(resolveCompareYears([2025, 2026], [2019, 2025], 2026)).toEqual([2025])
    expect(resolveCompareYears([2025, 2026], [2019], 2026)).toEqual([2025, 2026])
  })

  it('cada punto con su consumo, su monto y el monto por unidad', () => {
    const line = yearLine(response, 2026, CALENDAR_YEAR, 'unitario', 'PEN')
    expect(line[1]).toMatchObject({ month: 2, calendarYear: 2026, consumption: 20, amount: 8, value: 0.4 })
    expect(line[0].value).toBeNull()
    const fiscal = yearLine(response, 2026, fiscalApril, 'consumo', 'PEN')
    expect(fiscal[1]).toMatchObject({ month: 5, calendarYear: 2025, value: 10 })
  })
})

describe('sedeVariations', () => {
  const response = buildResponse({
    headquarterIds: [1, 2],
    years: [
      {
        year: 2025,
        months: {
          1: { consumption: 0, periods: [{ id: 1, consumption: 100, amount: 50 }, { id: 2, consumption: 500, amount: 250 }] },
          2: { consumption: 0, periods: [{ id: 1, consumption: 100, amount: 50 }] },
        },
      },
      {
        year: 2026,
        months: {
          1: { consumption: 0, periods: [{ id: 1, consumption: 150, amount: 80 }, { id: 2, consumption: 300, amount: 150 }] },
          // El ciclo en curso no se compara
          2: { consumption: 0, periods: [{ id: 1, consumption: 10, amount: 5, isCurrent: true }] },
        },
      },
    ],
  })
  const names = new Map([
    [1, 'Uno'],
    [2, 'Dos'],
  ])
  const series = buildSedeSeries(response)

  it('ordena por la diferencia en valor absoluto, sin el ciclo en curso', () => {
    const rows = sedeVariations({ series, sedeIds: [1, 2], names, year: 2026, month: null, cal: CALENDAR_YEAR, currency: 'PEN' })
    expect(rows.map((r) => [r.name, r.diff, r.amountDiff, r.months])).toEqual([
      ['Dos', -200, -100, [1]],
      ['Uno', 50, 30, [1]],
    ])
    expect(rows[0].pct).toBeCloseTo(-40)
  })

  it('con un mes, solo ese mes; sin dato en los dos años, la sede no aparece', () => {
    expect(sedeVariations({ series, sedeIds: [1, 2], names, year: 2026, month: 2, cal: CALENDAR_YEAR, currency: 'PEN' })).toEqual([])
  })
})
