/**
 * Un parámetro de la URL como texto, venga entre comillas o no. TanStack Router lee cada
 * valor como JSON: `?sede="67"` (así escribe la app sus propias direcciones) llega como
 * texto y `?sede=67` como número. Con esto, los enlaces armados fuera de la app (p. ej.
 * «Revisar alerta» en el correo) sirven de las dos formas. Es el mismo `asParam` que el
 * Mapa de Red y el Edificio 3D tienen en su archivo de ruta.
 */
export function asParam(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}
