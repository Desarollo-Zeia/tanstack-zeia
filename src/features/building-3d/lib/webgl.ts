/**
 * El navegador puede dibujar en 3D (WebGL). Sin él (desactivado, sin tarjeta
 * gráfica, algunos navegadores bloqueados por la empresa) se muestra el
 * edificio en 2D.
 */
export function supportsWebGL(): boolean {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}
