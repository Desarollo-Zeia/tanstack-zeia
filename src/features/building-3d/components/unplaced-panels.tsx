import { useState } from 'react'
import { ChevronDown, MapPinOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { absenceText, type BuildingAbsence } from '@/features/dashboard/lib/building-feeders'
import { formatKwh, formatShare } from '@/features/dashboard/lib/network-map'

interface UnplacedPanelsProps {
  absences: BuildingAbsence[]
  /** kWh de toda la sede: base del %. */
  totalKwh: number
  selectedPanelId: number | null
  onPick: (panelId: number) => void
  className?: string
}

/**
 * Los tableros con medidor que los planos no ubican en ningún piso: no se pueden
 * dibujar en el edificio, pero su consumo cuenta. Se listan a la vista, con el
 * motivo, y un clic abre su detalle (como la franja de la vista Edificio).
 */
export function UnplacedPanels({ absences, totalKwh, selectedPanelId, onPick, className }: UnplacedPanelsProps) {
  const [open, setOpen] = useState(false)
  if (absences.length === 0) return null
  const kwh = absences.reduce((sum, absence) => sum + (absence.panel.status === 'ready' ? absence.panel.kwh : 0), 0)
  const boards = absences.length === 1 ? '1 tablero con medidor' : `${absences.length} tableros con medidor`
  const share = totalKwh > 0 ? (kwh / totalKwh) * 100 : 0

  return (
    <div className={cn('rounded-xl border border-dashed border-primary/50 bg-white/90 shadow-soft backdrop-blur', className)}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <MapPinOff className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-semibold text-foreground">Sin piso en los planos</span>
          <span className="block text-[11px] text-text-muted">
            {boards} · <span className="font-mono tabular-nums">{formatKwh(kwh)} kWh</span> ({formatShare(share)} de la sede)
          </span>
        </span>
        <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-text-muted transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div className="border-t border-border/60 px-2.5 pb-2.5 pt-2">
          <p className="text-[11px] leading-snug text-text-secondary">
            Tienen medidor y su consumo suma en el total de la sede, pero no se pueden poner en el edificio.
          </p>
          <ul className="mt-1.5 space-y-1">
            {absences.map((absence) => (
              <li key={absence.id}>
                <button
                  type="button"
                  aria-pressed={absence.panel.id === selectedPanelId}
                  onClick={() => onPick(absence.panel.id)}
                  className={cn(
                    'w-full rounded-lg px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    absence.panel.id === selectedPanelId ? 'bg-primary/10' : 'hover:bg-black/[0.04]'
                  )}
                >
                  <span className="flex justify-between gap-2 text-[12px] font-medium text-foreground">
                    <span className="truncate">{absence.name}</span>
                    {absence.panel.status === 'ready' && (
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-text-secondary">{formatKwh(absence.panel.kwh)} kWh</span>
                    )}
                  </span>
                  <span className="block text-[11px] leading-snug text-text-muted">{absenceText(absence)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
