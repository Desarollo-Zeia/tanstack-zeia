import { createFileRoute } from '@tanstack/react-router'
import { requireEnergySession } from '@/features/auth/lib/session-redirect'

// Ruta padre de las pantallas de agua (/energia/water/dashboard/*): la misma sesión que energía.
// Sin ella va al login, que vuelve a la misma dirección con sus filtros.
export const Route = createFileRoute('/energia/water/dashboard')({
  beforeLoad: requireEnergySession,
})
