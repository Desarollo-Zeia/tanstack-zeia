// Headquarters
export interface ElectricalPanel {
  id: number
  name: string
  is_active: boolean
  type: string
  threads: number
}

/** Departamento (ubicación) de la sede: p. ej. { id: 15, name: 'Lima' }. */
export interface HeadquarterDepartment {
  id: number
  name: string
}

export interface Headquarter {
  id: number
  name: string
  /** Nombre real de la sede, solo para reconocer su edificio. La UI muestra `name` (alias de la demo). */
  original_name?: string
  is_active: boolean
  /** `null` si la sede no tiene departamento asignado. Opcional: las respuestas antiguas no lo traen. */
  department?: HeadquarterDepartment | null
  electrical_panels: ElectricalPanel[]
  powers?: Array<{
    id: number
    power_installed: number | null
    power_contracted: number | null
    power_max: number | null
  }>
}

export interface HeadquartersResponse {
  count: number
  results: Headquarter[]
}

// Measurement Points
export interface MeasurementPoint {
  id: number
  name: string
  is_active: boolean
  channel: string
  type: string
  key: string
  capacity: string
  hardware: string | null
  location_reference: string
  installation_date: string | null
}

export interface Device {
  id: number
  name: string
  dev_eui: string
  measurement_points: MeasurementPoint[]
}

export interface PanelWithDevices {
  id: number
  name: string
  is_active: boolean
  type: string
  threads: number
  devices: Device[]
}

export interface MeasurementPointsResponse {
  count: number
  results: PanelWithDevices[]
}

// Device Measurement Points List
// Topología real del punto. Usar este campo (no `type`, que no distingue
// 3 hilos de 4 hilos) para saber si hay tensiones de fase y/o de línea.
export type MonitoringTopology = 'mono_1f' | 'three_phase_3w' | 'three_phase_4w'

export interface MeasurementPointThresholdRange {
  lower_threshold: number | null
  upper_threshold: number | null
  nominal_voltage?: number | null
}

// Banda de voltaje en voltios absolutos (no porcentajes)
export interface VoltageBand {
  lower_threshold: number
  upper_threshold: number
  nominal_voltage: number
}

// Las claves de primer nivel son históricas (nominal directo, compatibilidad).
// Para graficar usar `phase` (Ua/Ub/Uc/U) o `line` (Uab/Ubc/Uac):
// en 3F-4H `line` = nominal × √3.
export interface VoltageThresholds extends VoltageBand {
  phase: VoltageBand
  line: VoltageBand
}

export interface MeasurementPointThresholds {
  voltage?: VoltageThresholds | null
  current?: MeasurementPointThresholdRange | null
  power?: MeasurementPointThresholdRange | null
  energy?: MeasurementPointThresholdRange | null
}

export interface DeviceMeasurementPoint {
  id: number
  name: string
  is_active: boolean
  channel: string
  type: string
  key: string | null
  capacity: string
  // Tensión nominal del punto en V
  capacity_voltage: number | null
  monitoring_topology: MonitoringTopology | null
  hardware: string
  device: string
  dev_eui: string
  electrical_panel: string
  location_reference: string
  installation_date: string | null
  thresholds?: MeasurementPointThresholds | null
}

export interface DeviceMeasurementPointsListResponse {
  count: number
  next: string | null
  previous: string | null
  results: DeviceMeasurementPoint[]
}

// Favorite Points
export interface FavoritePoint {
  id: number
  name: string
  measurement_point: number
  enterprise_id: number
  energy_headquarter_id: number
  electrical_panel_id: number
}

export interface FavoritePointsResponse {
  results: FavoritePoint[]
}

// Consumption Distribution
export interface DateRange {
  type: string
  start_date: string
  end_date: string
}

export interface ConsumptionResult {
  measurement_point_id: number | null
  measurement_point_name: string
  device_name: string | null
  is_main: boolean
  is_active: boolean
  is_other_loads?: boolean
  description?: string
  consumption_kwh: number
  consumption_percentage: number
  channel: string | null
  type: string | null
  capacity: string | null
  hardware: string | null
  first_reading_value: number | null
  last_reading_value: number | null
  first_reading_time: string | null
  last_reading_time: string | null
}

export interface ConsumptionDistributionResponse {
  headquarter_id: number
  electrical_panel_id: number
  electrical_panel_name: string
  main_consumption_kwh: number
  total_measurement_points: number
  date_range: DateRange
  results: ConsumptionResult[]
}

// Readings
export interface ReadingDevice {
  id: number
  name: string
  model: string
  dev_eui: string
}

export interface ReadingIndicators {
  id: number
  values: Record<string, number>
  measurement_point_name: string
}

export interface Reading {
  created_at: string
  device: ReadingDevice
  indicators: ReadingIndicators
}

export interface ReadingsResponse {
  count: number
  next: string | null
  previous: string | null
  results: Reading[]
}

// Readings Graph
export interface ReadingGraphPoint {
  period: string
  first_reading: string
  last_reading: string
  indicator: string
  unit: string
  first_value: number
  last_value: number
  difference: number | null
  device: string
  measurement_point: string
}

// Readings Graph endpoint returns a plain array, not a wrapped response
export type ReadingsGraphResponse = ReadingGraphPoint[]

// Power Graph
export interface PowerChannelValue {
  measurement_point_name: string
  power_avg?: number
  power_peak?: number
  power?: number
}

export interface PowerGraphPoint {
  created_at: string
  device: string | null
  values_per_channel: PowerChannelValue[]
  unit: string
}

export interface PowerThresholds {
  power_max: number | null
  power_contracted: number | null
  power_installed: number | null
}

export interface PowerGraphResponse {
  power_thresholds: PowerThresholds
  results: PowerGraphPoint[]
}

// Unbalanced Current Counters Graph
export interface UnbalancedCurrentCounter {
  date: string
  unbalanced_count: number
}

export interface UnbalancedCurrentCountersItem {
  measurement_point: {
    measurement_point_id: number
    measurement_point_name: string
  }
  device: {
    device_id: number
    device_name: string
    dev_eui: string
  }
  date_range: {
    date_after: string
    date_before: string
  }
  results: UnbalancedCurrentCounter[]
}

export type UnbalancedCurrentCountersResponse = UnbalancedCurrentCountersItem[]

// Most Three Unbalanced Measurement Points
export interface TopUnbalancedMeasurementPoint {
  measurement_point_id: number
  measurement_point_name: string
  total_readings: number
  current_unbalanced: number
  voltage_unbalanced: number
  total_unbalanced: number
}

export interface MostThreeUnbalancedResponse {
  date: string
  top_unbalanced_measurement_points: TopUnbalancedMeasurementPoint[]
}

// Readings Graph Especific (Comparador por Día)
export interface ReadingsGraphEspecificEntry {
  time: string
  indicator: string
  unit: string
  value: number
  difference: number | null
  device: string
  measurement_point: string
  unit_cost: string
  value_cost: number
}

export type ReadingsGraphEspecificData = Record<string, ReadingsGraphEspecificEntry[]>
export type ReadingsGraphEspecificResponse = ReadingsGraphEspecificData[]

// Alerts (latest by subtype)
export interface AlertItem {
  id: number
  indicator_name: string
  subindicator_name: string
  origin: string
  date: string
  time: string
  limit: number | null
  value: number
  device_id: number
  device_name: string
  measurement_point_id: number
  measurement_point_name: string
  status: string
  alert_status: string
  notes: string
}

export interface AlertsLatestBySubtypeResponse {
  today_count: number
  results: AlertItem[]
}

export interface AlertsHistoryResponse {
  count: number
  results: AlertItem[]
}

// Rate Consumption (Consumo Tarifario)
export interface RateConsumptionBreakdown {
  total: number
  peak: number
  off_peak: number
  unit: string
}

export interface RateConsumptionResponse {
  consumption: RateConsumptionBreakdown
  cost: RateConsumptionBreakdown
  first_value: number
  last_value: number
  date_first_value: string
  date_last_value: string
}

export interface RateConsumptionDateRangeResponse {
  consumption: RateConsumptionBreakdown
  cost: RateConsumptionBreakdown
}

export interface ConsumptionCycleDetailResponse {
  power_contracted: number
  electrical_panel_type: string
  energy_provider: string | null
  supply_number: string | null
  // null cuando la sede no tiene un ciclo de facturación vigente
  billing_cycle_start: string | null
  billing_cycle_end: string | null
  ratedays: number | null
  totalratedays: number | null
}

export interface ChargeItem {
  description: string
  cargo: {
    value: number
    unit: string
  }
  consumption: {
    value: number
    unit: string
  }
  billed: {
    value: number
    unit: string
  }
}

export interface BillingData {
  billing_data_type: string
  billing_cycle_start: string
  billing_cycle_end: string
}

export interface RateConsumptionDetailTariffResponse {
  billing_data: BillingData
  charges: ChargeItem[]
  total: number
  unit_cost: string
  unit_energy: string
  unit_power: string
}

// Tariff PDFs
export interface TariffPdf {
  id: number
  title: string
  pdf_url: string
}

export interface TariffPdfsResponse {
  data: TariffPdf[]
}

// Billing Calculate (Cálculo de Facturación)
// Los campos numéricos pueden llegar en null (p.ej. ciclo sin lecturas)
export interface BillingCalculateEnergyDetails {
  consumption: number | null
  unit: string
  rate: number | null
  rate_unit: string | null
}

export interface BillingCalculatePowerDetails {
  max_power: number | null
  max_power_datetime: string | null
  rate: number | null
  rate_unit: string | null
}

export interface BillingCalculateReactiveDetails {
  consumption: number | null
  active_energy_consumption: number | null
  threshold_percent: number | null
  excess_consumption: number | null
  unit: string
  rate: number | null
  rate_unit: string | null
}

export type BillingCalculateDetails =
  | BillingCalculateEnergyDetails
  | BillingCalculatePowerDetails
  | BillingCalculateReactiveDetails

export interface BillingCalculateItem {
  code: string
  name: string
  // null cuando no se pudo calcular el importe (p.ej. sin consumo registrado)
  value: number | null
  currency: string
  details: BillingCalculateDetails | null
}

export interface BillingCalculateResponse {
  headquarter_id: number
  start_date: string
  end_date: string
  results: BillingCalculateItem[]
  // Populados solo si todos los cargos son de una única moneda; null si son mixtas
  total_amount: number | null
  currency: string | null
  totals_by_currency: Record<string, number>
}

// Billing Cycles (Ciclos de Facturación)
export interface BillingCycleItem {
  id: number
  energy_headquarter: number
  // Etiqueta del ciclo enviada por el backend (p.ej. "Octubre 2026")
  name: string
  start_date: string
  end_date: string
  is_current: boolean
  billing_type: string
}

export interface BillingCyclesResponse {
  count: number
  results: BillingCycleItem[]
}

// COES Peak Demand Range
export interface PeakDemandRangeResponse {
  date: string
  hour_start: string
  hour_end: string
  description: string
}

// Imbalanced Events (current / voltage)
export interface ImbalancedEvent {
  id: number
  created_at: string
  device: {
    name: string
    dev_eui: string
  }
  values_per_channel: Array<{
    channel: number
    values: Record<string, number>
  }>
  balance_status: string
  cuf_percentage: number
}

export interface ImbalancedEventsResponse {
  count: number
  next: string | null
  previous: string | null
  results: ImbalancedEvent[]
}
