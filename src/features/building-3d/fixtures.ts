import { EMPTY_NETWORK_MODEL, pointKey, type NetworkMapModel, type NetworkPanelNode, type NetworkPointNode } from '@/features/dashboard/lib/network-map'

/**
 * Datos de prueba del Edificio 3D (solo los usan los tests): tableros de la
 * plataforma con los nombres de los planos de cada edificio piloto.
 */

function point(panelId: number, id: number, name: string, kwh: number, panelKwh: number, totalKwh: number): NetworkPointNode {
  return {
    key: pointKey(panelId, id),
    id,
    panelId,
    panelName: `Tablero ${panelId}`,
    name,
    deviceName: 'Analizador de red Trifásico',
    kwh,
    shareOfPanel: (kwh / panelKwh) * 100,
    shareOfSede: (kwh / totalKwh) * 100,
    isActive: true,
    isOtherLoads: false,
    isPeak: false,
    description: null,
    channel: null,
    capacity: null,
    hardware: null,
    photoUrl: null,
    locationText: null,
    installationDate: null,
  }
}

function model(rows: Array<[id: number, name: string, kwh: number]>, withPoints: number[] = []): NetworkMapModel {
  const totalKwh = rows.reduce((sum, [, , kwh]) => sum + kwh, 0)
  const top = Math.max(...rows.map(([, , kwh]) => kwh))
  const panels = rows.map(
    ([id, name, kwh]): NetworkPanelNode => ({
      key: `panel-${id}`,
      id,
      name,
      typeLabel: 'Trifásico',
      isSinglePhase: false,
      status: 'ready',
      kwh,
      shareOfSede: (kwh / totalKwh) * 100,
      isPeak: kwh === top,
      mainMeterName: null,
      mainMeterId: null,
      points: withPoints.includes(id)
        ? [point(id, id * 10 + 1, `Circuito ${id}.1`, kwh * 0.6, kwh, totalKwh), point(id, id * 10 + 2, `Circuito ${id}.2`, kwh * 0.3, kwh, totalKwh)]
        : [],
    })
  )
  return { ...EMPTY_NETWORK_MODEL, panels, totalKwh, pointCount: panels.reduce((n, p) => n + p.points.length, 0), isComplete: true }
}

/**
 * Sanna San Borja: TG-E2 (semisótano) → TES-01 (piso 1) → TES-02 (piso 1) → TES-COC
 * (semisótano); TGN-2°PISO no tiene posición en el plano; TG-RT no tiene alimentador
 * conocido; el TFC-BAF no figura en los planos.
 */
export const SANNA_MODEL = model(
  [
    [11, 'Tablero TG-E2', 300],
    [12, 'TES-01', 120],
    [13, 'TES-02', 60],
    [14, 'TES-COC', 20],
    [15, 'TGN-2°PISO', 80],
    [16, 'Tablero General TG-RT', 50],
    [17, 'Tablero Fuerza y Control Bomba agua Fria (TFC-BAF)', 40],
  ],
  [12]
)

/** Oechsle Salaverry (sin planos de planta): TG-TR1 → TD-A1, TD-T1 y TTA-TR1 → TGE-TR1 → TDE-A1 y TF-ASC1. */
export const SALAVERRY_MODEL = model([
  [21, 'TG-TR1', 400],
  [22, 'TD-A1', 90],
  [23, 'TD-T1', 70],
  [24, 'TTA-TR1', 150],
  [25, 'TGE-TR1', 140],
  [26, 'TDE-A1', 60],
  [27, 'TF-ASC1', 25],
])
