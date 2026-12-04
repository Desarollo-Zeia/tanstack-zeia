import type { NetworkPanelNode } from './network-map'

/**
 * Los nombres de cada nivel del diagrama del Mapa de Red. El mismo dibujo sirve
 * para una sede (sede → tableros → puntos) y para todas (empresa → sedes → tableros).
 */
export interface NetworkDiagramLabels {
  /** Rótulo de la tarjeta de arriba ("Sede"). */
  root: string
  /** Qué pasa al hacer clic en la tarjeta de arriba (título al pasar el mouse). */
  rootHint?: string
  /** Rótulo de cada columna ("Tablero"). */
  column: string
  /** Cada fila, para lectores de pantalla ("Punto"). */
  row: string
  /** Fila que agrupa las demás ("+3 puntos más"). */
  moreRows: (count: number) => string
  /** Columna sin filas. */
  emptyColumn: (column: NetworkPanelNode) => string
  /** Columna que no se pudo cargar. */
  columnError: string
  /** Nombre del diagrama para lectores de pantalla. */
  diagram: (rootName: string) => string
}

export const SEDE_DIAGRAM_LABELS: NetworkDiagramLabels = {
  root: 'Sede',
  column: 'Tablero',
  row: 'Punto',
  moreRows: (count) => `+${count} puntos más`,
  emptyColumn: (panel) => (panel.mainMeterName ? 'Solo tiene medidor general' : 'Sin puntos de medición'),
  columnError: 'No se pudo cargar este tablero',
  diagram: (name) => `Red eléctrica de la sede ${name}`,
}

export const COMPANY_DIAGRAM_LABELS: NetworkDiagramLabels = {
  // La tarjeta de arriba lleva el nombre de la empresa: «Todas las sedes» es el filtro de la barra.
  root: 'Empresa',
  rootHint: 'Comparar las sedes',
  column: 'Sede',
  row: 'Tablero',
  moreRows: (count) => `+${count} tableros más`,
  emptyColumn: () => 'Sin tableros activos',
  columnError: 'No se pudo cargar esta sede',
  diagram: (name) => `Red eléctrica de todas las sedes de ${name}`,
}
