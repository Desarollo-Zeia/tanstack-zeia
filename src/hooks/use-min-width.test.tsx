import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { useMinWidth } from './use-min-width'

function Probe() {
  const [ref, wide] = useMinWidth<HTMLDivElement>(1200)
  return <div ref={ref}>{wide ? 'ancho' : 'angosto'}</div>
}

describe('useMinWidth', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('compara el ancho del elemento al montarse y cada vez que cambia', () => {
    let width = 1300
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width }) as DOMRect)
    let notify = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          notify = callback
        }
        observe() {}
        disconnect() {}
      }
    )

    render(<Probe />)
    expect(screen.getByText('ancho')).toBeInTheDocument()

    // Se abre el sidebar: el contenido queda más angosto
    width = 1100
    act(() => notify())
    expect(screen.getByText('angosto')).toBeInTheDocument()
  })

  it('sin medida (tests, sin layout) queda en angosto', () => {
    render(<Probe />)
    expect(screen.getByText('angosto')).toBeInTheDocument()
  })
})
