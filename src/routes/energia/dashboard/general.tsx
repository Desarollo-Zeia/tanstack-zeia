import { createFileRoute } from '@tanstack/react-router'
import { GeneralDashboardPage } from '@/features/consumption-yearly/pages/general-dashboard'
import { parseGeneralSearch, type GeneralSearch } from '@/features/consumption-yearly/lib/yearly-search'

// Dashboard General: las sedes, luz y agua juntos. No viene en energy_modules ni en
// water_modules: el sidebar agrega el enlace si el usuario tiene los dos recursos.
export const Route = createFileRoute('/energia/dashboard/general')({
  component: GeneralDashboard,
  validateSearch: (search: Record<string, unknown>): GeneralSearch => parseGeneralSearch(search),
})

function GeneralDashboard() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <GeneralDashboardPage
      search={search}
      onSearchChange={(patch) => navigate({ search: (prev) => ({ ...prev, ...patch }) })}
    />
  )
}
