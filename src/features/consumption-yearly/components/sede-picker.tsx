import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, MapPin } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { YearlySede } from '../types'
import type { LocationOption } from '../lib/yearly-sedes'
import { NO_DEPARTMENT } from '../lib/yearly-search'

export interface SedePick {
  ubicacion: string | undefined
  sede: number | null
}

interface SedePickerProps {
  /** Lo que se ve en grande: la sede, la ubicación o «Todas las sedes». */
  label: string
  /** Todas las sedes del usuario (luz y agua juntas). */
  sedes: YearlySede[]
  /** Departamentos de las sedes; con uno solo no se agrupa. */
  locations: LocationOption[]
  ubicacion: string | undefined
  sedeId: number | null
  onChange: (pick: SedePick) => void
}

const OPTION =
  'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-black/[0.04] focus-visible:bg-black/[0.04] focus-visible:outline-none'

/**
 * La sede como título grande de la cabecera, que también es el filtro: un clic abre
 * la lista (todas las sedes, cada ubicación y cada sede). Así lo que se elige queda
 * pegado a la cifra que cambia.
 */
export function SedePicker({ label, sedes, locations, ubicacion, sedeId, onChange }: SedePickerProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function handlePointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false)
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const pick = (value: SedePick) => {
    setOpen(false)
    onChange(value)
  }
  const byName = [...sedes].sort((a, b) => a.name.localeCompare(b.name, 'es'))
  // Con varias ubicaciones, las sedes van agrupadas bajo la suya.
  const groups =
    locations.length > 1
      ? locations.map((l) => ({
          location: l,
          sedes: byName.filter((s) => (s.department ? String(s.department.id) === l.value : l.value === NO_DEPARTMENT)),
        }))
      : [{ location: null, sedes: byName }]
  const allSelected = ubicacion == null && sedeId == null

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls="sede-picker"
        title="Elegir sede"
        className={cn(
          '-mx-2 inline-flex max-w-full items-center gap-2 rounded-xl px-2 py-0.5 text-left transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
          open ? 'bg-white shadow-soft' : 'hover:bg-white/70'
        )}
      >
        <span className="truncate text-[28px] font-bold leading-tight tracking-tight text-foreground sm:text-[32px]">{label}</span>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-black/[0.06] text-text-secondary">
          <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
        </span>
        <span className="sr-only">Cambiar sede</span>
      </button>

      {open && (
        <div
          id="sede-picker"
          role="menu"
          aria-label="Sedes"
          className="absolute left-0 top-full z-40 mt-2 max-h-[60vh] w-80 animate-fade-in overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-medium scrollbar-thin"
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={allSelected}
            onClick={() => pick({ ubicacion: undefined, sede: null })}
            className={cn(OPTION, 'font-semibold text-foreground')}
          >
            <span className="flex-1">Todas las sedes</span>
            <span className="font-mono text-xs text-text-muted">{sedes.length}</span>
            {allSelected && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
          </button>
          {groups.map((group) => (
            <div key={group.location?.value ?? 'todas'} className="mt-1 border-t border-border/70 pt-1">
              {group.location && (
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={ubicacion === group.location.value && sedeId == null}
                  onClick={() => pick({ ubicacion: group.location!.value, sede: null })}
                  className={cn(OPTION, 'font-semibold text-text-secondary')}
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden="true" />
                  <span className="flex-1">
                    {group.location.label}
                    <span className="ml-1 font-normal text-text-muted">· todas</span>
                  </span>
                  <span className="font-mono text-xs text-text-muted">{group.location.count}</span>
                  {ubicacion === group.location.value && sedeId == null && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
                </button>
              )}
              {group.sedes.map((sede) => (
                <button
                  key={sede.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={sede.id === sedeId}
                  onClick={() => pick({ ubicacion: undefined, sede: sede.id })}
                  className={cn(OPTION, 'text-foreground', group.location && 'pl-8')}
                >
                  <span className="flex-1 truncate">{sede.name}</span>
                  {sede.id === sedeId && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
