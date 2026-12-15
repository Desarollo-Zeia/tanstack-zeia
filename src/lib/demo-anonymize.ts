/**
 * Demo pública: oculta los nombres reales de las sedes.
 *
 * Cada nombre real recibe un alias estable («Sede 1», «Sede 2»…) que se guarda en
 * localStorage, para que energía y agua usen el mismo alias y sobreviva a recargas.
 * El nombre real queda en `original_name` cuando hace falta para reconocer el
 * edificio (ver `findBuildingId`).
 */
const STORAGE_KEY = 'zeia-demo-sede-alias'

type AliasMap = Record<string, string>

let aliases: AliasMap | null = null

function readAliases(): AliasMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' ? (parsed as AliasMap) : {}
  } catch {
    return {}
  }
}

function saveAliases(map: AliasMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Sin localStorage (modo privado): los alias valen solo para esta sesión.
  }
}

/** Alias estable por nombre real de sede: «Sede 1», «Sede 2»… */
export function demoAlias(realName: string): string {
  if (aliases == null) aliases = readAliases()

  const existing = aliases[realName]
  if (existing) return existing

  const alias = `Sede ${Object.keys(aliases).length + 1}`
  aliases[realName] = alias
  saveAliases(aliases)
  return alias
}
