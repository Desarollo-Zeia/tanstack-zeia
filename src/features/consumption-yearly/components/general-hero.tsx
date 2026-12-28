import type { ReactNode } from 'react'
import { Building2, CalendarDays, type LucideIcon } from 'lucide-react'
import type { FigureParts } from '../lib/yearly-format'
import { DeltaPill } from './year-ui'

/** Parte del gasto total que es de un servicio (la barra partida debajo del total). */
export interface HeroShare {
  key: string
  label: string
  color: string
  /** 0 a 1. */
  share: number
}

interface GeneralHeroProps {
  /** De qué inmuebles es todo: uno ("Salaverry"), una ubicación ("Lima") o "Todos los inmuebles". */
  scope: { kind: 'sede' | 'sedes'; title: string; detail: string | null }
  year: number | string
  /** Qué es la cifra grande ("Gasto total"). */
  totalLabel: string
  /** La cifra dicha con el inmueble y el año: «Lo que gastó Salaverry en 2026». */
  sentence: string
  total: FigureParts
  /** Líneas chicas debajo de la cifra ("≈ S/1,915 al mes"). */
  totalContext?: ReactNode
  change: { pct: number | null; label: string } | null
  note: ReactNode
  /** Cuánto del gasto es de cada servicio; solo con dos servicios. */
  shares?: HeroShare[]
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
 * Lo primero de la página, como una frase: de qué inmuebles y de qué año es todo (en
 * grande, a la izquierda) y cuánto se gastó (a la derecha, con una flecha que las
 * une). Se elige arriba, en los filtros (`GeneralFilters`); aquí solo se dice qué se
 * está viendo. Lo de cada servicio va debajo, en las tarjetas (`YearKpis`).
 */
export function GeneralHero({
  scope,
  year,
  totalLabel,
  sentence,
  total,
  totalContext,
  change,
  note,
  shares = [],
}: GeneralHeroProps) {
  const hasChange = change != null && change.pct != null && Number.isFinite(change.pct)
  // Casi del tamaño del total de la derecha: es de lo que habla la cifra. En dos
  // columnas (lg) baja un poco porque la izquierda es más angosta.
  const bigText =
    'text-[32px] font-bold leading-[1.1] tracking-tight text-foreground text-balance sm:text-[40px] lg:text-[36px] xl:text-[44px]'

  return (
    <section
      aria-label={`${totalLabel} · ${scope.title} · ${year}`}
      className="network-tray-in relative grid rounded-2xl border border-border/70 bg-card shadow-soft lg:grid-cols-[minmax(280px,2fr)_minmax(0,3fr)]"
    >
      {/* Contexto: los inmuebles y el año, en grande */}
      <div
        className="relative rounded-t-2xl border-b border-border/70 bg-[#F5F5F0] px-6 py-5 lg:rounded-l-2xl lg:rounded-tr-none lg:border-b-0 lg:border-r"
        style={GRID_BACKGROUND}
      >
        <div className="space-y-5">
          <ContextLine icon={Building2} label={scope.kind === 'sede' ? 'Inmueble' : 'Inmuebles'}>
            <p className={bigText}>{scope.title}</p>
            {scope.detail && <p className="mt-1 text-base text-text-secondary">{scope.detail}</p>}
          </ContextLine>
          <ContextLine icon={CalendarDays} label="Año">
            <p className={`font-mono ${bigText}`}>{year}</p>
          </ContextLine>
        </div>
        {/* Flecha hacia el total: lo de la izquierda es de lo que habla la cifra */}
        <span
          aria-hidden="true"
          className="absolute -bottom-[9px] left-10 h-4 w-4 rotate-45 border-b border-r border-border/70 bg-[#F5F5F0] lg:-right-[9px] lg:bottom-auto lg:left-auto lg:top-1/2 lg:-mt-2 lg:border-b-0 lg:border-t"
        />
      </div>

      {/* El total y cuánto pone cada servicio */}
      <div className="flex min-w-0 flex-col justify-center px-6 py-5 lg:pl-9">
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
          <p className="mt-1 truncate font-mono text-[44px] font-bold leading-none tracking-tight tabular-nums text-foreground sm:text-[52px]">
            {total.prefix && <span className="mr-0.5 text-[28px] font-semibold text-text-secondary sm:text-[32px]">{total.prefix}</span>}
            {total.value}
            {total.suffix && <span className="ml-2 font-sans text-lg font-semibold tracking-normal text-text-secondary">{total.suffix}</span>}
          </p>
          {totalContext && <div className="mt-2 text-sm leading-relaxed text-text-muted">{totalContext}</div>}
        </div>

        {shares.length > 1 && (
          <div role="group" aria-label="Parte del gasto de cada servicio" className="mt-4 border-t border-border/70 pt-3.5">
            <div className="flex h-2 overflow-hidden rounded-full bg-black/[0.06]">
              {shares.map((s) => (
                <span key={s.key} className="block h-full" style={{ width: `${Math.max(0, Math.min(1, s.share)) * 100}%`, backgroundColor: s.color }} />
              ))}
            </div>
            <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-text-secondary">
              {shares.map((s) => (
                <span key={s.key} className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.label}{' '}
                  <span className="font-mono font-semibold tabular-nums text-foreground">{Math.round(s.share * 100)}%</span> del gasto
                </span>
              ))}
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
