import { useId, type ReactNode } from 'react'
import { Building2, CalendarDays, MapPin } from 'lucide-react'
import { ZeiaSelect } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { YearlySede } from '../types'
import type { LocationOption } from '../lib/yearly-sedes'
import { yearLabel, type CalendarConfig } from '../lib/year-compare'

/** Valor de «todas» en los selectores (la URL no lleva parámetro). */
const ALL = 'todas'
/** El selector de los demás módulos, con menos relleno a los lados: el año entra en 130 px. */
const TRIGGER = 'gap-2.5 pl-4 pr-10'

interface GeneralFiltersProps {
  /** Las sedes todavía cargan. */
  isLoading: boolean
  /** Departamentos de las sedes (vacío si ninguna tiene). */
  locations: LocationOption[]
  ubicacion: string | undefined
  /** Las sedes que se pueden elegir: las de la ubicación. */
  sedes: YearlySede[]
  /** Hay más de una sede en total: si no, no hay nada que elegir. */
  canPick: boolean
  sedeId: number | null
  /** Años con ciclos de la selección, y el que se ve (null mientras cargan los datos). */
  years: number[]
  year: number | null
  yearLoading: boolean
  /** Calendario activo: cambia cómo se rotula el año («2026» o «2025/26»). */
  calendar: CalendarConfig
  onUbicacionChange: (value: string | undefined) => void
  onSedeChange: (id: number | null) => void
  onYearChange: (year: number) => void
}

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className={cn('flex flex-col gap-1.5', className)}>
      <span id={id} className="label-executive" style={{ color: '#88939b' }}>
        {label}
      </span>
      {children}
    </div>
  )
}

function FieldSkeleton({ className }: { className: string }) {
  return <div className={cn('h-[43px] animate-pulse rounded-lg border border-border bg-card', className)} />
}

/**
 * Filtros de la página, arriba a la derecha como en los demás módulos: ubicación,
 * inmueble y año. Todo va en la URL (`ubicacion`, `sede`, `anio`).
 */
export function GeneralFilters({
  isLoading,
  locations,
  ubicacion,
  sedes,
  canPick,
  sedeId,
  years,
  year,
  yearLoading,
  calendar,
  onUbicacionChange,
  onSedeChange,
  onYearChange,
}: GeneralFiltersProps) {
  const showLocation = canPick && locations.length > 0
  const sedeOptions = [
    { value: ALL, label: 'Todos los inmuebles' },
    ...[...sedes].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((s) => ({ value: String(s.id), label: s.name })),
  ]
  const yearOptions = [...years].sort((a, b) => b - a).map((y) => ({ value: String(y), label: yearLabel(y, calendar) }))

  return (
    <div className="flex flex-wrap items-end gap-3">
      {isLoading ? (
        <>
          <FieldSkeleton className="w-[190px]" />
          <FieldSkeleton className="w-[250px]" />
        </>
      ) : (
        <>
          {showLocation && (
            <Field label="Ubicación" className="w-[190px]">
              <ZeiaSelect
                options={[{ value: ALL, label: 'Todas' }, ...locations.map((l) => ({ value: l.value, label: l.label }))]}
                value={ubicacion ?? ALL}
                onChange={(value) => onUbicacionChange(value === ALL ? undefined : value)}
                icon={MapPin}
                triggerClassName={TRIGGER}
              />
            </Field>
          )}
          {canPick && (
            <Field label="Inmuebles" className="w-[250px]">
              <ZeiaSelect
                options={sedeOptions}
                value={sedeId != null ? String(sedeId) : ALL}
                onChange={(value) => onSedeChange(value === ALL ? null : Number(value))}
                icon={Building2}
                triggerClassName={TRIGGER}
              />
            </Field>
          )}
        </>
      )}
      {isLoading || yearLoading ? (
        <FieldSkeleton className="w-[130px]" />
      ) : year != null ? (
        <Field label="Año" className="w-[130px]">
          <ZeiaSelect
            options={yearOptions}
            value={String(year)}
            onChange={(value) => onYearChange(Number(value))}
            icon={CalendarDays}
            triggerClassName={TRIGGER}
          />
        </Field>
      ) : null}
    </div>
  )
}
