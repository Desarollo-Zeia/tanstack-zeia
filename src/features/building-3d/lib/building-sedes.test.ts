import { describe, expect, it } from 'vitest'
import type { Headquarter } from '@/features/dashboard/types'
import { buildingSedes } from './building-sedes'

const sede = (id: number, name: string, isActive = true): Headquarter => ({ id, name, is_active: isActive, electrical_panels: [] })

describe('buildingSedes', () => {
  it('deja solo las sedes activas con edificio cargado, con su carpeta', () => {
    const result = buildingSedes(
      [sede(1, 'Sede Lima'), sede(2, 'Clínica Sanna San Borja'), sede(3, 'Salaverry'), sede(4, 'Salaverry', false)],
      ['Tiendas Peruanas S.A.']
    )
    expect(result.map((item) => [item.headquarter.id, item.buildingId])).toEqual([
      [2, 'sanna-san-borja'],
      [3, 'oechsle-salaverry'],
    ])
  })

  it('sin la empresa que lo confirme, una sede «Salaverry» de otra empresa no tiene edificio', () => {
    expect(buildingSedes([sede(3, 'Salaverry')], ['Otra empresa'])).toEqual([])
  })
})
