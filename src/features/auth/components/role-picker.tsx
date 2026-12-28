import { useId } from 'react'
import { useRouter } from '@tanstack/react-router'
import { ArrowRight, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useRole, type Role } from '@/features/auth/hooks/use-role'
import { ROLE_META, ROLE_ORDER, getLandingUrlForRole, isRoleAvailable } from '@/features/auth/lib/roles'
import { DashboardShell } from '@/features/dashboard/components/shell'
import { RoleIllustration } from './role-illustrations'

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
  // Perfil bloqueado: todo el texto de la tarjeta va en el mismo gris.
  const tone = (color: string) => (available ? color : 'text-[#666e75]')

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!available}
      aria-label={available ? `Usar ${meta.label}` : `${meta.label} no disponible en esta cuenta`}
      aria-describedby={descriptionId}
      className={cn(
        // Fondo siempre blanco. Sin borde, como en diseño: el contorno del hover va con `ring`.
        'group relative mx-auto flex w-full max-w-[420px] flex-col overflow-hidden rounded-2xl bg-white text-left shadow-[0_2px_10px_rgba(27,29,33,0.06)]',
        'transition-[transform,box-shadow] duration-300 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F2F2F2]',
        available
          ? 'hover:-translate-y-1 hover:shadow-[0_18px_40px_-18px_rgba(0,183,202,0.45)] hover:ring-1 hover:ring-primary/40 motion-reduce:hover:translate-y-0'
          : 'cursor-not-allowed'
      )}
      // La animación de entrada termina en opacidad 1: lo bloqueado se atenúa por dentro.
      style={{ animation: `slide-up-fade 0.6s ease-out ${0.1 + index * 0.1}s both` }}
    >
      {/* El avatar junto a la pantalla a la que entra; bloqueado, quieto, en gris y al 55 % */}
      <RoleIllustration
        role={role}
        live={available}
        className={cn('border-b border-[#e4e8ea]', !available && 'opacity-[0.55] grayscale')}
      />

      <span className="flex flex-1 flex-col gap-3 p-[22px]">
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <span
            className={cn(
              'text-[11px] font-semibold uppercase leading-[normal] tracking-[1.2px]',
              tone('text-[#007380]')
            )}
          >
            {meta.eyebrow}
          </span>
          {current && (
            // Margen negativo: la etiqueta no agranda la fila (las dos tarjetas quedan alineadas).
            <span className="-my-[3px] rounded-full border border-primary/30 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#007380] shadow-soft">
              Perfil actual
            </span>
          )}
        </span>
        <span className="flex items-baseline gap-2.5">
          <span className={cn('text-2xl font-bold leading-[1.2]', tone('text-[#1b1d21]'))}>{meta.label}</span>
          <span className={cn('text-base font-medium leading-[normal]', tone('text-[#1b1d21]'))}>{meta.tagline}</span>
        </span>
        <span id={descriptionId} className={cn('block flex-1 text-sm leading-[1.6]', tone('text-[#4a5560]'))}>
          {meta.description}
        </span>
        <span className="flex flex-wrap gap-1.5">
          {meta.highlights.map((item) => (
            <span
              key={item}
              className={cn(
                'rounded-[20px] border border-[#dbe5d8] bg-[#f8faf5] px-[11px] py-1 text-[12px] font-medium',
                tone('text-[#3a444d]')
              )}
            >
              {item}
            </span>
          ))}
        </span>

        {/* box-content: los 44 px de alto mínimo son sin contar el borde ni el espacio de arriba, como en diseño */}
        <span className="box-content flex min-h-[44px] items-center gap-3 border-t border-[#e4e8ea] pt-4">
          <span
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]',
              available ? 'bg-[#e0f6f8] text-[#007380]' : 'bg-[#eff1f2] text-[#666e75]'
            )}
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={cn('text-[14px] font-semibold', tone('text-[#1b1d21]'))}>
              {available ? `Usar ${meta.label}` : 'No disponible en esta cuenta'}
            </span>
            {available && <span className="text-[12px] text-[#56616b]">{meta.destination}</span>}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#c9d1d5] transition-colors duration-300',
              available
                ? 'text-[#1b1d21] group-hover:border-primary group-hover:bg-primary group-hover:text-white'
                : 'text-[#666e75]'
            )}
          >
            {available ? (
              <ArrowRight className="h-[17px] w-[17px] transition-transform duration-300 group-hover:translate-x-0.5" />
            ) : (
              <Lock className="h-[17px] w-[17px]" />
            )}
          </span>
        </span>
      </span>
    </button>
  )
}

/**
 * Elección de perfil tras el login: dos tarjetas, Mira (gerencia) y Kai
 * (especialista técnico), sobre la misma cuenta, dentro del marco de la
 * plataforma (el mismo encabezado). El perfil se guarda en el navegador y se
 * puede cambiar en el encabezado.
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
      <div className="mx-auto flex min-h-full w-full max-w-[864px] flex-col justify-center py-2 lg:py-4">
        <header
          className="mx-auto mb-8 flex max-w-[520px] flex-col items-center gap-3 text-center"
          style={{ animation: 'slide-up-fade 0.6s ease-out both' }}
        >
          <p className="font-mono text-[11px] font-medium uppercase leading-[normal] tracking-[2px] text-[#007380]">
            Perfil de uso
          </p>
          <h1 className="text-balance text-[28px] font-bold leading-[1.2] tracking-[-0.8px] text-[#1b1d21] md:text-[33px]">
            ¿Usas Mira o usas Kai?
          </h1>
          <p className="text-sm leading-[1.6] text-[#4a5560]">
            {firstName && <span className="font-semibold text-[#1b1d21]">Hola, {firstName}. </span>}
            Es la misma cuenta con dos perfiles: elige con cuál entrar. Puedes cambiarlo cuando quieras desde el
            encabezado.
          </p>
        </header>

        {/* En celular, una tarjeta debajo de la otra */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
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
