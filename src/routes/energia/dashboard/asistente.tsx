import { createFileRoute } from '@tanstack/react-router'
import { AsistentePage } from '@/features/asistente/pages/asistente-page'

export const Route = createFileRoute('/energia/dashboard/asistente')({
  component: AsistentePage,
})
