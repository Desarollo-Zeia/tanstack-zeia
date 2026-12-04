import type { ReactNode } from 'react'
import { Building2, MapPin } from 'lucide-react'
import { ZeiaSelect } from '@/components/ui/select'
import { ToolbarSegmented } from '@/features/dashboard/components/network-map-ui'
import { cn } from '@/lib/utils'
import type { YearlySede } from '../types'
import type { LocationOption } from '../lib/yearly-sedes'

/** Hasta cuántas opciones se muestran como botones; con más, selector (igual que en el Mapa de Red). */
const MAX_PILLS = 4
const ALL = ''
/** Mismo alto y fondo gris que los selectores segmentados. */
const QUIET_TRIGGER = 'h-8 border-transparent bg-black/[0.05] text-[13px] hover:border-transparent hover:bg-black/[0.08]'

interface YearToolbarProps {
  /** Solo el título, sin subtítulo: el espacio es para la gráfica y el mapa. */
  title: string
  /** Va a la izquierda del título: el menú «Módulos» de las pantallas sin sidebar. */
  leading?: ReactNode
  isLoading: boolean
  locations: LocationOption[]
  ubicacion: string | undefined
  /** Sedes de la ubicación elegida. */
  sedes: YearlySede[]
  sedeId: number | null
  years: number[]
  year: number | null
  onUbicacionChange: (value: string | undefined) => void
  onSedeChange: (id: number | null) => void
  onYearChange: (year: number) => void
}

/**
 * Título de la página y, a la derecha, a qué sedes y año corresponde todo: botones
 * compactos en gris (selector solo cuando hay muchas opciones). Lo que no tiene
 * opciones (una sede, un año) no se muestra. Lo que muestran las barras (kWh o S/)
 * se elige en la propia gráfica.
 */
export function YearToolbar({
  title,
  leading,
  isLoading,
  locations,
  ubicacion,
  sedes,
  sedeId,
  years,
  year,
  onUbicacionChange,
  onSedeChange,
  onYearChange,
}: YearToolbarProps) {
  const locationOptions = [{ value: ALL, label: 'Todas' }, ...locations.map((l) => ({ value: l.value, label: l.label }))]
  const sedeOptions = [{ value: ALL, label: 'Todas las sedes' }, ...sedes.map((s) => ({ value: String(s.id), label: s.name }))]
  const showSedes = sedes.length > 1 || sedeId != null

  return (
    // Si los filtros no entran al lado del título, bajan juntos a la línea de abajo.
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex items-start gap-3">
        {/* A la altura de la línea del título (mismo alto: 32 px) */}
        {leading && <div className="shrink-0">{leading}</div>}
        <h1 className="text-2xl font-bold text-text-primary">{title}</h1>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isLoading ? (
          <div className="h-8 w-48 animate-pulse rounded-lg bg-black/[0.05]" />
        ) : (
          <>
            {locations.length > 1 &&
              (locationOptions.length <= MAX_PILLS ? (
                <ToolbarSegmented
                  label="Ubicación"
                  options={locationOptions.map((o) => ({ ...o, icon: o.value === ALL ? MapPin : undefined }))}
                  value={ubicacion ?? ALL}
                  onChange={(value) => onUbicacionChange(value === ALL ? undefined : value)}
                />
              ) : (
                <ZeiaSelect
                  className="min-w-[170px]"
                  triggerClassName={cn(QUIET_TRIGGER, 'gap-2 py-0 pl-3 pr-9')}
                  options={locationOptions.map((o) => (o.value === ALL ? { ...o, label: 'Todas las ubicaciones' } : o))}
                  value={ubicacion ?? ALL}
                  onChange={(value) => onUbicacionChange(value === ALL ? undefined : value)}
                  icon={MapPin}
                />
              ))}

            {showSedes &&
              (sedeOptions.length <= MAX_PILLS ? (
                <ToolbarSegmented
                  label="Sede"
                  options={sedeOptions.map((o) => ({ ...o, icon: o.value === ALL ? Building2 : undefined }))}
                  value={sedeId != null ? String(sedeId) : ALL}
                  onChange={(value) => onSedeChange(value === ALL ? null : Number(value))}
                />
              ) : (
                <ZeiaSelect
                  className="min-w-[220px] max-w-[300px]"
                  triggerClassName={cn(QUIET_TRIGGER, 'gap-2 py-0 pl-3 pr-9')}
                  options={sedeOptions}
                  value={sedeId != null ? String(sedeId) : ALL}
                  onChange={(value) => onSedeChange(value === ALL ? null : Number(value))}
                  icon={Building2}
                />
              ))}

            {years.length > 1 && (
              <ToolbarSegmented
                label="Año"
                options={[...years].sort((a, b) => a - b).map((y) => ({ value: String(y), label: String(y) }))}
                value={year != null ? String(year) : null}
                onChange={(value) => onYearChange(Number(value))}
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}
