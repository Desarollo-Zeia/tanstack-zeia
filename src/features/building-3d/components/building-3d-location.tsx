import { MapPin } from 'lucide-react'
import { absenceText, type ActiveDistribution, type BuildingAbsence } from '@/features/dashboard/lib/building-feeders'
import type { BuildingIndex } from '@/features/dashboard/lib/building-layout'
import type { NetworkPanelNode } from '@/features/dashboard/lib/network-map'
import { DetailRow, InsightSection, MutedNote } from '@/features/dashboard/components/network-map-ui'
import { upstreamRoute, type BuildingScene } from '../lib/building-scene'

interface Building3dLocationProps {
  index: BuildingIndex
  distribution: Pick<ActiveDistribution, 'feederOf'>
  scene: BuildingScene
  absences: BuildingAbsence[]
  /** Tablero elegido, o el tablero donde está el medidor del punto elegido. */
  panel: NetworkPanelNode
  isPoint?: boolean
}

/** «A, B y 2 más». */
function listText(names: string[]): string {
  if (names.length <= 3) return names.join(', ')
  return `${names.slice(0, 3).join(', ')} y ${names.length - 3} más`
}

/**
 * Sección «Ubicación» del detalle en el Edificio 3D: el piso, si la posición es
 * la del plano o aproximada, de quién recibe energía (o que no se sabe) y a
 * quiénes alimenta, entre los tableros con medidor.
 */
export function Building3dLocation({ index, distribution, scene, absences, panel, isPoint = false }: Building3dLocationProps) {
  const key = index.codeByPanelId.get(panel.id)
  const placed = scene.panelsById.get(panel.id)
  const absence = absences.find((item) => item.panel.id === panel.id)

  if (!placed || key == null) {
    return (
      <InsightSection icon={MapPin} title="Ubicación">
        <MutedNote>{absence ? `Sin piso en los planos. ${absenceText(absence)}` : `No encontramos «${panel.name}» en los planos del edificio.`}</MutedNote>
      </InsightSection>
    )
  }

  const floor = scene.floorsById.get(placed.floorId)
  const floorLabel = floor?.level.label ?? placed.floorId
  if (isPoint) {
    return (
      <InsightSection icon={MapPin} title="Ubicación">
        <dl className="space-y-2 text-sm">
          <DetailRow label="Medidor en" value={`${panel.name} · ${floorLabel}`} />
        </dl>
      </InsightSection>
    )
  }

  const position = scene.schematic
    ? 'En esquema: el edificio no tiene planos de planta'
    : placed.approximate
      ? 'Aproximada: no figura en el plano de su piso'
      : 'Según el plano del piso'

  // De quién recibe energía: el tablero con medidor más cercano aguas arriba; si no hay, lo que digan los unifilares.
  const feederKey = distribution.feederOf.get(key)
  let source: { label: string; value: string }
  if (feederKey) {
    const feeder = index.measured.get(feederKey)
    const where = scene.panelsByKey.get(feederKey)
    const at = where ? (scene.floorsById.get(where.floorId)?.level.label ?? where.floorId) : 'sin piso en los planos'
    source = { label: 'Lo alimenta', value: `${feeder?.name ?? feederKey} · ${at}` }
  } else {
    const parentKey = index.parentOf.get(key)
    const feed = index.panels.get(key)?.feed
    source = parentKey
      ? { label: 'Lo alimenta', value: `${index.panels.get(parentKey)?.code ?? parentKey} (sin medidor)` }
      : feed
        ? { label: 'Origen', value: feed }
        : { label: 'Origen', value: 'Desconocido: los unifilares no dicen de dónde se alimenta' }
  }

  const feeds = [...distribution.feederOf]
    .filter(([, parent]) => parent === key)
    .map(([child]) => index.measured.get(child)?.name ?? child)
    .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
  const route = upstreamRoute(scene.feederOf, key)
  const branchStart = route.length > 2 ? scene.panelsByKey.get(route[0]) : null

  return (
    <InsightSection icon={MapPin} title="Ubicación">
      <dl className="space-y-2 text-sm">
        <DetailRow label="Piso" value={floorLabel} />
        <DetailRow label="Posición" value={position} />
        <DetailRow label={source.label} value={source.value} />
        {branchStart && <DetailRow label="Inicio de la rama" value={branchStart.name} />}
        {feeds.length > 0 && <DetailRow label="Alimenta a" value={listText(feeds)} />}
      </dl>
    </InsightSection>
  )
}
