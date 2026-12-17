import { Banknote, Gauge, Scale, Zap, type LucideIcon } from 'lucide-react'
import { NETWORK_LAYER_OPTIONS, TONE_COLORS, type NetworkLayer } from '../lib/network-layers'
import { ENERGY_NETWORK_TEXT, type NetworkResourceText } from '../lib/network-resource-text'
import { ToolbarSegmented } from './network-map-ui'

const LAYER_ICONS: Record<NetworkLayer, LucideIcon> = {
  consumo: Zap,
  costo: Banknote,
  potencia: Gauge,
  desbalance: Scale,
}

const LAYER_HINTS: Record<NetworkLayer, string> = {
  consumo: 'Cuánta energía pasa por cada elemento',
  costo: 'Cuánto cuesta la energía de cada elemento (estimado con la tarifa de la sede)',
  potencia: 'El pico de demanda de cada elemento',
  desbalance: 'Dónde se reparte mal la carga entre fases',
}

const LAYER_SWITCH_OPTIONS = NETWORK_LAYER_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
  icon: LAYER_ICONS[option.value],
  title: LAYER_HINTS[option.value],
}))

export function NetworkLayerSwitch({ layer, onChange }: { layer: NetworkLayer; onChange: (layer: NetworkLayer) => void }) {
  return <ToolbarSegmented label="Capa del mapa" options={LAYER_SWITCH_OPTIONS} value={layer} onChange={onChange} />
}

function LineSample({ color, widths = [1.5, 4], dashed = false }: { color: string; widths?: number[]; dashed?: boolean }) {
  return (
    <svg width="24" height="10" aria-hidden="true">
      {dashed ? (
        <line x1="1" y1="5" x2="23" y2="5" stroke={color} strokeWidth="1.5" strokeDasharray="3 3" />
      ) : (
        widths.map((w, i) => (
          <line key={w} x1="1" y1={widths.length === 1 ? 5 : 2.5 + i * 5} x2="23" y2={widths.length === 1 ? 5 : 2.5 + i * 5} stroke={color} strokeWidth={w} strokeLinecap="round" />
        ))
      )}
    </svg>
  )
}

function Dot({ color }: { color: string }) {
  return <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
}

/**
 * Leyenda de la capa: va al pie del mapa, en gris y pequeña, para no competir con él.
 * Sin `text`, la de la red eléctrica; el Dashboard General también la usa para la de agua.
 */
export function NetworkLayerLegend({ layer, text = ENERGY_NETWORK_TEXT }: { layer: NetworkLayer; text?: NetworkResourceText }) {
  const items =
    layer === 'potencia'
      ? [
          { sample: <LineSample color={TONE_COLORS.flow} />, label: 'Más grosor, mayor pico' },
          { sample: <Dot color={TONE_COLORS.peak} />, label: 'Mayor pico' },
          { sample: <Dot color={TONE_COLORS.warning} />, label: 'Sobre el límite del punto' },
          { sample: <LineSample color={TONE_COLORS.idle} dashed />, label: 'Sin datos de potencia' },
        ]
      : layer === 'desbalance'
        ? [
            { sample: <Dot color={TONE_COLORS.peak} />, label: 'El de más desbalance' },
            { sample: <Dot color={TONE_COLORS.warning} />, label: 'Entre los 3 con más desbalance' },
            { sample: <LineSample color={TONE_COLORS.idle} dashed />, label: 'Fuera del top 3: selecciona el punto para ver el suyo' },
          ]
        : layer === 'costo'
          ? [
              { sample: <LineSample color={TONE_COLORS.flow} />, label: 'Más grosor, más plata' },
              { sample: <Dot color={TONE_COLORS.peak} />, label: 'Mayor costo' },
              { sample: <LineSample color={TONE_COLORS.idle} dashed />, label: 'Sin consumo o sin tarifa' },
              { sample: null, label: `Estimado: sus ${text.unit} × el precio medio ${text.spendOf} de la sede` },
            ]
          : [
              { sample: <LineSample color={TONE_COLORS.flow} />, label: text.flowLegend },
              { sample: <Dot color={TONE_COLORS.peak} />, label: 'Mayor consumo' },
              { sample: <LineSample color={TONE_COLORS.idle} dashed />, label: 'Sin consumo o sin datos' },
            ]

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-text-muted">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          {item.sample}
          {item.label}
        </span>
      ))}
    </div>
  )
}
