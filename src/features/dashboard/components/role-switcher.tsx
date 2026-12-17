import { useRouter } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useRole, type Role } from '@/features/auth/hooks/use-role'
import { ROLE_META, ROLE_ORDER, getLandingUrlForRole, isRoleAvailable } from '@/features/auth/lib/roles'

/**
 * Cambio de perfil en el encabezado: gerencia o especialista, sobre la misma
 * cuenta. Al cambiar, lleva al inicio del perfil elegido.
 */
export function RoleSwitcher() {
  const { role, setRole } = useRole()
  const { user } = useAuth()
  const router = useRouter()

  if (!role || !user) return null

  const handleSelect = (next: Role) => {
    if (next === role || !isRoleAvailable(user, next)) return
    setRole(next)
    router.navigate({ to: getLandingUrlForRole(user, next) })
  }

  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-secondary p-0.5"
      role="group"
      aria-label="Cambiar perfil"
    >
      {ROLE_ORDER.map((option) => {
        const meta = ROLE_META[option]
        const Icon = meta.icon
        const active = role === option
        const available = isRoleAvailable(user, option)
        return (
          <button
            key={option}
            type="button"
            onClick={() => handleSelect(option)}
            disabled={!available}
            aria-pressed={active}
            title={
              available
                ? `${meta.label} · ${meta.eyebrow}`
                : `${meta.label} no disponible en esta cuenta`
            }
            className={cn(
              'flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-all duration-200',
              active
                ? 'bg-primary text-primary-foreground shadow-glow'
                : 'text-text-muted hover:bg-accent hover:text-text-primary',
              !available && 'cursor-not-allowed opacity-40 hover:bg-transparent hover:text-text-muted'
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{meta.label}</span>
          </button>
        )
      })}
    </div>
  )
}
