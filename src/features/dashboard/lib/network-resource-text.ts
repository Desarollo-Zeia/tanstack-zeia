import { formatKwh } from './network-map'

/**
 * Las palabras y la unidad del Mapa de Red según lo que se mide. El diagrama, las
 * capas y la leyenda son los mismos para la red eléctrica y para la de agua (el
 * Dashboard General dibuja las dos); solo cambian estos textos. Por defecto, la
 * red eléctrica, la del módulo Mapa de Red.
 */
export interface NetworkResourceText {
  /** Unidad del consumo: "kWh", "m³". */
  unit: string
  /** Cifra de consumo en esa unidad. */
  formatValue: (value: number, precise?: boolean) => string
  /** Lo que cuelga de una sede, en singular y en plural. */
  column: { one: string; many: string }
  /** De qué es el gasto: va bajo el monto de la sede y en las descripciones ("S/120 en energía"). */
  spend: string
  /** "de la energía", "del agua": en «el precio medio … de la sede». */
  spendOf: string
  /** Leyenda de la capa Consumo. */
  flowLegend: string
}

export const ENERGY_NETWORK_TEXT: NetworkResourceText = {
  unit: 'kWh',
  formatValue: formatKwh,
  column: { one: 'tablero', many: 'tableros' },
  spend: 'energía',
  spendOf: 'de la energía',
  flowLegend: 'Más grosor, más energía',
}

/** La red de agua: cada tubería en el lugar de un tablero, en m³ (misma regla de decimales). */
export const WATER_NETWORK_TEXT: NetworkResourceText = {
  unit: 'm³',
  formatValue: formatKwh,
  column: { one: 'tubería', many: 'tuberías' },
  spend: 'agua',
  spendOf: 'del agua',
  flowLegend: 'Más grosor, más agua',
}
