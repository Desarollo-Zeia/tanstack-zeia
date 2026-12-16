import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ToolbarSegmented } from '@/features/dashboard/components/network-map-ui'
import { cn } from '@/lib/utils'
import type { Resource } from '../types'
import { useServiceChoice } from '../hooks/use-service-choice'
import { SectionCard } from './year-ui'

export interface ServiceOption {
  key: Resource
  label: string
  icon: LucideIcon
  color: string
}

interface ServiceSectionProps<S extends ServiceOption> {
  services: S[]
  /** El servicio que se ve mientras no se elija otro: el recurso del header. */
  preferred: Resource
  title: (service: S) => ReactNode
  description?: (service: S) => ReactNode
  children: (service: S) => ReactNode
  className?: string
}

/**
 * Tarjeta con su propio selector «Luz | Agua» arriba a la derecha, como en el diseño
 * (el TOP, la distribución del año y los hallazgos). Con un solo servicio no hay
 * selector.
 */
export function ServiceSection<S extends ServiceOption>({
  services,
  preferred,
  title,
  description,
  children,
  className,
}: ServiceSectionProps<S>) {
  const [activeKey, setActiveKey] = useServiceChoice(
    services.map((s) => s.key),
    preferred
  )
  const active = services.find((s) => s.key === activeKey) ?? services[0]
  if (!active) return null

  return (
    <SectionCard
      title={title(active)}
      description={description?.(active)}
      className={cn('flex flex-col', className)}
      actions={
        services.length > 1 ? (
          <ToolbarSegmented
            label="Servicio"
            options={services.map((s) => ({ value: s.key, label: s.label, icon: s.icon }))}
            value={active.key}
            onChange={setActiveKey}
          />
        ) : undefined
      }
    >
      {children(active)}
    </SectionCard>
  )
}
