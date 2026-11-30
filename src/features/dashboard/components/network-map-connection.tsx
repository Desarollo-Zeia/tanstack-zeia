import { Banknote, Cable } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  formatKwh,
  formatShare,
  panelCoverage,
  pointRankInPanel,
  sedeCoverage,
  type MeteringCoverage,
  type NetworkMapModel,
  type NetworkPanelNode,
  type NetworkPointNode,
  type NetworkSelection,
} from '../lib/network-map'
import { allocateEnergyCost, formatCostLine, formatPricePerKwh } from '../lib/network-cost'
import type { NetworkCostState } from '../hooks/use-network-insights'
import { InsightSection } from './network-map-ui'

// ─── La plata junto al consumo ──────────────────────────────────────────────

interface EnergyCostLineProps {
  kwh: number
  model: NetworkMapModel
  cost: NetworkCostState
  /** El dato del elemento todavía carga (no hay kWh para multiplicar). */
  isLoading?: boolean
  /**
   * La sede muestra los cargos de energía tal como los calcula la plataforma.
   * No se multiplica la suma de los tableros: si un tablero alimenta a otro,
   * esa suma cuenta dos veces la misma energía.
   */
  isSede?: boolean
}

/** "≈ $1,155 en energía / a $0.128 por kWh", dentro de la tarjeta de consumo. */
export function EnergyCostLine({ kwh, model, cost, isLoading = false, isSede = false }: EnergyCostLineProps) {
  if (cost.isError) return null
  if (cost.isLoading || isLoading || !model.isComplete) {
    return <span className="mt-2 block h-4 w-36 animate-pulse rounded bg-muted" aria-label="Calculando el costo" />
  }
  // Sin tarifa configurada no hay precio: no se inventa nada.
  if (cost.sede.length === 0) return null

  const costs = isSede ? cost.sede : allocateEnergyCost(kwh, model.totalKwh, cost.sede)
  const price = formatPricePerKwh(cost.sede[0])
  return (
    <div
      className="mt-2"
      title={
        isSede
          ? 'Cargos de energía activa (hora punta y fuera de punta) que calcula la plataforma para este período'
          : 'Estimado: sus kWh por el precio medio de la energía de la sede en este período'
      }
    >
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <Banknote className="h-3.5 w-3.5 shrink-0 translate-y-0.5 text-primary" aria-hidden="true" />
        <span className="font-mono font-semibold tabular-nums text-text-primary">≈ {formatCostLine(costs)}</span>
        <span className="text-text-secondary">en energía</span>
      </p>
      {price && <p className="mt-0.5 pl-[22px] font-mono text-[11px] tabular-nums text-text-muted">a {price}</p>}
    </div>
  )
}

// ─── De dónde viene y a dónde va la energía ─────────────────────────────────

interface ChainStep {
  key: string
  eyebrow: string
  label: string
  detail?: string
  current: boolean
  onClick?: () => void
}

/** Cadena aguas arriba → aguas abajo, como una ficha de tablero del unifilar. */
function Chain({ steps }: { steps: ChainStep[] }) {
  return (
    <ol className="relative space-y-2.5" aria-label="Recorrido de la energía">
      {steps.map((step, index) => {
        const last = index === steps.length - 1
        const content = (
          <>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">{step.eyebrow}</span>
            <span className={cn('block truncate text-[13px] font-semibold leading-tight', step.current ? 'text-primary' : 'text-foreground')}>
              {step.label}
            </span>
            {step.detail && <span className="block truncate text-[11px] leading-tight text-text-muted">{step.detail}</span>}
          </>
        )
        return (
          <li key={step.key} className="relative flex gap-3 pl-0.5">
            {/* Conductor y borne: el mismo lenguaje del diagrama */}
            <span className="relative flex w-3 shrink-0 justify-center" aria-hidden="true">
              {!last && <span className="absolute left-1/2 top-3.5 h-[calc(100%+0.625rem)] w-0.5 -translate-x-1/2 bg-primary/30" />}
              <span
                className={cn(
                  'relative mt-1 h-3 w-3 rounded-full border-2',
                  step.current ? 'border-primary bg-primary shadow-[0_0_0_3px_rgba(0,183,202,0.18)]' : 'border-primary bg-white'
                )}
              />
            </span>
            {step.onClick && !step.current ? (
              <button
                type="button"
                onClick={step.onClick}
                className="min-w-0 flex-1 rounded-md text-left transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {content}
              </button>
            ) : (
              <span className="min-w-0 flex-1" aria-current={step.current ? 'true' : undefined}>
                {content}
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** Barra medido / sin medición (lo que el medidor general registra y ningún punto ve). */
function CoverageBar({ coverage, scopeLabel }: { coverage: MeteringCoverage; scopeLabel: string }) {
  const unmeasuredPct = 100 - coverage.measuredPct
  return (
    <div className="mt-3 rounded-lg border border-border px-3 py-2.5">
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`${formatShare(coverage.measuredPct)} medido`}>
        <span className="h-full bg-primary" style={{ width: `${coverage.measuredPct}%` }} />
        <span
          className="h-full"
          style={{
            width: `${unmeasuredPct}%`,
            backgroundImage: 'repeating-linear-gradient(135deg, #C5CBCE 0 3px, transparent 3px 6px)',
          }}
        />
      </div>
      <p className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-[11px] text-text-secondary">
        <span>
          <span className="font-mono font-semibold tabular-nums text-foreground">{formatShare(coverage.measuredPct)}</span> pasa por{' '}
          {coverage.measuredCount} {coverage.measuredCount === 1 ? 'punto medido' : 'puntos medidos'}
        </span>
        {coverage.unmeasuredKwh > 0 && (
          <span>
            <span className="font-mono font-semibold tabular-nums text-foreground">{formatKwh(coverage.unmeasuredKwh)} kWh</span> sin medición
          </span>
        )}
      </p>
      {coverage.overMeasured && (
        <p className="mt-1.5 text-[11px] font-semibold text-warning">
          Los puntos suman más que el medidor general {scopeLabel}: conviene revisar la medición.
        </p>
      )}
    </div>
  )
}

interface ConnectionInsightProps {
  model: NetworkMapModel
  sedeName: string
  selection: { kind: 'sede' } | { kind: 'panel'; panel: NetworkPanelNode } | { kind: 'point'; panel: NetworkPanelNode; point: NetworkPointNode }
  onSelect: (selection: NetworkSelection) => void
}

/**
 * Ficha de conexión: de dónde le llega la energía al elemento y a dónde va,
 * con el resto de la cadena a un clic. La plataforma no sabe todavía qué
 * tablero alimenta a cuál (`fed_by`), así que todos cuelgan de la acometida.
 */
export function ConnectionInsight({ model, sedeName, selection, onSelect }: ConnectionInsightProps) {
  if (!model.isComplete) return null
  const toSede = () => onSelect({ kind: 'sede' })

  if (selection.kind === 'sede') {
    const coverage = sedeCoverage(model)
    return (
      <InsightSection icon={Cable} title="Cómo se reparte la energía">
        <Chain
          steps={[
            { key: 'sede', eyebrow: 'Acometida', label: sedeName, current: true, detail: `${formatKwh(model.totalKwh)} kWh` },
            {
              key: 'panels',
              eyebrow: 'Alimenta a',
              label: `${model.panels.length} ${model.panels.length === 1 ? 'tablero' : 'tableros'}`,
              detail: 'cada uno entra por su medidor general',
              current: false,
            },
            {
              key: 'points',
              eyebrow: 'Y de ahí a',
              label: `${model.pointCount} ${model.pointCount === 1 ? 'punto de medición' : 'puntos de medición'}`,
              current: false,
            },
          ]}
        />
        {model.totalKwh > 0 && <CoverageBar coverage={coverage} scopeLabel="de algún tablero" />}
      </InsightSection>
    )
  }

  const { panel } = selection
  const toPanel = () => onSelect({ kind: 'panel', panelId: panel.id })
  const panelStep: ChainStep = {
    key: panel.key,
    eyebrow: 'Tablero',
    label: panel.name,
    detail: panel.mainMeterName ? `Entra por el medidor general ${panel.mainMeterName}` : 'Sin medidor general identificado',
    current: selection.kind === 'panel',
    onClick: toPanel,
  }
  const sedeStep: ChainStep = { key: 'sede', eyebrow: 'Recibe energía de', label: sedeName, detail: 'Acometida de la sede', current: false, onClick: toSede }

  if (selection.kind === 'panel') {
    if (panel.status !== 'ready') return null
    const coverage = panelCoverage(panel)
    const others = panel.points.find((p) => p.isOtherLoads)
    return (
      <InsightSection icon={Cable} title="Conexión">
        <Chain
          steps={[
            sedeStep,
            panelStep,
            {
              key: 'feeds',
              eyebrow: 'Alimenta a',
              label: `${coverage.measuredCount} ${coverage.measuredCount === 1 ? 'punto medido' : 'puntos medidos'}${others ? ' + otras cargas' : ''}`,
              detail: `${formatShare(panel.shareOfSede)} de la energía de la sede`,
              current: false,
            },
          ]}
        />
        {panel.kwh > 0 && panel.points.length > 0 && <CoverageBar coverage={coverage} scopeLabel="del tablero" />}
      </InsightSection>
    )
  }

  const { point } = selection
  const rank = pointRankInPanel(panel, point)
  const siblings = panel.points.filter((p) => !p.isOtherLoads && p.key !== point.key).length
  return (
    <InsightSection icon={Cable} title="Conexión">
      <Chain
        steps={[
          sedeStep,
          { ...panelStep, eyebrow: 'A través del tablero' },
          {
            key: point.key,
            eyebrow: point.isOtherLoads ? 'Cargas sin medición' : 'Este punto',
            label: point.name,
            detail: point.isOtherLoads
              ? 'Lo que entra al tablero y no pasa por ningún punto medido'
              : rank
                ? `${rank.rank}.º de ${rank.of} en consumo del tablero${siblings > 0 ? ` · comparte tablero con ${siblings} ${siblings === 1 ? 'punto' : 'puntos'}` : ''}`
                : undefined,
            current: true,
          },
        ]}
      />
    </InsightSection>
  )
}
