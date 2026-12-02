import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PhotoModal } from './network-map-ui'

describe('PhotoModal', () => {
  it('Esc cierra la foto sin que el mismo Esc cierre el detalle que está debajo', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    // El detalle escucha Esc en el documento e ignora los que ya se usaron (defaultPrevented).
    const seenByDocument: boolean[] = []
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') seenByDocument.push(event.defaultPrevented)
    }
    document.addEventListener('keydown', listener)

    render(<PhotoModal url="https://example.com/foto.jpg" onClose={onClose} />)
    await user.keyboard('{Escape}')
    document.removeEventListener('keydown', listener)

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(seenByDocument).toEqual([true])
  })
})
