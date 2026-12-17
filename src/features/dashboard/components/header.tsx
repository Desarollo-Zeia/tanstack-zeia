import { LogOut } from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useRouter } from '@tanstack/react-router'
import { resetEnergyAnalytics } from '@/lib/analytics'
import { ResourceSwitcher } from './resource-switcher'
import { RoleSwitcher } from './role-switcher'


interface DashboardHeaderProps {
  /** `false` en pantallas que no cambian de recurso (Dashboard General). */
  showResourceSwitcher?: boolean
  /** `false` en la elección de perfil: ahí el perfil se elige en la página. */
  showRoleSwitcher?: boolean
}

export function DashboardHeader({ showResourceSwitcher = true, showRoleSwitcher = true }: DashboardHeaderProps) {
  const { logout } = useAuth()
  const router = useRouter()

  const handleLogout = () => {
    resetEnergyAnalytics()
    logout()
    router.navigate({ to: '/energia/login' })
  }

  return (
    <header className="h-16 bg-[#F2F2F2] border-b border-border flex items-center justify-between px-6 shrink-0">
      {/* Left Section */}
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2.5">
          <img
            src="/images/zeia-logo-first.png"
            alt="ZEIA"
            className="h-8 w-auto object-contain"
          />
        </div>
        {showResourceSwitcher && (
          <>
            <div className="h-6 w-px bg-border" />
            <ResourceSwitcher />
          </>
        )}
      </div>

      {/* Right Section */}
      <div className="flex items-center gap-2">
        {showRoleSwitcher && <RoleSwitcher />}
        {/* Theme Toggle */}
        {/* <button
          onClick={toggleTheme}
          className="w-9 h-9 flex items-center justify-center rounded-lg text-text-muted hover:text-text-primary hover:bg-secondary transition-all"
          title={theme === 'light' ? 'Modo oscuro' : 'Modo claro'}
        >
          {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button> */}

        {/* Logout */}
        <button
          onClick={handleLogout}
          className="h-9 px-3 flex items-center gap-2 rounded-lg bg-black text-white hover:bg-gray-800 transition-all"
          title="Cerrar sesión"
        >
          <LogOut className="w-4 h-4" />
          <span className="text-sm font-medium">Cerrar Sesión</span>
        </button>
      </div>
    </header>
  )
}
