import { useEffect, useState } from 'react'
import { formatCalculatedAgo, formatCalculatedAt, formatCalculatedAtShort } from '../lib/yearly-format'

const TICK_MS = 30_000

export interface ServiceUpdate {
  label: string
  iso: string | null
}

interface LastUpdatedProps {
  iso: string | null
  services?: ServiceUpdate[]
}

export function LastUpdated({ iso, services = [] }: LastUpdatedProps) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  const ago = formatCalculatedAgo(iso, now)
  const short = formatCalculatedAtShort(iso)
  if (!iso || !ago || !short) return null

  const perService = services
    .filter((s): s is { label: string; iso: string } => s.iso != null)
    .map((s) => `${s.label}: ${formatCalculatedAt(s.iso) ?? s.iso}`)
  const full = formatCalculatedAt(iso)
  const title = [
    full ? `Actualizado: ${full}` : null,
    'Los totales se recalculan todos los días a las 05:30 (hora de Lima).',
    perService.length > 1 ? perService.join(' · ') : null,
  ]
    .filter(Boolean)
    .join('\n')

  return (
    <div
      role="group"
      aria-label="Última actualización"
      title={title}
      className="inline-flex h-8 items-center gap-2 rounded-full border border-border/70 bg-card px-3 text-xs text-text-secondary shadow-soft"
    >
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-40 motion-reduce:hidden" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
      </span>
      <span className="text-[11px] font-medium text-text-muted">Última actualización</span>
      <span className="font-mono font-semibold tabular-nums text-foreground">{ago}</span>
      <span className="hidden font-mono text-[11px] tabular-nums text-text-muted sm:inline">· {short}</span>
    </div>
  )
}
