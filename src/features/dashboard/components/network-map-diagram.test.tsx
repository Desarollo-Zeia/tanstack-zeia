import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ConsumptionDistributionResponse, ElectricalPanel } from '../types'
import { buildCompanyLayerView, buildCompanyNetwork, type CompanySedeInput } from '../lib/network-company'
import { COMPANY_DIAGRAM_LABELS } from '../lib/network-diagram-labels'
import { NetworkMapDiagram } from './network-map-diagram'

function sede(id: number, name: string, panels: Array<{ id: number; name: string; kwh: number }>): CompanySedeInput {
  return {
    id,
    name,
    panels: panels.map((p) => ({
      panel: { id: p.id, name: p.name, is_active: true, type: 'trifasico', threads: 4 } as ElectricalPanel,
      isError: false,
      data: {
        headquarter_id: id,
        electrical_panel_id: p.id,
        electrical_panel_name: p.name,
        main_consumption_kwh: p.kwh,
        total_measurement_points: 0,
        date_range: { type: 'custom', start_date: '2026-12-03', end_date: '2026-12-03' },
        results: [],
      } satisfies ConsumptionDistributionResponse,
    })),
  }
}

describe('NetworkMapDiagram con todas las sedes', () => {
  it('dibuja la empresa arriba, una columna por sede y sus tableros debajo', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const company = buildCompanyNetwork([
      sede(1, 'SITE Barranco', [
        { id: 10, name: 'TG-1', kwh: 600 },
        { id: 11, name: 'TD-Aire', kwh: 200 },
      ]),
      sede(2, 'Agencia Barranco', [{ id: 20, name: 'TG-N', kwh: 45.57 }]),
    ])
    const view = buildCompanyLayerView('consumo', company, { bySede: new Map(), failed: new Set(), isLoading: false })

    render(
      <NetworkMapDiagram
        sedeName="Scotiabank"
        periodShortLabel="Hoy"
        model={company.model}
        view={view}
        selection={{ kind: 'none' }}
        compareMode={false}
        compareColors={new Map()}
        canAddCompare={false}
        onSelect={onSelect}
        onToggleCompare={vi.fn()}
        onClearSelection={vi.fn()}
        labels={COMPANY_DIAGRAM_LABELS}
      />
    )

    expect(screen.getByRole('group', { name: 'Red eléctrica de todas las sedes de Scotiabank' })).toBeInTheDocument()
    expect(screen.getByText('Empresa · Hoy')).toBeInTheDocument()
    expect(screen.getByText('Sede · 2 tableros')).toBeInTheDocument()

    // Arriba: la comparación de las sedes; una columna: su sede; una fila: su tablero
    await user.click(screen.getByRole('button', { name: /^Empresa Scotiabank/ }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'sede' })
    await user.click(screen.getByRole('button', { name: /^Sede SITE Barranco/ }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'panel', panelId: 1 })
    await user.click(screen.getByRole('button', { name: /^Tablero TG-1: 600 kWh, 75.0% de la sede/ }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'point', panelId: 1, pointKey: 'point-1-10' })
  })
})
