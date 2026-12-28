import { cn } from '@/lib/utils'
import type { CalendarKind } from '../lib/year-compare'

interface CalendarTypeSwitchProps {
  value: CalendarKind
  onChange: (value: CalendarKind) => void
}

const OPTIONS: Array<{ value: CalendarKind; label: string; hint: string }> = [
  { value: 'calendario', label: 'Año Perú', hint: 'Enero – Diciembre' },
  { value: 'fiscal', label: 'Año Toronto', hint: 'Ciclo fiscal personalizado' },
]

export function CalendarTypeSwitch({ value, onChange }: CalendarTypeSwitchProps) {
  return (
    <div role="group" aria-label="Tipo de calendario" className="flex flex-col gap-1.5">
      <span className="label-executive" style={{ color: '#88939b' }}>
        Tipo de calendario
      </span>
      <div className="inline-flex w-fit gap-1 rounded-xl border border-border/70 bg-card p-1 shadow-soft">
        {OPTIONS.map((option) => {
          const selected = option.value === value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                'rounded-lg px-4 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                selected ? 'bg-primary text-white shadow-soft' : 'text-foreground hover:bg-black/[0.03]'
              )}
            >
              <span className="block text-sm font-semibold leading-tight">{option.label}</span>
              <span className={cn('mt-0.5 block text-[11px] leading-tight', selected ? 'text-white/80' : 'text-text-muted')}>
                {option.hint}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
