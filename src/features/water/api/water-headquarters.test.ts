import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchWaterHeadquarters } from './water-headquarters'
import * as apiClient from '@/lib/api-client'

describe('fetchWaterHeadquarters', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('calls apiFetch with the water headquarters path', async () => {
    const apiFetchSpy = vi.spyOn(apiClient, 'apiFetch').mockResolvedValue({
      count: 1,
      results: [],
    })

    await fetchWaterHeadquarters()

    expect(apiFetchSpy).toHaveBeenCalledWith('/user/water-headquarters/')
  })

  it('keeps the department of each sede, null when it has none', async () => {
    vi.spyOn(apiClient, 'apiFetch').mockResolvedValue({
      count: 2,
      results: [
        {
          id: 199,
          name: 'Sede Central',
          is_active: true,
          department: { id: 15, name: 'Lima' },
          water_pipes: [
            { id: 1, name: 'Tubería principal', is_active: true, is_main: true },
            { id: 2, name: 'Tubería secundaria', is_active: true, is_main: false },
          ],
        },
        { id: 200, name: 'Sede Arequipa', is_active: true, department: null, water_pipes: [] },
      ],
    })

    const result = await fetchWaterHeadquarters()

    expect(result.results[0].department).toEqual({ id: 15, name: 'Lima' })
    expect(result.results[1].department).toBeNull()
  })
})
