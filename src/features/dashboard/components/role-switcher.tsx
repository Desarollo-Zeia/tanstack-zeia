import { useRouter } from '@tanstack/react-router'
import { Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useRole, type Role } from '@/features/auth/hooks/use-role'
import { RoleAvatar } from '@/features/auth/components/role-avatar'
import { ROLE_META, ROLE_ORDER, getLandingUrlForRole, isRoleAvailable } from '@/features/auth/lib/roles'

/**
 * Cambio de perfil en el encabezado: Mira (gerencia) o Kai (especialista), con
 * su avatar mini, sobre la misma cuenta. Al cambiar, lleva al inicio del perfil
 * elegido. El perfil activo va sobre blanco, como en las tarjetas: sobre el
 * celeste de la plataforma no se vería el borde celeste de Mira. Los avatares
 * miran al cursor y hacen su gesto con el hover del botón (`group`).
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
              'group flex h-8 items-center gap-1.5 rounded-md pl-0.5 pr-3 text-xs font-semibold transition-all duration-200',
              active
                ? 'bg-white text-foreground shadow-glow ring-1 ring-primary/40'
                : 'text-text-muted hover:bg-accent hover:text-text-primary',
              !available && 'cursor-not-allowed hover:bg-transparent hover:text-text-muted'
            )}
          >
            {/* Bloqueado: avatar quieto, en gris y al 55 %, con candado */}
            <RoleAvatar
              role={option}
              mini
              live={available}
              className={cn('h-7 w-7 shrink-0', !available && 'opacity-[0.55] grayscale')}
            />
            <span>{meta.label}</span>
            {!available && <Lock className="h-3 w-3" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}
