import { apiFetch } from '@/lib/api-client'
import { demoAlias } from '@/lib/demo-anonymize'
import type { WaterHeadquartersResponse } from '../types'

export async function fetchWaterHeadquarters(): Promise<WaterHeadquartersResponse> {
  const data = await apiFetch<WaterHeadquartersResponse>('/user/water-headquarters/')
  return {
    ...data,
    results: data.results.map((hq) => ({ ...hq, original_name: hq.name, name: demoAlias(hq.name) })),
  }
}
