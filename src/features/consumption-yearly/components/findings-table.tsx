import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Finding, FindingTone } from '../lib/findings'

/** Qué hace el clic en un hallazgo: elegir su inmueble o su mes. */
export interface FindingTarget {
  title: string
  onSelect: () => void
}

export interface FindingRow {
  key: string
  finding: Finding
  service: { label: string; icon: LucideIcon; color: string }
  /** null: la fila no lleva a ningún lado (p. ej. habla del año del inmueble que ya se ve). */
  target: FindingTarget | null
}

interface FindingsTableProps {
  /** Nombre de la tabla para los lectores de pantalla. */
  caption: string
  rows: FindingRow[]
  emptyText: string
}

const TONE_DOT: Record<FindingTone, string> = {
  up: 'bg-danger',
  down: 'bg-[#1E9E93]',
  neutral: 'bg-text-muted/50',
}

const HEAD = 'pb-2.5 pr-3 text-[13px] font-medium text-text-secondary last:pr-0'

/**
 * Los hallazgos del año en una tabla, como en el diseño: inmueble, servicio y la
 * frase. Un punto de color dice si es una subida (rojo), una baja (verde) o un dato.
 * Un clic en una fila elige ese inmueble (o, si habla de un mes, ese mes).
 */
export function FindingsTable({ caption, rows, emptyText }: FindingsTableProps) {
  if (rows.length === 0) {
    return <p className="mx-5 mb-5 mt-4 rounded-lg bg-black/[0.03] px-3 py-6 text-center text-sm text-text-muted">{emptyText}</p>
  }

  return (
    <div className="px-5 pb-4 pt-3">
      <table className="w-full table-fixed text-left text-sm" aria-label={caption}>
        <colgroup>
          <col className="w-[32%]" />
          <col className="w-[17%]" />
          <col />
        </colgroup>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={HEAD}>Sede / Inmueble</th>
            <th scope="col" className={HEAD}>Servicio</th>
            <th scope="col" className={HEAD}>Concepto</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, finding, service, target }) => {
            const Icon = service.icon
            return (
              <tr
                key={key}
                onClick={target?.onSelect}
                title={target?.title}
                className={cn(
                  'border-b border-border/50 align-top transition-colors last:border-0',
                  target && 'cursor-pointer hover:bg-black/[0.02]'
                )}
              >
                <td className="py-2.5 pr-3">
                  {target ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        target.onSelect()
                      }}
                      className="block w-full truncate rounded text-left text-[13px] font-medium text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {finding.sedeName}
                    </button>
                  ) : (
                    <span className="block truncate text-[13px] font-medium text-foreground">{finding.sedeName}</span>
                  )}
                </td>
                <td className="py-2.5 pr-3">
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-text-secondary">
                    <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: service.color }} aria-hidden="true" />
                    {service.label}
                  </span>
                </td>
                <td className="py-2.5">
                  <span className="flex gap-2 text-[13px] leading-snug text-foreground">
                    <span aria-hidden="true" className={cn('mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full', TONE_DOT[finding.tone])} />
                    {finding.text}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
