import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ConsumptionDistributionResponse, ElectricalPanel } from '../types'
import { buildCompanyNetwork, type CompanyCostState, type CompanySedeInput } from '../lib/network-company'
import { buildPeriodRange } from '../lib/network-map'
import { NetworkSedeComparePanel } from './network-sede-compare'

function distribution(sedeId: number, panelId: number, kwh: number): ConsumptionDistributionResponse {
  return {
    headquarter_id: sedeId,
    electrical_panel_id: panelId,
    electrical_panel_name: `Tablero ${panelId}`,
    main_consumption_kwh: kwh,
    total_measurement_points: 0,
    date_range: { type: 'custom', start_date: '2026-11-01', end_date: '2026-11-10' },
    results: [],
  }
}

function sede(id: number, name: string, panels: Array<{ id: number; name: string; kwh: number }>): CompanySedeInput {
  return {
    id,
    name,
    panels: panels.map((p) => ({
      panel: { id: p.id, name: p.name, is_active: true, type: 'trifasico', threads: 4 } as ElectricalPanel,
      isError: false,
      data: distribution(id, p.id, p.kwh),
    })),
  }
}

const company = buildCompanyNetwork([
  sede(2, 'Jockey Plaza', [{ id: 20, name: 'TG-N', kwh: 200 }]),
  sede(1, 'SITE Barranco', [
    { id: 10, name: 'TG-1', kwh: 600 },
    { id: 11, name: 'TD-Aire', kwh: 200 },
  ]),
])
const cost: CompanyCostState = {
  bySede: new Map([
    [1, [{ currency: 'PEN', amount: 400, pricePerKwh: 0.5 }]],
    [2, []],
  ]),
  failed: new Set(),
  isLoading: false,
}
const range = buildPeriodRange(new Date(2026, 10, 1), new Date(2026, 10, 10), new Date(2026, 10, 10), 'Personalizado')

describe('NetworkSedeComparePanel', () => {
  it('dice primero la conclusión y ordena las sedes de la que más consume a la que menos', () => {
    render(<NetworkSedeComparePanel company={company} cost={cost} range={range} onOpenSede={vi.fn()} onOpenPanel={vi.fn()} />)

    expect(screen.getByText(/SITE Barranco consumió/)).toHaveTextContent('SITE Barranco consumió 4.0× lo de Jockey Plaza.')
    expect(screen.getByText(/Entre las 2 sedes suman/)).toHaveTextContent('1,000 kWh y S/400 en energía')

    const rows = screen.getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('SITE Barranco')
    // 800 kWh en 10 días
    expect(rows[0]).toHaveTextContent('80 kWh')
    expect(rows[1]).toHaveTextContent('Sin tarifa')
  })

  it('cada sede lleva a su red y cada tablero a su detalle', async () => {
    const user = userEvent.setup()
    const onOpenSede = vi.fn()
    const onOpenPanel = vi.fn()
    render(<NetworkSedeComparePanel company={company} cost={cost} range={range} onOpenSede={onOpenSede} onOpenPanel={onOpenPanel} />)

    await user.click(screen.getByTitle('Ver la red de SITE Barranco'))
    expect(onOpenSede).toHaveBeenCalledWith(1)

    const top = screen.getByRole('heading', { name: 'Los tableros que más consumen' }).closest('section') as HTMLElement
    await user.click(within(top).getByRole('button', { name: /TG-1/ }))
    expect(onOpenPanel).toHaveBeenCalledWith(1, 10)
  })
})
