import { describe, it, expect } from 'vitest'
import { getLocationOptions, mergeYearlySedes, resolveSedeSelection, toYearlySedes } from './yearly-sedes'
import { NO_DEPARTMENT, parseGeneralSearch } from './yearly-search'

// Respuestas de /user/headquarters/ y /user/water-headquarters/ con `department`
const energySedes = toYearlySedes([
  { id: 199, name: 'Sede Central', is_active: true, department: { id: 15, name: 'Lima' } },
  { id: 200, name: 'Sede Arequipa', is_active: true, department: { id: 4, name: 'Arequipa' } },
  { id: 201, name: 'Sede Sin Asignar', is_active: true, department: null },
])
const waterSedes = toYearlySedes([
  { id: 199, name: 'Sede Central', is_active: true, department: { id: 15, name: 'Lima' } },
  { id: 200, name: 'Sede Arequipa', is_active: true, department: null },
  { id: 202, name: 'Sede Miraflores', is_active: false, department: { id: 15, name: 'Lima' } },
])

describe('ubicaciones', () => {
  it('lista los departamentos por nombre y "Sin ubicación" al final', () => {
    expect(getLocationOptions(energySedes)).toEqual([
      { value: '4', label: 'Arequipa', count: 1 },
      { value: '15', label: 'Lima', count: 1 },
      { value: NO_DEPARTMENT, label: 'Sin ubicación', count: 1 },
    ])
  })

  it('sin departamentos no hay filtro de ubicación', () => {
    expect(getLocationOptions(toYearlySedes([{ id: 1, name: 'A', is_active: true }]))).toEqual([])
  })

  it('al unir energía y agua conserva el departamento que existe', () => {
    const merged = mergeYearlySedes(waterSedes, energySedes)
    expect(merged.map((s) => s.id).sort()).toEqual([199, 200, 201, 202])
    expect(merged.find((s) => s.id === 200)?.department).toEqual({ id: 4, name: 'Arequipa' })
  })
})

describe('resolveSedeSelection', () => {
  it('sin filtros entran todas las sedes', () => {
    const selection = resolveSedeSelection(energySedes, {})
    expect(selection.ids).toEqual([199, 200, 201])
    expect(selection.sede).toBeNull()
    expect(selection.sedesInLocation.map((s) => s.name)).toEqual(['Sede Arequipa', 'Sede Central', 'Sede Sin Asignar'])
  })

  it('filtra por departamento y por sedes sin departamento', () => {
    expect(resolveSedeSelection(energySedes, { ubicacion: '15' }).ids).toEqual([199])
    expect(resolveSedeSelection(energySedes, { ubicacion: NO_DEPARTMENT }).ids).toEqual([201])
  })

  it('una sede elegida deja solo esa sede', () => {
    const selection = resolveSedeSelection(energySedes, { sede: '200' })
    expect(selection.sede?.name).toBe('Sede Arequipa')
    expect(selection.ids).toEqual([200])
  })

  it('ignora valores de la URL que no son del usuario', () => {
    const selection = resolveSedeSelection(energySedes, { ubicacion: '99', sede: '999' })
    expect(selection.ubicacion).toBeUndefined()
    expect(selection.sede).toBeNull()
    expect(selection.ids).toEqual([199, 200, 201])
  })

  it('una sede de otra ubicación no se mezcla con el filtro', () => {
    const selection = resolveSedeSelection(energySedes, { ubicacion: '15', sede: '200' })
    expect(selection.sede).toBeNull()
    expect(selection.ids).toEqual([199])
  })
})

describe('parámetros de la URL', () => {
  it('acepta números escritos a mano y descarta valores inválidos', () => {
    expect(parseGeneralSearch({ ubicacion: 15, sede: '199', anio: 2026 })).toEqual({ ubicacion: '15', sede: '199', anio: '2026' })
    expect(parseGeneralSearch({ ubicacion: 'lima', sede: '-1', anio: '26' })).toEqual({
      ubicacion: undefined,
      sede: undefined,
      anio: undefined,
    })
    expect(parseGeneralSearch({ ubicacion: NO_DEPARTMENT }).ubicacion).toBe(NO_DEPARTMENT)
  })

  it('valida el mes y lo que muestran las barras', () => {
    expect(parseGeneralSearch({ mes: '9', ver: 'consumo' })).toMatchObject({ mes: '9', ver: 'consumo' })
    expect(parseGeneralSearch({ mes: '13', ver: 'kwh' })).toMatchObject({ mes: undefined, ver: undefined })
  })

  it('la red del mapa solo puede ser la de agua; sin valor, la eléctrica', () => {
    expect(parseGeneralSearch({ red: 'agua' }).red).toBe('agua')
    expect(parseGeneralSearch({ red: 'luz' }).red).toBeUndefined()
  })
})
