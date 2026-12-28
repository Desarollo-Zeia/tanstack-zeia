import { describe, it, expect, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import type { Role } from '@/features/auth/hooks/use-role'
import { RoleAvatar } from './role-avatar'
import miraEnCalma from '../../../../public/images/avatars/Mira_en_calma.svg?raw'
import miraMini from '../../../../public/images/avatars/Mira_mini.svg?raw'
import kaiVigilando from '../../../../public/images/avatars/Kai_vigilando.svg?raw'
import kaiMini from '../../../../public/images/avatars/Kai_mini.svg?raw'

/** Atributos que no cambian el dibujo: los ids (cada avatar en línea usa los suyos), las clases y los datos del gesto. */
function isDrawingAttribute(name: string) {
  return !['id', 'class', 'style'].includes(name) && !name.startsWith('data-') && !name.startsWith('aria-')
}

function attributesOf(element: Element, resolve: (value: string) => string = (value) => value) {
  return Array.from(element.attributes)
    .filter((attribute) => isDrawingAttribute(attribute.name))
    .map((attribute) => `${attribute.name}=${resolve(attribute.value)}`)
    .sort()
    .join(' ')
}

const SHAPES = new Set(['rect', 'circle', 'ellipse', 'path'])

/** Las figuras que se ven en reposo, en el orden en que se pintan: sin las de <defs> ni las ocultas (opacity="0"). */
function visibleShapes(parent: Element): Element[] {
  return Array.from(parent.children).flatMap((child) => {
    if (child.tagName === 'defs' || child.getAttribute('opacity') === '0') return []
    return SHAPES.has(child.tagName) ? [child] : visibleShapes(child)
  })
}

/**
 * Lo que se ve del SVG en reposo, figura por figura y en orden: sus atributos
 * (los degradados, por sus colores), las transformaciones de sus grupos y el
 * viewBox. Lo oculto (`opacity="0"`, lo que solo sale con el hover) no cuenta.
 */
function drawingOf(svg: Element) {
  const byId = new Map(Array.from(svg.querySelectorAll('[id]'), (element) => [element.id, element]))
  const resolve = (value: string) => {
    const gradient = byId.get(/^url\(#(.+)\)$/.exec(value)?.[1] ?? '')
    if (!gradient) return value
    const stops = Array.from(gradient.children, (stop) => attributesOf(stop)).join('; ')
    return `${gradient.tagName}(${attributesOf(gradient)}: ${stops})`
  }
  const shapes = visibleShapes(svg).map((shape) => {
    const transforms: string[] = []
    for (let parent = shape.parentElement; parent && parent !== svg; parent = parent.parentElement) {
      const transform = parent.getAttribute('transform')
      if (transform) transforms.unshift(transform)
    }
    return `${shape.tagName} ${attributesOf(shape, resolve)}${transforms.length ? ` @ ${transforms.join(' > ')}` : ''}`
  })
  return { viewBox: svg.getAttribute('viewBox'), shapes }
}

function designOf(markup: string) {
  return drawingOf(new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement)
}

function moveCursor(x: number, y: number) {
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse' }))
}

/** Cuánto se corrió cada capa que mira al cursor, en unidades del viewBox, y su máximo. */
function gazeOf(svg: Element) {
  return Array.from(svg.querySelectorAll<SVGGElement>('[data-gaze]'), (layer) => {
    const [, x = 'NaN', y = 'NaN'] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(layer.style.transform) ?? []
    return { max: Number(layer.getAttribute('data-gaze')), x: Number(x), y: Number(y) }
  })
}

/** El avatar de 152 px con su esquina en (100, 100): los ojos quedan a 158 px de alto. */
function placeAvatar(svg: SVGSVGElement) {
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 100, width: 152, height: 152 } as DOMRect)
}

describe('RoleAvatar', () => {
  it.each<[string, Role, boolean, string]>([
    ['Mira_en_calma', 'gerencia', false, miraEnCalma],
    ['Kai_vigilando', 'especialista', false, kaiVigilando],
    ['Mira_mini', 'gerencia', true, miraMini],
    ['Kai_mini', 'especialista', true, kaiMini],
  ])('en reposo dibuja %s tal cual el SVG de diseño', (name, role, mini, markup) => {
    const { container } = render(<RoleAvatar role={role} mini={mini} live />)
    const svg = container.querySelector('svg')

    expect(svg).toHaveAttribute('data-avatar', name)
    expect(drawingOf(svg!)).toEqual(designOf(markup))
  })

  it('para el hover tiene la sonrisa de la buena noticia de Mira y el borde verde de Kai, ocultos en reposo', () => {
    const { container } = render(
      <>
        <RoleAvatar role="gerencia" live />
        <RoleAvatar role="especialista" live />
      </>
    )

    // Mira_buena_noticia.svg
    const smile = container.querySelector('.mira-smile')
    expect(smile).toHaveAttribute('d', 'M85 97 Q100 112 115 97')
    expect(smile).toHaveAttribute('opacity', '0')
    // Kai_buena_noticia.svg
    const border = container.querySelector('.kai-border')
    expect(border).toHaveAttribute('stroke', '#00c245')
    expect(border).toHaveAttribute('stroke-width', '5')
    expect(border).toHaveAttribute('opacity', '0')
  })

  it('mira al cursor y, cuando el cursor sale de la ventana, vuelve a mirar al frente', async () => {
    const { container } = render(<RoleAvatar role="especialista" live />)
    const svg = container.querySelector('svg')!
    placeAvatar(svg)

    moveCursor(1000, 158)
    await waitFor(() => {
      for (const layer of gazeOf(svg)) {
        expect(layer.x).toBeGreaterThan(0)
        expect(layer.x).toBeLessThanOrEqual(layer.max)
        expect(layer.y).toBeCloseTo(0)
      }
    })

    moveCursor(0, 0)
    await waitFor(() => {
      for (const layer of gazeOf(svg)) {
        expect(layer.x).toBeLessThan(0)
        expect(layer.y).toBeLessThan(0)
      }
    })

    document.dispatchEvent(new PointerEvent('pointerout', { relatedTarget: null }))
    await waitFor(() => {
      for (const layer of gazeOf(svg)) {
        expect(layer.x).toBeCloseTo(0)
        expect(layer.y).toBeCloseTo(0)
      }
    })
  })

  it('bloqueado (perfil sin acceso) no sigue al cursor', async () => {
    const { container } = render(<RoleAvatar role="gerencia" live={false} />)
    const svg = container.querySelector('svg')!
    placeAvatar(svg)

    moveCursor(1000, 158)
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

    expect(svg).not.toHaveAttribute('data-live')
    for (const layer of svg.querySelectorAll<SVGGElement>('[data-gaze]')) {
      expect(layer.style.transform).toBe('')
    }
  })
})
