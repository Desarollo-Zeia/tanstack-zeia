import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SearchablePanel {
  panelId: number
  name: string
  /** Código en los planos, si es otro que el nombre. */
  code: string | null
  /** Piso ("Piso 3"), o «Sin piso en los planos». */
  floor: string
  /** Cifra de la capa ("1,234 kWh"). */
  value: string | null
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

const MAX_RESULTS = 12

/**
 * Buscar un tablero con medidor por su nombre o su código de los planos. Al
 * elegirlo se abre su detalle y la cámara va hacia él. Sin texto, lista todos.
 */
export function PanelSearch({ panels, onPick, className }: { panels: SearchablePanel[]; onPick: (panelId: number) => void; className?: string }) {
  const listId = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const results = useMemo(() => {
    const q = normalize(query.trim())
    const matches = q ? panels.filter((panel) => normalize(`${panel.name} ${panel.code ?? ''}`).includes(q)) : panels
    return matches.slice(0, MAX_RESULTS)
  }, [panels, query])
  const highlighted = Math.min(active, Math.max(0, results.length - 1))

  const pick = (panelId: number) => {
    onPick(panelId)
    setOpen(false)
    setQuery('')
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActive((highlighted + 1) % Math.max(1, results.length))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((highlighted - 1 + results.length) % Math.max(1, results.length))
    } else if (event.key === 'Enter' && open && results[highlighted]) {
      event.preventDefault()
      pick(results[highlighted].panelId)
    } else if (event.key === 'Escape' && open) {
      // Primero se cierra la lista; el Esc siguiente cierra el detalle.
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    }
  }

  return (
    <div className={cn('relative', className)}>
      <label className="flex h-8 items-center gap-2 rounded-lg border border-border/70 bg-white/95 px-2.5 shadow-soft backdrop-blur focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20">
        <Search className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden="true" />
        <input
          role="combobox"
          aria-label="Buscar un tablero"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[highlighted] ? `${listId}-${results[highlighted].panelId}` : undefined}
          value={query}
          placeholder="Buscar tablero…"
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
          className="min-w-0 flex-1 bg-transparent text-[12px] text-foreground placeholder:text-text-muted focus:outline-none"
        />
        {query && (
          <button
            type="button"
            aria-label="Borrar la búsqueda"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setQuery('')}
            className="flex h-5 w-5 items-center justify-center rounded text-text-muted hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </label>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Tableros con medidor"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-medium scrollbar-thin"
        >
          {results.length === 0 ? (
            <li className="px-2.5 py-2 text-[12px] text-text-muted">Ningún tablero con medidor se llama así.</li>
          ) : (
            results.map((panel, i) => (
              <li
                key={panel.panelId}
                id={`${listId}-${panel.panelId}`}
                role="option"
                aria-selected={i === highlighted}
                // mousedown: elegir antes de que el campo pierda el foco y cierre la lista.
                onMouseDown={(event) => {
                  event.preventDefault()
                  pick(panel.panelId)
                }}
                onMouseEnter={() => setActive(i)}
                className={cn('cursor-pointer rounded-lg px-2.5 py-1.5', i === highlighted ? 'bg-primary/10' : 'hover:bg-black/[0.04]')}
              >
                <span className="block truncate text-[12px] font-medium text-foreground">{panel.name}</span>
                <span className="flex justify-between gap-2 text-[11px] text-text-muted">
                  <span className="truncate">
                    {panel.floor}
                    {panel.code && ` · ${panel.code}`}
                  </span>
                  {panel.value && <span className="shrink-0 font-mono tabular-nums">{panel.value}</span>}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
