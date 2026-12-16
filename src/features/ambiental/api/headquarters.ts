import { apiOcupacionalFetch } from '@/lib/ocupacional-api-client'
import { demoAlias } from '@/lib/demo-anonymize'
import type { HeadquartersResponse } from '../types'

export async function fetchOcupacionalHeadquarters(): Promise<HeadquartersResponse> {
  const data = await apiOcupacionalFetch<HeadquartersResponse>(
    '/enterprise/api/enterprise/basic/headquearter-list/'
  )
  return {
    ...data,
    results: data.results.map((hq) => ({ ...hq, name: demoAlias(hq.name) })),
  }
}
