import { describe, it, expect } from 'vitest'
import { buildResponse, type MonthInput } from '../fixtures'
import { buildSedeSeries } from './yearly-data'
import { detectFindings } from './findings'

const names = new Map([
  [1, 'Jockey Plaza'],
  [2, 'Agencia Barranco'],
])

/** Mes de varias sedes: cada sede con su consumo y su monto. */
function month(periods: Array<{ id: number; consumption: number; amount: number; isCurrent?: boolean }>): MonthInput {
  return {
    consumption: periods.reduce((acc, p) => acc + p.consumption, 0),
    amount: periods.reduce((acc, p) => acc + p.amount, 0),
    reasons: periods.some((p) => p.isCurrent) ? ['current_cycle'] : [],
    periods,
  }
}

describe('detectFindings con varios inmuebles', () => {
  // Jockey Plaza: 100 kWh parejos de enero a junio y un salto en julio; Agencia Barranco
  // sube y baja. Julio de Jockey va en curso: no cuenta.
  const months: Partial<Record<number, MonthInput>> = {}
  const jockey = [100, 102, 98, 101, 99, 100]
  const barranco = [40, 80, 30, 90, 20, 95]
  for (let m = 1; m <= 6; m++) {
    months[m] = month([
      { id: 1, consumption: jockey[m - 1], amount: jockey[m - 1] * 2 },
      { id: 2, consumption: barranco[m - 1], amount: barranco[m - 1] * 2 },
    ])
  }
  months[7] = month([{ id: 1, consumption: 10, amount: 5000, isCurrent: true }])
  const response = buildResponse({
    headquarterIds: [1, 2],
    years: [
      // 2025: Jockey consumía 20% menos y Barranco 50% más en los mismos meses.
      {
        year: 2025,
        months: Object.fromEntries(
          [1, 2, 3, 4, 5, 6].map((m) => [
            m,
            month([
              { id: 1, consumption: jockey[m - 1] / 1.25, amount: (jockey[m - 1] / 1.25) * 2 },
              { id: 2, consumption: barranco[m - 1] * 2, amount: barranco[m - 1] * 4 },
            ]),
          ])
        ),
      },
      { year: 2026, months },
    ],
  })
  const findings = detectFindings({
    series: buildSedeSeries(response),
    sedeIds: [1, 2],
    names,
    year: 2026,
    currency: 'PEN',
    unit: 'kWh',
  })
  const byKey = Object.fromEntries(findings.map((f) => [f.key, f]))

  it('dice cuál consume más y qué parte del total es, sin el ciclo en curso', () => {
    // Jockey 600 de 955 (julio en curso no suma)
    expect(byKey['mayor-consumo']).toMatchObject({ sedeName: 'Jockey Plaza', text: 'Es el inmueble con mayor consumo: 600 kWh, el 63% del total' })
  })

  it('la mayor alza de un ciclo al siguiente va en plata, con el mes', () => {
    // Barranco: mayo 40 → junio 190 (S/); el salto de julio de Jockey va en curso
    expect(byKey['mayor-alza']).toMatchObject({
      sedeName: 'Agencia Barranco',
      month: 6,
      text: 'Junio facturó S/150 más que mayo (+375.0%)',
      tone: 'up',
    })
  })

  it('compara cada inmueble con los mismos meses del año anterior', () => {
    expect(byKey['sube-vs-anterior']).toMatchObject({ sedeName: 'Jockey Plaza', text: 'Consumió 25.0% más que en ene–jun 2025', tone: 'up' })
    expect(byKey['baja-vs-anterior']).toMatchObject({ sedeName: 'Agencia Barranco', text: 'Consumió 50.0% menos que en ene–jun 2025', tone: 'down' })
  })

  it('el más estable es el de meses más parejos (con medio año cerrado o más)', () => {
    expect(byKey['mas-estable']).toMatchObject({ sedeName: 'Jockey Plaza', text: 'Es el inmueble con el consumo más estable del año: sus meses varían ±1%' })
  })
})

describe('detectFindings con un inmueble', () => {
  it('habla de sus meses: el más alto, la mayor alza, la mayor baja y el año anterior', () => {
    const response = buildResponse({
      headquarterIds: [1],
      years: [
        { year: 2025, months: { 12: { consumption: 90, amount: 180 }, 1: { consumption: 100, amount: 200 }, 2: { consumption: 100, amount: 200 }, 3: { consumption: 100, amount: 200 } } },
        {
          year: 2026,
          months: {
            1: { consumption: 100, amount: 200 },
            2: { consumption: 150, amount: 300 },
            3: { consumption: 120, amount: 240 },
            4: { consumption: 10, amount: 20, reasons: ['current_cycle'] },
          },
        },
      ],
    })
    const findings = detectFindings({ series: buildSedeSeries(response), sedeIds: [1], names, year: 2026, currency: 'PEN', unit: 'kWh' })
    expect(findings.map((f) => f.text)).toEqual([
      'Febrero fue el mes de mayor consumo: 150 kWh, el 41% del año',
      'Febrero facturó S/100 más que enero (+50.0%)',
      'Marzo facturó S/60.00 menos que febrero (−20.0%)',
      'Consumió 23.3% más que en ene–mar 2025',
    ])
    expect(findings.every((f) => f.sedeName === 'Jockey Plaza')).toBe(true)
  })

  it('enero se compara con diciembre del año anterior; con un hueco en el medio, no se compara', () => {
    const withDecember = buildResponse({
      headquarterIds: [1],
      years: [
        { year: 2025, months: { 12: { consumption: 100, amount: 100 } } },
        { year: 2026, months: { 1: { consumption: 100, amount: 160 } } },
      ],
    })
    const findings = detectFindings({ series: buildSedeSeries(withDecember), sedeIds: [1], names, year: 2026, currency: 'PEN', unit: 'kWh' })
    expect(findings.map((f) => f.text)).toContain('Enero facturó S/60.00 más que diciembre de 2025 (+60.0%)')

    // Junio 2025 → enero 2026, o enero → marzo: no son meses seguidos
    const withGaps = buildResponse({
      headquarterIds: [1],
      years: [
        { year: 2025, months: { 6: { consumption: 100, amount: 10 } } },
        { year: 2026, months: { 1: { consumption: 100, amount: 160 }, 3: { consumption: 100, amount: 400 } } },
      ],
    })
    const keys = detectFindings({ series: buildSedeSeries(withGaps), sedeIds: [1], names, year: 2026, currency: 'PEN', unit: 'kWh' }).map((f) => f.key)
    expect(keys).not.toContain('mayor-alza')
  })

  it('sin montos, los cambios de un ciclo al siguiente van en consumo; los cambios chicos no son hallazgos', () => {
    const response = buildResponse({
      headquarterIds: [1],
      years: [{ year: 2026, months: { 1: { consumption: 100, amount: null }, 2: { consumption: 101, amount: null }, 3: { consumption: 130, amount: null } } }],
    })
    const findings = detectFindings({ series: buildSedeSeries(response), sedeIds: [1], names, year: 2026, currency: null, unit: 'm³' })
    // De enero a febrero sube 1%: no se dice
    expect(findings.map((f) => f.text)).toEqual([
      'Marzo fue el mes de mayor consumo: 130 m³, el 39% del año',
      'Marzo consumió 29 m³ más que febrero (+28.7%)',
    ])
  })

  it('sin meses cerrados no hay hallazgos', () => {
    const response = buildResponse({
      headquarterIds: [1],
      years: [{ year: 2026, months: { 1: { consumption: 100, amount: 100, reasons: ['current_cycle'] } } }],
    })
    expect(detectFindings({ series: buildSedeSeries(response), sedeIds: [1], names, year: 2026, currency: 'PEN', unit: 'kWh' })).toEqual([])
  })
})
