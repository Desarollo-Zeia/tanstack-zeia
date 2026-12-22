import { createFileRoute } from '@tanstack/react-router'
import { requireEnergySession } from '@/features/auth/lib/session-redirect'

// Ruta padre de todas las pantallas de /energia/dashboard/*. Sin componente (dibuja su
// <Outlet />): cada página sigue poniendo su DashboardShell. Solo revisa la sesión; sin ella
// va al login, que vuelve a la misma dirección con sus filtros (p. ej. «Revisar alerta» del correo).
export const Route = createFileRoute('/energia/dashboard')({
  beforeLoad: requireEnergySession,
})
