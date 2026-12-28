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

const fiscalNovember = resolveCalendar('fiscal', null)

describe('calendario', () => {
  it('el Año Perú va de enero a diciembre; el Año Toronto empieza en noviembre si no se elige otro mes', () => {
    expect(resolveCalendar(undefined, 7)).toEqual(CALENDAR_YEAR)
    expect(fiscalNovember).toEqual({ kind: 'fiscal', startMonth: 11 })
    expect(resolveCalendar('fiscal', 1).startMonth).toBe(11)
    expect(resolveCalendar('fiscal', 4).startMonth).toBe(4)
    expect(monthOrder(fiscalNovember)).toEqual([11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it('el año fiscal lleva el número del año en que termina', () => {
    expect(calendarYearOf(2026, 11, fiscalNovember)).toBe(2025)
    expect(calendarYearOf(2026, 10, fiscalNovember)).toBe(2026)
    expect(calendarYearOf(2026, 4, CALENDAR_YEAR)).toBe(2026)
    expect(yearLabel(2026, fiscalNovember)).toBe('2025/26')
    expect(yearLabel(2026, CALENDAR_YEAR)).toBe('2026')
    expect(yearRange(2026, fiscalNovember)).toBe('nov 2025 – oct 2026')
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
    // may 2025 es del 2024/25 y feb 2026 del 2025/26
    expect(availableYears(response, fiscalNovember)).toEqual([2025, 2026])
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
    const fiscal = yearLine(response, 2026, fiscalNovember, 'consumo', 'PEN')
    // Orden nov → oct: febrero 2026 está en la posición 4
    expect(fiscal[3]).toMatchObject({ month: 2, calendarYear: 2026, value: 20 })
  })

  it('con la respuesta fiscal del backend, el año ya viene agrupado nov–oct', () => {
    const fiscalResponse = buildResponse({
      headquarterIds: [1],
      yearType: 'fiscal',
      years: [
        {
          year: 2026,
          months: {
            11: { consumption: 10, amount: 5 },
            12: { consumption: 20, amount: 10 },
            2: { consumption: 30, amount: 15 },
          },
        },
      ],
    })
    expect(fiscalResponse.year_type).toBe('fiscal')
    expect(fiscalResponse.results[0].months.map((m) => m.month)).toEqual([11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(fiscalResponse.results[0].months[0]).toMatchObject({ month: 11, fiscal_month: 1, calendar_year: 2025 })
    expect(availableYears(fiscalResponse, fiscalNovember)).toEqual([2026])
    const line = yearLine(fiscalResponse, 2026, fiscalNovember, 'consumo', 'PEN')
    expect(line.map((p) => p.value)).toEqual([10, 20, null, 30, null, null, null, null, null, null, null, null])
    expect(line[3]).toMatchObject({ month: 2, calendarYear: 2026, value: 30 })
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

  it('con la serie fiscal del backend, compara contra el año fiscal anterior', () => {
    const fiscal = buildResponse({
      headquarterIds: [1],
      yearType: 'fiscal',
      years: [
        { year: 2026, months: { 11: { consumption: 100, amount: 50 } } },
        { year: 2027, months: { 11: { consumption: 150, amount: 80 }, 12: { consumption: 10, amount: 5, reasons: ['current_cycle'] } } },
      ],
    })
    const rows = sedeVariations({
      series: buildSedeSeries(fiscal),
      sedeIds: [1],
      names: new Map([[1, 'Uno']]),
      year: 2027,
      month: null,
      cal: fiscalNovember,
      currency: 'PEN',
      fiscalSeries: true,
    })
    expect(rows).toEqual([
      { id: 1, name: 'Uno', months: [11], current: 150, previous: 100, diff: 50, pct: 50, amountDiff: 30 },
    ])
  })
})
