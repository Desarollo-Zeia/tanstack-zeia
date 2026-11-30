import { Building2 } from 'lucide-react'
import { ZeiaSelect } from '@/components/ui/select'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { cn } from '@/lib/utils'
import { NETWORK_PERIOD_OPTIONS, type NetworkPeriod } from '../lib/network-map'
import type { Headquarter } from '../types'
import { ToolbarSegmented } from './network-map-ui'

/**
 * Con pocas sedes se muestran como botones (un clic); con muchas, como selector.
 * Con una sola no hay nada que elegir: su nombre ya está en el mapa.
 */
const MAX_SEDE_PILLS = 6

/** Mismo alto y fondo gris que los selectores segmentados de la barra. */
const QUIET_TRIGGER = 'h-8 border-transparent bg-black/[0.05] text-[13px] hover:border-transparent hover:bg-black/[0.08]'

interface NetworkMapFiltersProps {
  headquarters: Headquarter[]
  sedeId: number | null
  periodo: NetworkPeriod
  isLoading: boolean
  /** false cuando la sede no tiene un ciclo de facturación vigente. */
  cycleAvailable: boolean
  cycleTitle: string | null
  customStart: Date | null
  customEnd: Date | null
  onSedeChange: (id: number) => void
  onPeriodoChange: (value: Exclude<NetworkPeriod, 'custom'>) => void
  onCustomRange: (start: Date | null, end: Date | null) => void
}

export function NetworkMapFilters({
  headquarters,
  sedeId,
  periodo,
  isLoading,
  cycleAvailable,
  cycleTitle,
  customStart,
  customEnd,
  onSedeChange,
  onPeriodoChange,
  onCustomRange,
}: NetworkMapFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {isLoading ? (
        <div className="h-8 w-28 animate-pulse rounded-lg bg-black/[0.05]" />
      ) : headquarters.length <= 1 ? null : headquarters.length <= MAX_SEDE_PILLS ? (
        <ToolbarSegmented
          label="Sede"
          options={headquarters.map((hq) => ({ value: String(hq.id), label: hq.name, icon: Building2, muted: !hq.is_active }))}
          value={sedeId != null ? String(sedeId) : null}
          onChange={(value) => onSedeChange(Number(value))}
        />
      ) : (
        <ZeiaSelect
          className="min-w-[200px]"
          triggerClassName={cn(QUIET_TRIGGER, 'gap-2 py-0 pl-3 pr-9')}
          options={headquarters.map((hq) => ({ value: String(hq.id), label: hq.name }))}
          value={sedeId ? String(sedeId) : ''}
          onChange={(value) => onSedeChange(Number(value))}
          placeholder="Seleccionar sede"
          icon={Building2}
        />
      )}

      <ToolbarSegmented
        label="Período"
        options={NETWORK_PERIOD_OPTIONS.map((option) => {
          const isCycle = option.value === 'ciclo'
          const disabled = isCycle && !cycleAvailable
          return {
            value: option.value,
            label: option.label,
            disabled,
            title: isCycle ? (disabled ? 'Esta sede no tiene un ciclo de facturación vigente' : (cycleTitle ?? undefined)) : undefined,
          }
        })}
        value={periodo === 'custom' ? null : periodo}
        onChange={onPeriodoChange}
      />
      <div className={cn('rounded-lg', periodo === 'custom' && 'ring-1 ring-primary/50')}>
        <DateRangePicker
          value={{ startDate: customStart, endDate: customEnd }}
          onChange={(range) => onCustomRange(range.startDate, range.endDate)}
          placeholder="Personalizado"
          triggerClassName={cn(QUIET_TRIGGER, 'gap-1.5 px-2.5 py-0')}
        />
      </div>
    </div>
  )
}
