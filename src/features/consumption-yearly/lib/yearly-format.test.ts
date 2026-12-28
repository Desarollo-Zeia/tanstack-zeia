import { describe, it, expect } from 'vitest'
import {
  amountParts,
  consumptionParts,
  describeGap,
  describePartialReasons,
  formatAmount,
  formatCalculatedAgo,
  formatCalculatedAt,
  formatCalculatedAtShort,
  formatCompact,
  formatCompactAmount,
  formatConsumption,
  formatPercentChange,
  formatPeriod,
  monthName,
  monthsLabel,
  monthsLabelInOrder,
} from './yearly-format'

describe('yearly-format', () => {
  it('muestra "—" cuando no hay dato, nunca 0', () => {
    expect(formatConsumption(null, 'kWh')).toBe('—')
    expect(formatAmount(null, 'PEN')).toBe('—')
    expect(formatAmount(10, null)).toBe('—')
    expect(formatPercentChange(null)).toBe('—')
  })

  it('un 0 real sí se muestra', () => {
    expect(formatConsumption(0, 'm³')).toBe('0 m³')
  })

  it('formatea consumo y montos', () => {
    expect(formatConsumption(12345.6, 'kWh')).toBe('12,346 kWh')
    expect(formatConsumption(120.5, 'm³')).toBe('121 m³')
    expect(formatConsumption(8.25, 'm³')).toBe('8.25 m³')
    expect(formatAmount(5432.1, 'PEN')).toBe('S/5,432')
    expect(formatAmount(48.2, 'USD')).toBe('$48.20')
    expect(formatAmount(10, 'EUR')).toBe('€10.00')
  })

  it('parte las cifras de las tarjetas en símbolo, número y unidad', () => {
    expect(amountParts(91056.4, 'PEN')).toEqual({ prefix: 'S/', value: '91,056' })
    expect(consumptionParts(144533, 'kWh')).toEqual({ value: '144,533', suffix: 'kWh' })
    expect(amountParts(null, 'PEN')).toEqual({ value: '—' })
    expect(consumptionParts(undefined, 'm³')).toEqual({ value: '—' })
  })

  it('rotula los meses sin datos según si ya pasaron o todavía no llegan', () => {
    const today = new Date(2026, 5, 15) // 15 de junio de 2026
    expect(describeGap(1, 10, 2025, today)).toEqual({
      long: 'Sin ciclo de facturación · ene–oct',
      short: 'Sin ciclo · ene–oct',
    })
    expect(describeGap(7, 12, 2026, today).long).toBe('Meses por venir · jul–dic')
    expect(describeGap(1, 3, 2027, today).short).toBe('Por venir · ene–mar')
  })

  it('acorta los números que van encima de las barras', () => {
    expect(formatCompact(8311)).toBe('8,311')
    expect(formatCompact(58_240)).toBe('58.2k')
    expect(formatCompact(125_169)).toBe('125k')
    expect(formatCompact(1_340_914)).toBe('1.34M')
    expect(formatCompact(null)).toBe('—')
    expect(formatCompactAmount(4987, 'PEN')).toBe('S/4,987')
    expect(formatCompactAmount(58_240, 'PEN')).toBe('S/58.2k')
    expect(formatCompactAmount(10, null)).toBe('—')
  })

  it('formatea variaciones con signo', () => {
    expect(formatPercentChange(8.24)).toBe('+8.2%')
    expect(formatPercentChange(-8.25)).toBe('−8.3%')
  })

  it('nombra meses y rangos de meses', () => {
    expect(monthName(9)).toBe('septiembre')
    expect(monthName(9, 'title')).toBe('Septiembre')
    expect(monthName(9, 'axis')).toBe('Sep')
    expect(monthsLabel([1, 2, 3, 4, 5, 6, 7, 8, 9])).toBe('ene–sep')
    expect(monthsLabel([9])).toBe('sep')
    expect(monthsLabel([1, 3, 5])).toBe('3 meses')
    expect(monthsLabelInOrder([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe('nov–oct')
    expect(monthsLabelInOrder([12, 1], [11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe('dic–ene')
  })

  it('muestra el período real de los ciclos', () => {
    expect(formatPeriod('2026-01-01', '2026-09-30')).toBe('1 ene – 30 sep')
    expect(formatPeriod('2025-12-15', '2026-01-14')).toBe('15 dic 2025 – 14 ene')
    expect(formatPeriod(null, '2026-01-14')).toBe('—')
  })

  it('muestra la fecha del último cálculo', () => {
    expect(formatCalculatedAt('2026-09-24T05:30:00')).toBe('24 de septiembre, 05:30')
    expect(formatCalculatedAt(null)).toBeNull()
    expect(formatCalculatedAtShort('2026-09-24T05:30:00')).toBe('24 sep 2026, 05:30')
    expect(formatCalculatedAtShort(null)).toBeNull()
  })

  it('dice hace cuánto se actualizaron los datos', () => {
    const now = new Date('2026-09-24T12:35:00')
    expect(formatCalculatedAgo('2026-09-24T05:30:00', now)).toBe('hace 7 h')
    expect(formatCalculatedAgo('2026-09-24T12:30:00', now)).toBe('hace 5 min')
    expect(formatCalculatedAgo('2026-09-24T12:34:40', now)).toBe('hace un momento')
    expect(formatCalculatedAgo('2026-09-22T12:35:00', now)).toBe('hace 2 días')
    expect(formatCalculatedAgo('2026-09-23T12:35:00', now)).toBe('hace 1 día')
    expect(formatCalculatedAgo(null, now)).toBeNull()
    expect(formatCalculatedAgo('no-es-fecha', now)).toBeNull()
  })

  it('traduce los motivos de parcialidad, sin repetir y sin mostrar códigos', () => {
    const reasons = describePartialReasons(['current_cycle', 'missing_months', 'year_in_progress', 'algo_nuevo', 'otro_nuevo'])
    expect(reasons.map((r) => r.label)).toEqual(['Ciclo en curso', 'Faltan meses', 'Año en curso', 'Datos parciales'])
    expect(describePartialReasons(['grace_period'])[0].tone).toBe('warning')
  })
})
