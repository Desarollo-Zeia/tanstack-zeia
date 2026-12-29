/**
 * Filtros del Dashboard General en la URL. Todos opcionales: el enlace del menú
 * llega sin parámetros y cada valor tiene un default calculado en la página.
 */

/** Valor de `ubicacion` para las sedes sin departamento asignado. */
export const NO_DEPARTMENT = 'sin'

export interface GeneralSearch {
  /** Id del departamento, o `NO_DEPARTMENT`. Sin valor: todas las ubicaciones. */
  ubicacion?: string
  /** Id de la sede. Sin valor: todas las sedes de la ubicación. */
  sede?: string
  /** Año (YYYY). Sin valor: el último año con ciclos hasta el año en curso. */
  anio?: string
  /** Mes (1-12) elegido en la gráfica: el detalle por sede (o por ciclo) muestra ese mes. Sin valor: el año completo. */
  mes?: string
  /** Lo que muestran las barras: consumo (`consumo`). Sin valor: el gasto en la moneda principal. */
  ver?: 'monto' | 'consumo'
  /** Red del Mapa de Red: la de agua (`agua`). Sin uso mientras el mapa no está en la página (se acepta para no romper enlaces). */
  red?: 'agua'
  /** Años de la gráfica «al año», separados por coma (`2026,2025,2024`). Sin valor: el año que se ve y los dos anteriores. */
  anios?: string
  /** Lo que mide la gráfica «al año»: monto (`monto`) o monto por unidad (`unitario`). Sin valor: consumo. */
  medida?: 'monto' | 'unitario'
  /** Tipo de calendario: `toronto` = Año Toronto (fiscal nov–oct). Sin valor: Año Perú (calendario). */
  calendario?: 'toronto'
}

/** Años de `anios`, sin repetidos ni valores inválidos (máximo `MAX_COMPARE_YEARS`). */
export const MAX_COMPARE_YEARS = 6

function asYearList(value: unknown): string | undefined {
  const raw = typeof value === 'number' ? String(value) : typeof value === 'string' ? value : null
  if (raw == null) return undefined
  const years = [...new Set(raw.split(',').map((y) => y.trim()).filter((y) => /^\d{4}$/.test(y)))].slice(0, MAX_COMPARE_YEARS)
  return years.length > 0 ? years.join(',') : undefined
}

/** `2026,2025` → [2026, 2025]. */
export function parseYearList(value: string | undefined): number[] | undefined {
  return value ? value.split(',').map(Number) : undefined
}

// El parser de búsqueda convierte "?sede=67" escrito a mano en el número 67.
function asParam(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function asPositiveIntParam(value: unknown): string | undefined {
  const param = asParam(value)
  return param && /^\d+$/.test(param) && Number(param) > 0 ? param : undefined
}

export function parseGeneralSearch(search: Record<string, unknown>): GeneralSearch {
  const ubicacion = asParam(search.ubicacion)
  const anio = asPositiveIntParam(search.anio)
  const mes = asPositiveIntParam(search.mes)
  return {
    ubicacion: ubicacion === NO_DEPARTMENT ? NO_DEPARTMENT : asPositiveIntParam(ubicacion),
    sede: asPositiveIntParam(search.sede),
    anio: anio && anio.length === 4 ? anio : undefined,
    mes: mes && Number(mes) <= 12 ? mes : undefined,
    ver: search.ver === 'monto' || search.ver === 'consumo' ? search.ver : undefined,
    red: search.red === 'agua' ? 'agua' : undefined,
    anios: asYearList(search.anios),
    medida: search.medida === 'monto' || search.medida === 'unitario' ? search.medida : undefined,
    calendario: search.calendario === 'toronto' ? 'toronto' : undefined,
  }
}

/** Número del parámetro, o null si no viene. */
export function paramToNumber(value: string | undefined): number | null {
  if (value == null) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}
