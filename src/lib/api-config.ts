const trimTrailingSlash = (url: string): string => url.replace(/\/+$/, '')

const DEFAULT_ENERGY_API_BASE_URL = 'https://api.energy.zeia.com.pe/api/v1'
const DEFAULT_OCUPACIONAL_API_BASE_URL = 'https://api.zeia.com.pe'

export const ENERGY_API_BASE_URL = trimTrailingSlash(
  import.meta.env.VITE_ENERGY_API_URL ?? DEFAULT_ENERGY_API_BASE_URL
)

export const ENERGY_API_ORIGIN = ENERGY_API_BASE_URL.replace(/\/api\/v1$/, '')

export const OCUPACIONAL_API_BASE_URL = trimTrailingSlash(
  import.meta.env.VITE_OCUPACIONAL_API_URL ?? DEFAULT_OCUPACIONAL_API_BASE_URL
)
