import { useState, type ReactNode } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import { Box, ChevronLeft, ChevronRight, LayoutDashboard, Network, Sparkles, Zap } from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useResource } from '@/features/auth/hooks/use-resource'
import { useRole } from '@/features/auth/hooks/use-role'
import { useBuildingSedes } from '@/features/building-3d/hooks/use-building-sedes'
import {
  ASSISTANT_URL,
  BUILDING_3D_URL,
  ENERGY_HOME_URL,
  GENERAL_DASHBOARD_URL,
  getResourceModuleUrls,
  hasGeneralDashboard,
  normalizeModuleUrl,
} from '@/features/auth/lib/modules'
import { cn } from '@/lib/utils'

export function DashboardSidebar() {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <aside
      className={cn(
        'flex flex-col bg-card border-r border-border shrink-0 transition-all duration-300',
        collapsed ? 'w-16' : 'w-64'
      )}
    >
      {/* Header: Company name + chevron */}
      <div className="h-16 border-b border-border shrink-0 flex items-center px-4 relative">
        <span className={cn(
            'absolute left-1/2 -translate-x-1/2 font-semibold text-text-primary text-sm tracking-tight',
            collapsed && 'hidden'
          )}>
          ZEIA Energy
        </span>
        <button
          className={cn(
            'w-8 h-8 flex items-center justify-center rounded-lg text-text-muted hover:text-text-primary hover:bg-secondary transition-all',
            !collapsed && 'ml-auto',
            collapsed && 'mx-auto'
          )}
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" fill='none'/>}
        </button>
      </div>

      {/* Navigation */}
      <SidebarNav collapsed={collapsed} className="flex-1 overflow-y-auto py-3 px-2" />
    </aside>
  )
}

interface SidebarNavProps {
  collapsed?: boolean
  className?: string
  /** Se llama al elegir un enlace (p. ej. para cerrar el menú «Módulos»). */
  onNavigate?: () => void
}

/**
 * Enlaces de los módulos del recurso activo (`energy_modules` / `water_modules`).
 * Los usan el sidebar y el menú «Módulos» de las pantallas sin sidebar.
 */
export function SidebarNav({ collapsed = false, className, onNavigate }: SidebarNavProps) {
  const { user } = useAuth()
  const { resource } = useResource()
  const { role } = useRole()
  const currentPath = useRouterState({ select: (state) => state.location.pathname })

  const modules =
    resource === 'water'
      ? (user?.water_modules ?? [])
      : (user?.energy_modules ?? [])

  // El Mapa de Red es el inicio de energía. Mientras el backend no lo envíe en
  // energy_modules se agrega aquí; si ya viene, no se duplica.
  const showMapLink = resource === 'energy' && !getResourceModuleUrls(user, 'energy').includes(ENERGY_HOME_URL)
  // El Dashboard General (cuánto se gasta en luz y agua) va primero, para todos los que tienen
  // sus datos (`hasGeneralDashboard`), con uno o con los dos recursos. Tampoco viene del backend;
  // si algún día llega en los módulos, no se duplica.
  const showGeneralLink =
    hasGeneralDashboard(user) && !getResourceModuleUrls(user, resource).includes(GENERAL_DASHBOARD_URL)
  // Asistente IA: el backend aún no envía el módulo `asistente_ia`; si llega, no se duplica.
  const showAssistantLink =
    resource === 'energy' && !getResourceModuleUrls(user, 'energy').includes(ASSISTANT_URL)
  // Edificio 3D (piloto): solo si alguna sede del usuario tiene su edificio cargado. Si el backend
  // algún día lo manda en los módulos, no se duplica.
  const { sedes: buildingSedes } = useBuildingSedes(resource === 'energy')
  const showBuildingLink =
    resource === 'energy' && buildingSedes.length > 0 && !getResourceModuleUrls(user, 'energy').includes(BUILDING_3D_URL)

  const generalLink = showGeneralLink ? (
    <div className="mb-1">
      <SidebarLink
        href={GENERAL_DASHBOARD_URL}
        icon=""
        iconNode={<LayoutDashboard className="w-5 h-5 shrink-0" />}
        label="Dashboard general"
        collapsed={collapsed}
        active={currentPath === GENERAL_DASHBOARD_URL}
        onNavigate={onNavigate}
      />
    </div>
  ) : null
  const mapLink = showMapLink ? (
    <div className="mb-1">
      <SidebarLink
        href={ENERGY_HOME_URL}
        icon=""
        iconNode={<Network className="w-5 h-5 shrink-0" />}
        label="Mapa de Red"
        collapsed={collapsed}
        active={currentPath === ENERGY_HOME_URL}
        onNavigate={onNavigate}
      />
    </div>
  ) : null
  // El especialista ve primero el Mapa de Red; gerencia, el Dashboard general.
  const mapFirst = role === 'especialista'

  return (
    <nav className={className}>
      {mapFirst ? (
        <>
          {mapLink}
          {generalLink}
        </>
      ) : (
        <>
          {generalLink}
          {mapLink}
        </>
      )}
      {showBuildingLink && (
        <div className="mb-1">
          <SidebarLink
            href={BUILDING_3D_URL}
            icon=""
            iconNode={<Box className="w-5 h-5 shrink-0" />}
            label="Edificio 3D"
            collapsed={collapsed}
            active={currentPath === BUILDING_3D_URL}
            onNavigate={onNavigate}
          />
        </div>
      )}
      {showAssistantLink && (
        <div className="mb-1">
          <SidebarLink
            href={ASSISTANT_URL}
            icon=""
            iconNode={<Sparkles className="w-5 h-5 shrink-0" />}
            label="Asistente IA"
            collapsed={collapsed}
            active={currentPath === ASSISTANT_URL}
            onNavigate={onNavigate}
          />
        </div>
      )}
      {modules.length === 0 && !collapsed && (
        <div className="px-3 py-4 text-center">
          <p className="text-xs text-text-muted">Cargando módulos...</p>
        </div>
      )}
      {modules.map((module, moduleIndex) => {
        const moduleUrl = normalizeModuleUrl(module.url)
        return (
          <div key={moduleIndex} className="mb-1">
            {/* Module header */}
            {moduleUrl ? (
              <SidebarLink
                href={moduleUrl}
                icon={module.icon}
                label={module.name}
                collapsed={collapsed}
                active={currentPath === moduleUrl}
                onNavigate={onNavigate}
              />
            ) : !collapsed && (
              <div className="px-3 py-2 mt-4 mb-1">
                <span className="label-executive">{module.name}</span>
              </div>
            )}

            {/* Children */}
            {module.children?.map((child, childIndex) => {
              const childUrl = normalizeModuleUrl(child.url)
              return (
                <SidebarLink
                  key={childIndex}
                  href={childUrl ?? '#'}
                  icon={child.icon}
                  label={child.name}
                  collapsed={collapsed}
                  active={currentPath === childUrl}
                  indent={!moduleUrl && !collapsed}
                  onNavigate={onNavigate}
                />
              )
            })}
          </div>
        )
      })}
    </nav>
  )
}

interface SidebarLinkProps {
  href: string
  icon: string
  /** Ícono propio para enlaces que no vienen del backend (sin SVG en base64). */
  iconNode?: ReactNode
  label: string
  collapsed: boolean
  active: boolean
  indent?: boolean
  onNavigate?: () => void
}

function SidebarLink({ href, icon, iconNode, label, collapsed, active, indent, onNavigate }: SidebarLinkProps) {
  const isBase64Svg = icon.startsWith('data:image/svg+xml;base64,')
  const svgContent = isBase64Svg
    ? atob(icon.replace('data:image/svg+xml;base64,', ''))
    : null

  return (
    <Link
      to={href}
      onClick={(e) => {
        if (active) {
          e.preventDefault()
        }
        onNavigate?.()
      }}
      className={cn(
        'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-200 relative group',
        active
          ? 'bg-primary/10 text-primary font-semibold'
          : 'text-text-secondary hover:text-text-primary hover:bg-secondary',
        collapsed && 'justify-center px-2',
        indent && !collapsed && 'ml-4'
      )}
      title={collapsed ? label : undefined}
    >
      {/* Active indicator */}
      {active && (
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-primary rounded-r-full" />
      )}

      {/* Icon */}
      {iconNode ?? (svgContent ? (
        <span
          className="shrink-0 w-5 h-5 flex items-center justify-center"
          dangerouslySetInnerHTML={{
            __html: svgContent
              .replace(/fill="[^"]*"/g, 'fill="none"')
              .replace(/stroke="[^"]*"/g, `stroke="currentColor"`),
          }}
        />
      ) : (
        <Zap className="w-5 h-5 shrink-0" />
      ))}
      
      {!collapsed && <span className="font-medium truncate">{label}</span>}
    </Link>
  )
}
