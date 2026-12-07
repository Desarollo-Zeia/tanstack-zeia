import { describe, expect, it } from 'vitest'
import { MAX_CABINETS, buildTwin, heatAlpha, riserSpan, type TwinStoreyInput } from './building-twin'

const cabinets = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `T${i}`, measured: i === 0 }))

// De abajo hacia arriba: semisótano, piso 1, piso 2 y la azotea.
const STOREYS: TwinStoreyInput[] = [
  { id: 'semisotano', kind: 'basement', cabinets: cabinets(2) },
  { id: 'piso-1', kind: 'storey', cabinets: [] },
  { id: 'piso-2', kind: 'storey', cabinets: cabinets(MAX_CABINETS + 3) },
  { id: 'azotea', kind: 'roof', cabinets: cabinets(1) },
]

/** Última coordenada y de un path ("M10 20L30 40" → 40). */
function lastY(d: string): number {
  const numbers = d.match(/-?\d+(\.\d+)?/g)!.map(Number)
  return numbers[numbers.length - 1]
}

describe('buildTwin', () => {
  const model = buildTwin(STOREYS)

  it('una losa por piso, apiladas: cada piso más arriba en pantalla que el de abajo', () => {
    expect(model.storeys.map((s) => s.id)).toEqual(['semisotano', 'piso-1', 'piso-2', 'azotea'])
    const tagY = model.storeys.map((s) => s.tag[1])
    for (let i = 1; i < tagY.length; i++) expect(tagY[i]).toBeLessThan(tagY[i - 1])
    // La acometida entra al primer piso sobre el terreno
    expect(model.groundIndex).toBe(1)
    expect(model.lift).toBeGreaterThan(0)
  })

  it('cabe en el viewBox', () => {
    expect(model.width).toBe(600)
    for (const storey of model.storeys) {
      expect(storey.tag[0]).toBeGreaterThan(0)
      expect(storey.tag[0]).toBeLessThan(model.width)
      expect(storey.tag[1]).toBeGreaterThan(0)
      expect(storey.tag[1]).toBeLessThan(model.height)
    }
  })

  it('los tableros van en fila; los que no entran se cuentan aparte', () => {
    expect(model.storeys[0].cabinets.map((c) => c.key)).toEqual(['T0', 'T1'])
    expect(model.storeys[1].cabinets).toEqual([])
    expect(model.storeys[1].tap).toBe('')
    expect(model.storeys[2].cabinets).toHaveLength(MAX_CABINETS - 1)
    expect(model.storeys[2].overflow).toBe(4)
    // El montante llega a cada piso con tableros
    expect(model.storeys[0].tap).not.toBe('')
  })

  it('el sótano lleva rayado de terreno; la azotea, parapeto y sin ventanas', () => {
    expect(model.storeys[0].hatch.length).toBeGreaterThan(0)
    expect(model.storeys[1].hatch).toEqual([])
    expect(model.storeys[3].frontParapet).not.toBeNull()
    expect(model.storeys[3].mullions).toEqual([])
    expect(model.storeys[1].frontParapet).toBeNull()
  })

  it('el montante sube desde la acometida por todo el edificio', () => {
    // Termina más arriba de lo que empieza
    const start = Number(model.ground.spine.match(/^M-?[\d.]+ (-?[\d.]+)/)![1])
    expect(lastY(model.ground.spine)).toBeLessThan(start)
    expect(model.ground.feed).not.toBe('')
  })
})

describe('riserSpan', () => {
  it('de la acometida hasta el piso, si le llega por el montante', () => {
    expect(riserSpan(3, 1, true, [])).toEqual([1, 3])
    expect(riserSpan(0, 1, true, [])).toEqual([0, 1])
  })

  it('hasta los pisos con los que se conecta según los unifilares', () => {
    expect(riserSpan(2, 1, false, [0])).toEqual([0, 2])
    expect(riserSpan(2, 1, false, [])).toEqual([2, 2])
  })
})

describe('heatAlpha', () => {
  it('cuanto más consume, más celeste: de casi blanco al celeste pleno', () => {
    expect(heatAlpha(0)).toBeCloseTo(0.06)
    expect(heatAlpha(0.5)).toBeCloseTo(0.22)
    expect(heatAlpha(1)).toBeCloseTo(0.38)
    expect(heatAlpha(5)).toBe(heatAlpha(1))
    expect(heatAlpha(-1)).toBe(heatAlpha(0))
    expect(heatAlpha(Number.NaN)).toBe(heatAlpha(0))
  })
})
