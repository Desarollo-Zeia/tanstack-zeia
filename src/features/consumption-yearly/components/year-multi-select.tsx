import { useEffect, useId, useRef, useState } from 'react'
import { CalendarDays, Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface YearOption {
  value: number
  label: string
  /** Color de su línea en la gráfica (solo los elegidos). */
  color?: string
}

interface YearMultiSelectProps {
  options: YearOption[]
  selected: number[]
  onChange: (years: number[]) => void
  /** Máximo de años a la vez (los colores de la gráfica alcanzan para estos). */
  max: number
}

/**
 * Selector de varios años con casillas, como en el diseño («2026, 2025…»). Siempre
 * queda al menos uno elegido. Se cierra con Esc o con un clic fuera.
 */
export function YearMultiSelect({ options, selected, onChange, max }: YearMultiSelectProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const chosen = new Set(selected)
  const sorted = [...options].sort((a, b) => b.value - a.value)
  const summary = sorted.filter((o) => chosen.has(o.value)).map((o) => o.label).join(', ')

  const toggle = (year: number) => {
    if (chosen.has(year)) {
      if (chosen.size > 1) onChange(selected.filter((y) => y !== year))
    } else if (chosen.size < max) {
      onChange([...selected, year].sort((a, b) => a - b))
    }
  }

  return (
    <div
      ref={containerRef}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          setOpen(false)
        }
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Años a comparar: ${summary}`}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex h-8 max-w-[14rem] items-center gap-1.5 rounded-lg border border-border bg-card pl-2.5 pr-2 text-[13px] font-medium text-text-secondary transition-colors',
          'hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
          open && 'border-primary'
        )}
      >
        <CalendarDays className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden="true" />
        <span className="truncate font-mono tabular-nums">{summary}</span>
        <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-text-muted transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={listId}
          role="group"
          aria-label="Años a comparar"
          className="absolute right-0 z-50 mt-1.5 min-w-[11rem] rounded-xl border border-border bg-card py-1 shadow-medium animate-fade-in"
        >
          {sorted.map((option) => {
            const isOn = chosen.has(option.value)
            const blocked = (!isOn && chosen.size >= max) || (isOn && chosen.size === 1)
            return (
              <label
                key={option.value}
                className={cn(
                  'flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-foreground hover:bg-primary/10',
                  blocked && !isOn && 'cursor-not-allowed opacity-50'
                )}
              >
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={isOn}
                  disabled={blocked && !isOn}
                  onChange={() => toggle(option.value)}
                />
                <span
                  aria-hidden="true"
                  className="flex h-4 w-4 items-center justify-center rounded border border-border peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40"
                  style={isOn ? { backgroundColor: option.color ?? '#4D5A63', borderColor: option.color ?? '#4D5A63' } : undefined}
                >
                  {isOn && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                </span>
                <span className="font-mono tabular-nums">{option.label}</span>
              </label>
            )
          })}
          <p className="border-t border-border/60 px-3 pb-1 pt-1.5 text-[11px] text-text-muted">Hasta {max} años a la vez</p>
        </div>
      )}
    </div>
  )
}
