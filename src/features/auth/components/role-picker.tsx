import { useId } from 'react'
import { useRouter } from '@tanstack/react-router'
import { ArrowRight, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useRole, type Role } from '@/features/auth/hooks/use-role'
import { ROLE_META, ROLE_ORDER, getLandingUrlForRole, isRoleAvailable } from '@/features/auth/lib/roles'
import { DashboardShell } from '@/features/dashboard/components/shell'
import { RoleIllustration } from './role-illustrations'

/** Cuadrícula tenue del fondo de la ilustración, la misma de la cabecera del Dashboard general. */
const GRID_BACKGROUND = {
  backgroundImage:
    'linear-gradient(rgba(28,28,30,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(28,28,30,0.035) 1px, transparent 1px)',
  backgroundSize: '22px 22px',
}

function RoleCard({
  role,
  index,
  available,
  current,
  onSelect,
}: {
  role: Role
  index: number
  available: boolean
  current: boolean
  onSelect: () => void
}) {
  const meta = ROLE_META[role]
  const Icon = meta.icon
  const descriptionId = useId()

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!available}
      aria-label={available ? `Entrar como ${meta.label}` : `${meta.label} no disponible en esta cuenta`}
      aria-describedby={descriptionId}
      className={cn(
        'group relative flex w-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card text-left shadow-soft',
        'transition-[transform,box-shadow,border-color] duration-300 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F2F2F2]',
        available
          ? 'hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_18px_40px_-18px_rgba(0,183,202,0.45)] motion-reduce:hover:translate-y-0'
          : 'cursor-not-allowed'
      )}
      // La animación de entrada termina en opacidad 1: lo no disponible se atenúa por dentro.
      style={{ animation: `slide-up-fade 0.6s ease-out ${0.1 + index * 0.1}s both` }}
    >
      {/* La persona del perfil delante de la pantalla a la que entra */}
      <span
        className={cn('relative block border-b border-border/70 bg-[#F5F5F0]', !available && 'opacity-60 grayscale')}
        style={GRID_BACKGROUND}
      >
        <RoleIllustration role={role} className="block h-auto w-full" />
        {current && (
          <span className="absolute left-4 top-4 rounded-full border border-primary/30 bg-card px-2.5 py-1 text-[11px] font-semibold text-primary shadow-soft">
            Perfil actual
          </span>
        )}
      </span>

      <span className={cn('flex flex-1 flex-col px-6 pb-5 pt-5', !available && 'opacity-60')}>
        <span className="label-executive">{meta.eyebrow}</span>
        <span className="mt-1 text-2xl font-bold tracking-tight text-foreground">{meta.label}</span>
        <span id={descriptionId} className="mt-1.5 block text-sm leading-relaxed text-text-secondary">
          {meta.description}
        </span>
        <span className="mb-5 mt-4 flex flex-wrap gap-1.5">
          {meta.highlights.map((item) => (
            <span
              key={item}
              className="rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-text-secondary"
            >
              {item}
            </span>
          ))}
        </span>

        <span className="mt-auto flex items-center justify-between gap-4 border-t border-border/70 pt-4">
          <span className="flex min-w-0 items-center gap-3">
            <span
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                available ? 'bg-primary/10 text-primary' : 'bg-black/[0.05] text-text-muted'
              )}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">
                {available ? `Entrar como ${meta.label}` : 'No disponible en esta cuenta'}
              </span>
              {available && <span className="block text-xs text-text-muted">{meta.destination}</span>}
            </span>
          </span>
          <span
            aria-hidden="true"
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border text-text-secondary transition-colors duration-300',
              available && 'group-hover:border-primary group-hover:bg-primary group-hover:text-white'
            )}
          >
            {available ? (
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
          </span>
        </span>
      </span>
    </button>
  )
}

/**
 * Elección de perfil tras el login: dos tarjetas, gerencia y especialista, sobre
 * la misma cuenta, dentro del marco de la plataforma (el mismo encabezado). El
 * perfil se guarda en el navegador y se puede cambiar en el encabezado.
 */
export function RolePicker() {
  const router = useRouter()
  const { user } = useAuth()
  const { role: currentRole, setRole } = useRole()

  if (!user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F2F2F2] px-6">
        <div className="text-center">
          <img src="/images/zeia-logo-first.png" alt="ZEIA" className="mx-auto mb-5 h-12 object-contain" />
          <p className="mb-5 text-sm text-text-secondary">Inicia sesión para elegir tu perfil.</p>
          <button
            type="button"
            onClick={() => router.navigate({ to: '/energia/login' })}
            className="btn-executive-primary"
          >
            Ir al inicio de sesión
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    )
  }

  const choose = (role: Role) => {
    if (!isRoleAvailable(user, role)) return
    setRole(role)
    router.navigate({ to: getLandingUrlForRole(user, role) })
  }

  const firstName = user.first_name?.trim()

  return (
    <DashboardShell showSidebar={false} showResourceSwitcher={false} showRoleSwitcher={false}>
      <div className="mx-auto flex min-h-full w-full max-w-[940px] flex-col justify-center py-2 lg:py-4">
        <header className="mb-8 text-center" style={{ animation: 'slide-up-fade 0.6s ease-out both' }}>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">Perfil de uso</p>
          <h1 className="mt-2 text-[28px] font-bold leading-tight tracking-tight text-foreground md:text-[36px]">
            ¿Cómo vas a usar la plataforma?
          </h1>
          <p className="mx-auto mt-3 max-w-[560px] text-[15px] leading-relaxed text-text-secondary">
            {firstName && <span className="font-semibold text-foreground">Hola, {firstName}. </span>}
            Es la misma cuenta con dos perfiles: elige con cuál entrar. Puedes cambiarlo cuando quieras desde el
            encabezado.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:gap-6">
          {ROLE_ORDER.map((role, index) => (
            <RoleCard
              key={role}
              role={role}
              index={index}
              available={isRoleAvailable(user, role)}
              current={currentRole === role}
              onSelect={() => choose(role)}
            />
          ))}
        </div>
      </div>
    </DashboardShell>
  )
}
