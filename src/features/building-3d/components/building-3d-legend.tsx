import { MousePointerClick } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { NetworkLayer } from '@/features/dashboard/lib/network-layers'
import { SCENE_COLORS } from '../lib/scene-appearance'
import type { Building3dMode } from '../hooks/use-building-3d-filters'

function LineSample({ color, width }: { color: string; width: number }) {
  return (
    <svg width="22" height="8" aria-hidden="true">
      <line x1="1" y1="4" x2="21" y2="4" stroke={color} strokeWidth={width} strokeLinecap="round" />
    </svg>
  )
}

function Dot({ color, ring = false }: { color: string; ring?: boolean }) {
  return ring ? (
    <span className="h-2.5 w-2.5 rounded-full border-2 border-dashed" style={{ borderColor: color }} aria-hidden="true" />
  ) : (
    <span className="h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ backgroundColor: color }} aria-hidden="true" />
  )
}

/**
 * Leyenda del Edificio 3D, al pie del lienzo, pequeña y en gris como la del Mapa
 * de Red: qué es cada color y cada línea, y cómo se mueve uno por el edificio.
 */
export function Building3dLegend({
  layer,
  mode,
  periodLabel,
  schematic,
  className,
}: {
  layer: NetworkLayer
  mode: Building3dMode
  periodLabel: string
  schematic: boolean
  className?: string
}) {
  const amount = layer === 'costo' ? 'más costo' : 'más consumo'
  const items = [
    { sample: <Dot color={SCENE_COLORS.brand} />, label: `Tablero con medidor: más intenso, ${amount}` },
    { sample: <Dot color={SCENE_COLORS.peak} />, label: layer === 'costo' ? 'Mayor costo' : 'Mayor consumo' },
    { sample: <Dot color={SCENE_COLORS.brand} ring />, label: 'Posición aproximada' },
    { sample: <LineSample color={SCENE_COLORS.feeder} width={1.5} />, label: 'Alimentador (según los unifilares)' },
    { sample: <LineSample color={SCENE_COLORS.brand} width={3} />, label: 'De dónde le llega la energía a lo elegido' },
    { sample: <LineSample color={SCENE_COLORS.mint} width={3} />, label: 'A quiénes alimenta' },
  ]
  const hint =
    mode === 'recorrido'
      ? 'W, A, S, D o flechas para caminar · arrastra para mirar · RePág / AvPág para cambiar de piso'
      : 'Arrastra para girar · rueda para acercar · clic en un tablero para ver su detalle, o en un piso para el resumen de la sede'

  return (
    <div className={cn('space-y-1 rounded-lg bg-white/80 px-2.5 py-1.5 backdrop-blur', className)}>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-text-muted">
        <span className="font-medium text-text-secondary">{periodLabel}</span>
        {/* En pantallas angostas no entra: queda el período y cómo moverse */}
        {items.map((item) => (
          <span key={item.label} className="hidden items-center gap-1.5 md:inline-flex">
            {item.sample}
            {item.label}
          </span>
        ))}
        {schematic && <span>Sin planos de planta: pisos y tableros en esquema, no en su lugar real</span>}
      </div>
      <p className="flex items-center gap-1.5 text-[11px] text-text-muted">
        <MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {hint}
      </p>
    </div>
  )
}
