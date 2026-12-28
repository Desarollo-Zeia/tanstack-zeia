import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useConsumptionYearly } from './use-consumption-yearly'
import * as api from '../api/consumption-yearly'
import { buildResponse } from '../fixtures'

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
}

const year2026 = { year: 2026, months: { 9: { consumption: 100, amount: 50 } } }

describe('useConsumptionYearly', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('con una sede pide el histórico de esa sede, sin averiguar la empresa', async () => {
    const spy = vi
      .spyOn(api, 'fetchConsumptionYearly')
      .mockResolvedValue(buildResponse({ headquarterIds: [67], years: [year2026] }))

    const { result } = renderHook(() => useConsumptionYearly('energy', { sedeIds: [67], probeSedeId: 67 }), {
      wrapper: wrapper(),
    })

    await waitFor(() => expect(result.current.data?.headquarter_ids).toEqual([67]))
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith('energy', { kind: 'headquarter', headquarterId: 67 })
  })

  it('con varias sedes usa el enterprise_id de una sede y luego pide la empresa con la lista', async () => {
    const spy = vi.spyOn(api, 'fetchConsumptionYearly').mockImplementation(async (_resource, scope) =>
      scope.kind === 'headquarter'
        ? buildResponse({ headquarterIds: [scope.headquarterId], years: [], enterpriseId: 3 })
        : buildResponse({ headquarterIds: scope.headquarterIds ?? [], years: [year2026], enterpriseId: 3, resource: 'water' })
    )

    const { result } = renderHook(() => useConsumptionYearly('water', { sedeIds: [199, 200], probeSedeId: 199 }), {
      wrapper: wrapper(),
    })

    await waitFor(() => expect(result.current.data?.headquarter_ids).toEqual([199, 200]))
    expect(spy).toHaveBeenNthCalledWith(1, 'water', { kind: 'headquarter', headquarterId: 199 }, { year: new Date().getFullYear() })
    expect(spy).toHaveBeenNthCalledWith(2, 'water', { kind: 'enterprise', enterpriseId: 3, headquarterIds: [199, 200] })
    expect(result.current.isLoading).toBe(false)
  })

  it('sin sedes no pide nada', () => {
    const spy = vi.spyOn(api, 'fetchConsumptionYearly')
    const { result } = renderHook(() => useConsumptionYearly('energy', { sedeIds: [], probeSedeId: 67 }), {
      wrapper: wrapper(),
    })
    expect(spy).not.toHaveBeenCalled()
    expect(result.current.isLoading).toBe(false)
    expect(result.current.data).toBeUndefined()
  })

  it('en Año Toronto pasa yearType=fiscal en la sede y en la empresa', async () => {
    const spy = vi.spyOn(api, 'fetchConsumptionYearly').mockImplementation(async (_resource, scope) =>
      scope.kind === 'headquarter'
        ? buildResponse({ headquarterIds: [scope.headquarterId], years: [], enterpriseId: 3, yearType: 'fiscal' })
        : buildResponse({ headquarterIds: scope.headquarterIds ?? [], years: [year2026], enterpriseId: 3, yearType: 'fiscal' })
    )

    const { result } = renderHook(
      () => useConsumptionYearly('energy', { sedeIds: [67, 68], probeSedeId: 67, yearType: 'fiscal' }),
      { wrapper: wrapper() }
    )

    await waitFor(() => expect(result.current.data?.headquarter_ids).toEqual([67, 68]))
    expect(spy).toHaveBeenNthCalledWith(
      1,
      'energy',
      { kind: 'headquarter', headquarterId: 67 },
      { year: new Date().getFullYear(), yearType: 'fiscal' }
    )
    expect(spy).toHaveBeenNthCalledWith(
      2,
      'energy',
      { kind: 'enterprise', enterpriseId: 3, headquarterIds: [67, 68] },
      { yearType: 'fiscal' }
    )
  })

  it('informa el error si falla el pedido', async () => {
    vi.spyOn(api, 'fetchConsumptionYearly').mockRejectedValue(new Error('403'))
    const { result } = renderHook(() => useConsumptionYearly('energy', { sedeIds: [67, 68], probeSedeId: 67 }), {
      wrapper: wrapper(),
    })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.isLoading).toBe(false)
  })
})
