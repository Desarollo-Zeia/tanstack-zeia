import type { ReactNode } from 'react'
import { Building2, CalendarDays, CircleDot, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { YearSpan } from '../lib/sede-breakdown'
import { formatPeriod, monthName, type FigureParts } from '../lib/yearly-format'
import { DeltaPill } from './year-ui'

export interface HeroService {
  key: string
  label: string
  icon: LucideIcon
  color: string
  /** Monto del servicio en la moneda del total ("S/1,750"), o null si no tiene. */
  amount: string | null
  consumption: string
  /**
   * De qué meses es cada cifra, solo si no son los mismos: p. ej. el consumo de
   * mar–dic y el monto (en la moneda del total) solo de nov–dic.
   */
  consumptionMonths?: string | null
  amountMonths?: string | null
  /** Parte del gasto total (0 a 1); solo con dos servicios. */
  share: number | null
  /** Enlace al detalle (la luz → el Mapa de Red). */
  action?: ReactNode
}

interface GeneralHeroProps {
  /** De qué sedes es todo: una sede ("Salaverry"), una ubicación ("Lima") o "Todas las sedes". */
  scope: { kind: 'sede' | 'sedes'; title: string; detail: string | null }
  /** El título de la sede como filtro (`SedePicker`); sin él, el título es solo texto. */
  picker?: ReactNode
  year: number
  /** Los meses que entran en el gasto total (no los que solo tienen montos en otra moneda). */
  span: YearSpan
  /**
   * Moneda del total ("$") cuando hay montos en otras monedas que no se suman: el año
   * dice «2 de 12 meses facturados en $» y no cuenta los demás como facturados.
   */
  spanCurrency?: string | null
  /** Qué es la cifra grande ("Gasto total"; sin montos, el consumo). */
  totalLabel: string
  /** La cifra dicha con la sede y el año: «Lo que gastó Salaverry en 2026». */
  sentence: string
  total: FigureParts
  /** De qué meses es la cifra ("nov–dic"), al lado del número. */
  totalMonths?: string | null
  /** Líneas chicas debajo de la cifra ("≈ S/1,915 al mes"). */
  totalContext?: ReactNode
  change: { pct: number | null; label: string } | null
  note: ReactNode
  services: HeroService[]
}

/** Cuadrícula muy tenue del fondo del contexto (el "Grid Control" del sistema de diseño). */
const GRID_BACKGROUND = {
  backgroundImage:
    'linear-gradient(rgba(28,28,30,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(28,28,30,0.035) 1px, transparent 1px)',
  backgroundSize: '22px 22px',
}

function ContextLine({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div>
      <p className="label-executive flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </p>
      <div className="mt-1">{children}</div>
    </div>
  )
}

/**
 * Lo primero de la página, como una frase: de qué sede y de qué año es todo (en
 * grande, a la izquierda) y cuánto se gastó (a la derecha, con una flecha que las
 * une). Debajo del total, cuánto puso cada servicio. El año se cambia arriba a la
 * derecha (`YearToolbar`); aquí solo se dice cuál es y qué ciclos entran.
 */
export function GeneralHero({
  scope,
  picker,
  year,
  span,
  spanCurrency,
  totalLabel,
  sentence,
  total,
  totalMonths,
  totalContext,
  change,
  note,
  services,
}: GeneralHeroProps) {
  const range = span.start && span.end ? formatPeriod(span.start, span.end).replace(' – ', ' → ') : null
  const hasChange = change != null && change.pct != null && Number.isFinite(change.pct)

  return (
    <section
      aria-label={`${totalLabel} · ${scope.title} · ${year}`}
      // Sin overflow-hidden: el menú de sedes se despliega por encima de la gráfica.
      className="network-tray-in relative z-10 grid rounded-2xl border border-border/70 bg-card shadow-soft lg:grid-cols-[minmax(280px,2fr)_minmax(0,3fr)]"
    >
      {/* Contexto: la sede y el año, en grande */}
      <div
        className="relative rounded-t-2xl border-b border-border/70 bg-[#F5F5F0] px-6 py-5 lg:rounded-l-2xl lg:rounded-tr-none lg:border-b-0 lg:border-r"
        style={GRID_BACKGROUND}
      >
        <div className="space-y-4">
          <ContextLine icon={Building2} label={scope.kind === 'sede' ? 'Sede' : 'Sedes'}>
            {picker ?? (
              <p className="text-[28px] font-bold leading-tight tracking-tight text-foreground sm:text-[32px]">{scope.title}</p>
            )}
            {scope.detail && <p className="mt-0.5 text-sm text-text-secondary">{scope.detail}</p>}
          </ContextLine>
          <ContextLine icon={CalendarDays} label="Año">
            <p className="font-mono text-[28px] font-bold leading-tight tracking-tight text-foreground sm:text-[32px]">{year}</p>
            <p className="mt-0.5 text-sm text-text-secondary">
              {span.months.length} de 12 meses facturados
              {spanCurrency && ` en ${spanCurrency}`}
              {range && (
                <>
                  {' · '}
                  <span className="font-medium text-foreground">{range}</span>
                  {span.openMonth != null && ' (hasta hoy)'}
                </>
              )}
            </p>
          </ContextLine>
          {span.openMonth != null && (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning">
              <CircleDot className="h-3 w-3 shrink-0" aria-hidden="true" />
              {monthName(span.openMonth, 'title')} sigue abierto: suma hasta hoy
            </p>
          )}
        </div>
        {/* Flecha hacia el total: lo de la izquierda es de lo que habla la cifra */}
        <span
          aria-hidden="true"
          className="absolute -bottom-[9px] left-10 h-4 w-4 rotate-45 border-b border-r border-border/70 bg-[#F5F5F0] lg:-right-[9px] lg:bottom-auto lg:left-auto lg:top-1/2 lg:-mt-2 lg:border-b-0 lg:border-t"
        />
      </div>

      {/* El total y lo de cada servicio */}
      <div className="flex min-w-0 flex-col px-6 py-5 lg:pl-9">
        <div role="group" aria-label={totalLabel}>
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <p className="label-executive pt-1">{totalLabel}</p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
              {hasChange ? (
                <>
                  <DeltaPill pct={change.pct} />
                  <span>{change.label}</span>
                </>
              ) : (
                note
              )}
            </div>
          </div>
          <p className="mt-0.5 text-sm text-text-secondary">{sentence}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="truncate font-mono text-[44px] font-bold leading-none tracking-tight tabular-nums text-foreground sm:text-[52px]">
              {total.prefix && <span className="mr-0.5 text-[28px] font-semibold text-text-secondary sm:text-[32px]">{total.prefix}</span>}
              {total.value}
              {total.suffix && (
                <span className="ml-2 font-sans text-lg font-semibold tracking-normal text-text-secondary">{total.suffix}</span>
              )}
            </span>
            {totalMonths && (
              <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-sm font-medium text-text-secondary">{totalMonths}</span>
            )}
          </p>
          {totalContext && <div className="mt-2 text-sm leading-relaxed text-text-muted">{totalContext}</div>}
        </div>

        {services.length > 0 && (
          <ul className={cn('mt-5 grid gap-3 border-t border-border/70 pt-4', services.length > 1 && 'sm:grid-cols-2')}>
            {services.map((s) => {
              const Icon = s.icon
              return (
                <li key={s.key} role="group" aria-label={s.label} className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${s.color}1A`, color: s.color }}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold text-foreground">{s.label}</span>
                    {s.action && <span className="ml-auto">{s.action}</span>}
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 pl-9">
                    <span className="font-mono text-xl font-bold tabular-nums text-foreground">{s.consumption}</span>
                    {s.consumptionMonths && <span className="text-xs text-text-muted">({s.consumptionMonths})</span>}
                    {s.amount && (
                      <span className="font-mono text-sm font-medium tabular-nums text-text-secondary">
                        {s.amount}
                        {s.amountMonths && <span className="font-sans text-xs font-normal text-text-muted"> ({s.amountMonths})</span>}
                        {s.share != null && ` · ${Math.round(s.share * 100)}% del gasto`}
                      </span>
                    )}
                  </p>
                  {s.share != null && (
                    <div className="ml-9 mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/[0.06]">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(1, s.share)) * 100}%`, backgroundColor: s.color }} />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
