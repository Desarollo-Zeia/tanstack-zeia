import type { ConsumptionDistributionResponse, Headquarter } from '@/features/dashboard/types'
import type { CurrencyCost, EnergyCharges } from '@/features/dashboard/lib/network-cost'
import { scheduleMapRequest, type RequestPriority } from '@/features/dashboard/lib/map-request-queue'
import { fetchWaterConsumptionDistribution } from '@/features/water/api/water-consumption-distribution'
import { fetchWaterBillingCalculate } from '@/features/water/api/water-billing-calculate'
import type { WaterBillingCalculateResponse, WaterDistributionResponse, WaterHeadquarter } from '@/features/water/types'

/**
 * La red de agua en el Mapa de Red del Dashboard General: el mismo diagrama que la
 * eléctrica, con cada tubería en el lugar de un tablero y sus puntos debajo. Aquí
 * se pasan los datos de agua a la forma que usa el mapa (`network-map.ts`).
 */

const LITERS_PER_M3 = 1000
const toM3 = (liters: number) => (Number.isFinite(liters) ? liters / LITERS_PER_M3 : 0)

/** Las sedes de agua con la forma de las de luz: sus tuberías en el lugar de los tableros. */
export function waterNetworkHeadquarters(sedes: WaterHeadquarter[]): Headquarter[] {
  return sedes.map((sede) => ({
    id: sede.id,
    name: sede.name,
    is_active: sede.is_active,
    department: sede.department ?? null,
    electrical_panels: (sede.water_pipes ?? []).map((pipe) => ({
      id: pipe.id,
      name: pipe.name,
      is_active: pipe.is_active,
      // Lo que dice la tarjeta de la tubería en el mapa de una sede.
      type: pipe.is_main ? 'Tubería principal' : 'Tubería',
      threads: 0,
    })),
  }))
}

/** El consumo de una tubería con la forma del de un tablero, en m³ (la API lo da en litros). */
export function waterDistributionAsNetwork(sedeId: number, data: WaterDistributionResponse): ConsumptionDistributionResponse {
  return {
    headquarter_id: sedeId,
    electrical_panel_id: data.water_pipe_id,
    electrical_panel_name: data.water_pipe_name,
    main_consumption_kwh: toM3(data.main_consumption_litros),
    total_measurement_points: data.total_measurement_points,
    date_range: data.date_range,
    results: (data.results ?? []).map((row) => ({
      measurement_point_id: row.measurement_point_water_id,
      measurement_point_name: row.measurement_point_water_name,
      device_name: null,
      is_main: row.is_main,
      is_active: row.is_active,
      is_other_loads: row.measurement_point_water_id == null,
      consumption_kwh: toM3(row.consumption_litros),
      consumption_percentage: row.consumption_percentage,
      channel: null,
      type: 'agua',
      capacity: null,
      hardware: null,
      first_reading_value: row.first_reading_value,
      last_reading_value: row.last_reading_value,
      first_reading_time: row.first_reading_time,
      last_reading_time: row.last_reading_time,
    })),
  }
}

/**
 * Los cargos de agua que dependen del volumen (agua potable, alcantarillado): son
 * los que traen el consumo del período en `details`. Los que no tienen tarifa
 * (`details: null`) o no se pudieron calcular (`value: null`) no entran.
 */
export function extractWaterCharges(response: WaterBillingCalculateResponse | undefined): EnergyCharges {
  const charges: EnergyCharges['charges'] = []
  for (const item of response?.results ?? []) {
    const details = item.details
    if (item.value == null || !Number.isFinite(item.value) || details?.consumption == null) continue
    charges.push({ code: item.code, name: item.name, currency: item.currency, value: item.value, consumptionKwh: null })
  }
  return { charges }
}

/**
 * Cargos de agua de la sede por moneda. Todos cobran sobre el mismo volumen, así que
 * no hay un precio por m³ que sumar cargo por cargo: cada tubería y punto se lleva la
 * parte del gasto que le toca por sus m³ (`allocateEnergyCost` sin precio reparte así).
 */
export function summarizeWaterCost(charges: EnergyCharges | null | undefined): CurrencyCost[] {
  const byCurrency = new Map<string, number>()
  for (const charge of charges?.charges ?? []) {
    byCurrency.set(charge.currency, (byCurrency.get(charge.currency) ?? 0) + charge.value)
  }
  return [...byCurrency.entries()]
    .map(([currency, amount]) => ({ currency, amount, pricePerKwh: null }))
    .sort((a, b) => b.amount - a.amount)
}

interface WaterFetchContext {
  priority: RequestPriority
  signal?: AbortSignal
}

/**
 * Consumo de una tubería en un rango, en un solo pedido. No se arma por partes como
 * el de los tableros: la API responde 400 si el punto principal no tiene datos en el
 * período, y un tramo corto (p. ej. hoy) haría fallar la tubería entera.
 */
export function loadPipeConsumption(
  sedeId: number,
  pipeId: number,
  start: string,
  end: string,
  ctx: WaterFetchContext
): Promise<ConsumptionDistributionResponse> {
  return scheduleMapRequest(
    ctx.priority,
    async () => waterDistributionAsNetwork(sedeId, await fetchWaterConsumptionDistribution(pipeId, start, end)),
    ctx.signal
  )
}

/**
 * Cargos de agua de un ciclo, con sus fechas exactas: como en la luz, así el backend
 * usa la tarifa guardada en el ciclo, la misma de los totales de la gráfica.
 */
export function loadCycleWaterCharges(sedeId: number, cycleStart: string, cycleEnd: string, ctx: WaterFetchContext): Promise<EnergyCharges> {
  return scheduleMapRequest(
    ctx.priority,
    async () => extractWaterCharges(await fetchWaterBillingCalculate(sedeId, cycleStart, cycleEnd)),
    ctx.signal
  )
}
