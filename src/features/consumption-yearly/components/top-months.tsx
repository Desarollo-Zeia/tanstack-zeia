import { cn } from '@/lib/utils'
import type { RankedMonth } from '../lib/yearly-data'
import { monthName } from '../lib/yearly-format'

interface TopMonthsProps {
  title: string
  months: RankedMonth[]
  /** Meses con el ciclo en curso (van a medias). */
  inProgress: Set<number>
  format: (value: number) => string
  color: string
  selectedMonth: number | null
  onSelect: (month: number) => void
  /** De qué es cada %: «del año» o, si hay montos en otra moneda que no suman, «del total en $». */
  shareLabel?: string
  className?: string
}

/**
 * Al lado de la gráfica, los meses que más pesan en el año, de mayor a menor, con
 * la parte del año que es cada uno. Un clic elige el mes, igual que en las barras.
 */
export function TopMonths({
  title,
  months,
  inProgress,
  format,
  color,
  selectedMonth,
  onSelect,
  shareLabel = 'del año',
  className,
}: TopMonthsProps) {
  if (months.length < 2) return null
  const top = months[0]
  // Las barras se miden contra el mes más alto: así se ve cuánto le falta a cada uno.
  const scale = top.value > 0 ? top.value : 1
  const topShare = Math.round(top.share * 100)
  const topThree = months.slice(0, 3)
  const topThreeShare = Math.round(topThree.reduce((acc, m) => acc + m.share, 0) * 100)
  const summary =
    months.length >= 3 && topShare < 50
      ? `Los ${topThree.length} meses más altos son el ${topThreeShare}% ${shareLabel}`
      : `${monthName(top.month, 'title')} es el ${topShare}% ${shareLabel}`

  return (
    <aside aria-label={title} className={cn('flex flex-col', className)}>
      <p className="label-executive">{title}</p>
      <p className="mt-1 text-sm font-medium leading-snug text-foreground">{summary}</p>
      <ol className="mt-3 space-y-1">
        {months.map((m, index) => {
          const selected = m.month === selectedMonth
          return (
            <li key={m.month}>
              <button
                type="button"
                onClick={() => onSelect(m.month)}
                aria-pressed={selected}
                className={cn(
                  'w-full rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  selected ? 'bg-black/[0.05]' : 'hover:bg-black/[0.03]'
                )}
              >
                <span className="flex items-baseline gap-2">
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold',
                      index === 0 ? 'bg-danger/10 text-danger' : 'bg-black/[0.05] text-text-secondary'
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                    {monthName(m.month, 'title')}
                    {inProgress.has(m.month) && <span className="ml-1.5 text-[10px] font-medium text-warning">en curso</span>}
                  </span>
                  <span className="font-mono text-sm font-semibold tabular-nums text-foreground">{format(m.value)}</span>
                </span>
                <span className="mt-1.5 flex items-center gap-2 pl-7">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.06]">
                    <span
                      className="block h-full rounded-full"
                      style={{ width: `${Math.max(2, (m.value / scale) * 100)}%`, backgroundColor: color }}
                    />
                  </span>
                  <span className="shrink-0 text-right font-mono text-[11px] tabular-nums text-text-muted">
                    {Math.round(m.share * 100)}% {shareLabel}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}
