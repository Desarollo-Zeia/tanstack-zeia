import { ChartBarStacked } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatKwh, formatShare, type NetworkPeriodRange } from '../lib/network-map'
import { formatMoneyCompact } from '../lib/network-cost'
import { compareSedes, type CompanyCostState, type CompanyNetwork, type SedeComparisonRow } from '../lib/network-company'

/** Tramos de cada barra: el tablero que más consume, el más oscuro. */
const SEGMENT_COLORS = ['#008C9B', '#00B7CA', '#4FCFDC', '#8FE0E8', '#C4EFF3']

export function NetworkSedeCompareToggle({ active, onClick }: { active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title="Las sedes una al lado de la otra: cuánto consume y gasta cada una, y en qué tableros"
      className={cn(
        'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
        active
          ? 'bg-primary-light text-primary ring-1 ring-inset ring-primary/30'
          : 'bg-black/[0.05] text-text-secondary hover:bg-black/[0.08] hover:text-foreground'
      )}
    >
      <ChartBarStacked className="h-3.5 w-3.5" aria-hidden="true" />
      Comparar sedes
    </button>
  )
}

interface NetworkSedeComparePanelProps {
  company: CompanyNetwork
  cost: CompanyCostState
  range: NetworkPeriodRange
  onOpenSede: (sedeId: number) => void
  onOpenPanel: (sedeId: number, panelId: number) => void
}

/**
 * Comparar sedes: primero la conclusión, después una barra por sede partida en
 * sus tableros (cuánto consume cada una y en qué), la tabla con el gasto y los
 * tableros que más consumen entre todas. Cada fila lleva a su detalle.
 */
export function NetworkSedeComparePanel({ company, cost, range, onOpenSede, onOpenPanel }: NetworkSedeComparePanelProps) {
  const { rows, totalKwh, currency, totalAmount } = compareSedes(company, cost, range.days)
  const loading = !company.model.isComplete
  const consuming = rows.filter((r) => r.kwh > 0)
  const top = consuming[0]
  const bottom = consuming[consuming.length - 1]
  const ratio = top && bottom && top.id !== bottom.id && bottom.kwh > 0 ? top.kwh / bottom.kwh : null
  const maxKwh = Math.max(0, ...rows.map((r) => r.kwh))
  const costLoaded = rows.every((r) => cost.bySede.has(r.id) || cost.failed.has(r.id))

  const costCell = (row: SedeComparisonRow) => {
    if (cost.failed.has(row.id)) return <span className="text-text-muted">—</span>
    if (!cost.bySede.has(row.id)) return <span className="inline-block h-3.5 w-14 animate-pulse rounded bg-muted align-middle" />
    if (cost.bySede.get(row.id)?.length === 0) return <span className="text-xs text-text-muted">Sin tarifa</span>
    return (
      <>
        {row.amount != null && currency ? formatMoneyCompact(row.amount, currency) : null}
        {row.otherAmounts && <span className="ml-1 text-xs text-text-muted">{row.otherAmounts}</span>}
      </>
    )
  }

  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-24 animate-pulse rounded-xl bg-muted" />
        {rows.map((r) => (
          <div key={r.id} className="h-12 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* La conclusión primero */}
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-5">
        <p className="text-lg font-semibold leading-snug text-foreground">
          {ratio != null && ratio >= 1.1 && top && bottom ? (
            <>
              {top.name} consumió <span className="font-mono text-primary">{ratio.toFixed(1)}×</span> lo de {bottom.name}.
            </>
          ) : consuming.length === 1 && top ? (
            `Solo ${top.name} registró consumo en este período.`
          ) : consuming.length === 0 ? (
            'Ninguna sede registró consumo en este período.'
          ) : (
            'Las sedes consumieron casi lo mismo.'
          )}
        </p>
        <p className="mt-1 text-sm text-text-secondary">
          Entre las {rows.length} sedes suman <strong className="font-mono text-foreground">{formatKwh(totalKwh)} kWh</strong>
          {currency && totalAmount != null && costLoaded && (
            <>
              {' '}
              y <strong className="font-mono text-foreground">{formatMoneyCompact(totalAmount, currency)}</strong> en energía
            </>
          )}{' '}
          · {range.label}
        </p>
      </div>

      {/* Una barra por sede, partida en sus tableros */}
      <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
        <h3 className="text-base font-semibold text-foreground">Consumo por sede</h3>
        <p className="mt-0.5 text-xs text-text-muted">Cada tramo de la barra es un tablero: el más oscuro es el que más consume.</p>
        <ol className="mt-4 space-y-1">
          {rows.map((row, index) => {
            const width = maxKwh > 0 ? (row.kwh / maxKwh) * 100 : 0
            const main = row.panels[0]
            return (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => onOpenSede(row.id)}
                  title={`Ver la red de ${row.name}`}
                  className="group grid w-full grid-cols-[1.25rem_minmax(0,10rem)_minmax(0,1fr)_7rem] items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <span className="font-mono text-[11px] text-text-muted">{index + 1}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-foreground group-hover:text-primary">{row.name}</span>
                    {main && (
                      <span className="block truncate text-[11px] text-text-muted" title={main.name}>
                        Mayor: {main.name} · {formatShare(main.share)}
                      </span>
                    )}
                  </span>
                  <span className="flex h-4 min-w-0 overflow-hidden rounded-full bg-muted">
                    <span className="flex h-full gap-px" style={{ width: `${width}%` }}>
                      {row.panels.map((panel, i) => (
                        <span
                          key={panel.id}
                          className="h-full first:rounded-l-full last:rounded-r-full"
                          style={{
                            width: `${row.kwh > 0 ? (panel.kwh / row.kwh) * 100 : 0}%`,
                            backgroundColor: SEGMENT_COLORS[Math.min(i, SEGMENT_COLORS.length - 1)],
                          }}
                          title={`${panel.name}: ${formatKwh(panel.kwh)} kWh (${formatShare(panel.share)} de la sede)`}
                        />
                      ))}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-mono text-sm font-semibold tabular-nums text-foreground">{formatKwh(row.kwh)} kWh</span>
                    <span className="block font-mono text-[11px] tabular-nums text-text-muted">{formatShare(row.share)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </section>

      {/* Las cifras de cada sede */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-secondary/40 text-left text-[11px] uppercase tracking-wide text-text-muted">
              <th className="px-4 py-2.5 font-semibold">Sede</th>
              <th className="px-4 py-2.5 text-right font-semibold">Consumo</th>
              <th className="hidden px-4 py-2.5 text-right font-semibold sm:table-cell">Del total</th>
              <th className="hidden px-4 py-2.5 text-right font-semibold md:table-cell">Por día</th>
              <th className="px-4 py-2.5 text-right font-semibold">Energía</th>
              <th className="hidden px-4 py-2.5 text-right font-semibold sm:table-cell">Tableros</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onOpenSede(row.id)}
                    className="truncate text-left font-medium text-foreground hover:text-primary hover:underline"
                  >
                    {row.name}
                  </button>
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-foreground">{formatKwh(row.kwh)} kWh</td>
                <td className="hidden px-4 py-3 text-right font-mono tabular-nums text-text-secondary sm:table-cell">{formatShare(row.share)}</td>
                <td className="hidden px-4 py-3 text-right font-mono tabular-nums text-text-secondary md:table-cell">
                  {formatKwh(row.kwhPerDay)} kWh
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-foreground">{costCell(row)}</td>
                <td className="hidden px-4 py-3 text-right font-mono tabular-nums text-text-secondary sm:table-cell">{row.panels.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Lo más detallado: los tableros, sin importar la sede */}
      {company.model.topPoints.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
          <h3 className="text-base font-semibold text-foreground">Los tableros que más consumen</h3>
          <p className="mt-0.5 text-xs text-text-muted">Entre todas las sedes · clic para ver su detalle</p>
          <ol className="mt-3 divide-y divide-border/60">
            {company.model.topPoints.map((panel, index) => (
              <li key={panel.key}>
                <button
                  type="button"
                  onClick={() => panel.id != null && onOpenPanel(panel.panelId, panel.id)}
                  className="group flex w-full items-center gap-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <span className="w-5 font-mono text-[11px] text-text-muted">{index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground group-hover:text-primary">{panel.name}</span>
                    <span className="block truncate text-[11px] text-text-muted">{panel.panelName}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-mono text-sm font-semibold tabular-nums text-foreground">{formatKwh(panel.kwh)} kWh</span>
                    <span className="block font-mono text-[11px] tabular-nums text-text-muted">{formatShare(panel.shareOfSede)} del total</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}
