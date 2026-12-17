# Water API Endpoints

Base URL: `https://api.energy.zeia.com.pe/api/v1`

Authentication: `Authorization: Token {token}` header required for all endpoints.
Endpoints con datos de agua requieren `is_user_water_monitoring: true`.

---

## 1. Water Headquarters (Sedes y Tuberías)

```
GET /user/water-headquarters/
```

Returns all water headquarters (sedes) accessible to the user, including their water pipes.

**Response:** `WaterHeadquartersResponse` (see `src/features/water/types.ts`)

```typescript
interface WaterHeadquartersResponse {
  count: number
  results: Array<{
    id: number
    name: string
    is_active: boolean
    // Departamento (ubicación) de la sede; null si no tiene uno asignado.
    // La misma sede puede traerlo en energía y no en agua: los dashboards anuales usan el que exista.
    department: { id: number; name: string } | null
    water_pipes: Array<{
      id: number
      name: string
      is_active: boolean
      is_main: boolean
    }>
  }>
}
```

---

## 2. Water Measurement Points by Water Pipe

```
GET /headquarter/{headquarter_id}/water_pipe/{water_pipe_id}/measurement_points_water/list/?page=1&page_size=100
```

Returns the paginated list of water measurement points for a specific water pipe.

**Path params:**
- `headquarter_id` (number, required)
- `water_pipe_id` (number, required)

**Query params:**
- `page` (integer, default `1`)
- `page_size` (integer, default `10`; the frontend requests `100` to load all points for selectors)

**Response:** `WaterMeasurementPointsResponse` (see `src/features/water/types.ts`)

```typescript
interface WaterMeasurementPointsResponse {
  count: number
  next: string | null
  previous: string | null
  results: Array<{
    id: number
    name: string
    is_active: boolean
    is_main: boolean
    water_pipe: string
  }>
}
```

---

## 3. Water Consumption Summary (KPIs)

```
GET /water_pipe/{water_pipe_id}/consumption-summary/
```

Calculates today's consumption, current month consumption, and monthly daily average (liters), using only active measurement points and baseline logic (`last_value - baseline`, min 0).

**Path params:**
- `water_pipe_id` (number, required)

**Response:** `WaterConsumptionSummary` (see `src/features/water/types.ts`)

```typescript
interface WaterConsumptionSummary {
  water_pipe_id: number
  water_pipe_name: string
  today_consumption_litros: number
  month_consumption_litros: number
  month_average_daily_litros: number
  date_range: {
    today: string
    month_start: string
    month_end: string
  }
}
```

---

## 4. Water Consumption Distribution (Donut / Desglose)

```
GET /water_pipe/{water_pipe_id}/consumption-distribution/?date_after={YYYY-MM-DD}&date_before={YYYY-MM-DD}
```

Returns total consumption in liters and the percentage participation of each measurement point against the main point (`is_main=True`).

**Path params:**
- `water_pipe_id` (number, required)

**Query params:**
- `date_after` (string) — format `YYYY-MM-DD`
- `date_before` (string) — format `YYYY-MM-DD`

**Error cases (400):** no main measurement point, or main point has no consumption data for the period.
**Empty:** `200 OK` with empty `results` when no active points exist.

**Response:** `WaterDistributionResponse` (see `src/features/water/types.ts`)

```typescript
interface WaterDistributionResponse {
  water_pipe_id: number
  water_pipe_name: string
  main_consumption_litros: number
  total_measurement_points: number
  date_range: {
    type: string
    start_date: string
    end_date: string
  }
  results: Array<{
    measurement_point_water_id: number | null
    measurement_point_water_name: string
    dev_eui: string | null
    is_main: boolean
    is_active: boolean
    consumption_litros: number
    consumption_percentage: number
    first_reading_value: number | null
    last_reading_value: number | null
    first_reading_time: string | null
    last_reading_time: string | null
    is_highest: boolean
  }>
}
```

---

## 5. Water Readings Graph

```
GET /headquarter/{headquarter_id}/water_pipe/{water_pipe_id}/measurement_point_water/{measurement_point_id}/readings/graph?last_by=day&weekday={1,2,3,4,5}&date_after={YYYY-MM-DD}&date_before={YYYY-MM-DD}&indicador={indicador}
```

Returns aggregated time-series readings for a plot.

**Usado por:**
- Panel Dashboard (`last_by=day` + `weekday` fijo, según el toggle de días).
- Análisis por Indicador (`last_by=day` u `hour`, sin `weekday`).

**Path params:**
- `headquarter_id` (number, required)
- `water_pipe_id` (number, required)
- `measurement_point_id` (number, required)

**Query params:**
- `indicador` (string, default `consumo_litros`) — `consumo_litros` | `consumo_m3` | `litros_por_pulso`
- `last_by` (string, default `day`) — `minute` | `15min` | `30min` | `hour` | `day` | `week` | `month`
- `weekday` (string, optional, comma-separated) — ISO 8601 days (`1`=Monday … `7`=Sunday); omitted means all days
- `date_after` / `date_before` (string) — format `YYYY-MM-DD`

**Response:** `WaterReadingsGraphResponse` (see `src/features/water/types.ts`)

```typescript
type WaterReadingsGraphResponse = Array<{
  period: string
  first_reading: string
  last_reading: string
  indicator: string
  unit: string
  first_value: number
  last_value: number
  difference: number | null
  measurement_point: string
}>
```

---

## 6. Water Readings Table (Análisis por Indicador)

```
GET /headquarter/{headquarter_id}/water_pipe/{water_pipe_id}/measurement_point_water/{measurement_point_id}/readings?indicador={indicador}&date_after={YYYY-MM-DD}&date_before={YYYY-MM-DD}&page={page}&page_size={page_size}
```

Returns the paginated list of raw water readings for a measurement point (newest first).

**Path params:**
- `headquarter_id` (number, required)
- `water_pipe_id` (number, required)
- `measurement_point_id` (number, required)

**Query params (all optional):**
- `indicador` (string) — `consumo_litros` | `consumo_m3` | `litros_por_pulso`; when omitted, `values` includes all three
- `date_after` / `date_before` (string) — format `YYYY-MM-DD` (evaluated in Peru time; `date_before` is exclusive, includes the whole day)
- `hour_after` / `hour_before` (string) — e.g. `08:00`
- `weekday` (string, comma-separated) — ISO 8601 days
- `last_days` (integer) — only `7`, `15` or `30`
- `page` (integer, default `1`) / `page_size` (integer, default `10`)

**Response:** `WaterReadingsResponse` (see `src/features/water/types.ts`)

```typescript
interface WaterReadingsResponse {
  count: number
  next: string | null
  previous: string | null
  results: Array<{
    created_at: string
    indicators: {
      id: number
      measurement_point_name: string
      values: Record<string, number>
    }
  }>
}
```

---

## 7. Water Day Comparison (Comparación por Día)

```
GET /headquarter/{headquarter_id}/water_pipe/{water_pipe_id}/measurement_point_water/{measurement_point_id}/readings/graph-especific?last_by={hour|day}&date_after={YYYY-MM-DD}&date_before={YYYY-MM-DD}&weekday={1,2,3,4,5}
```

Devuelve el consumo de agua del punto de medición **agrupado por fecha** (`YYYY-MM-DD`) y, dentro de cada fecha, **por hora del día**. Cuando hay 2 o más fechas con datos en modo horario, agrega el perfil **`habitual`**: el promedio de consumo por hora a lo largo de las fechas consultadas.

**Usado por:** Comparación por Día (`/energia/water/dashboard/comparador`).

**Path params:**
- `headquarter_id` (number, required)
- `water_pipe_id` (number, required)
- `measurement_point_id` (number, required)

**Query params:**
- `last_by` (string, default `hour`) — se recomienda `hour` y `day`
- `weekday` (string, optional, comma-separated) — ISO 8601 days
- `date_after` / `date_before` (string) — format `YYYY-MM-DD`

> ⚠️ **El indicador es fijo**: siempre devuelve `consumo_litros` (litros). No existe el parámetro `indicador`.

**Response** (ver documentación completa externa en `WATER_DAY_COMPARISON_API.md`:

```typescript
type WaterDayComparisonResponse = Array<Record<string, WaterDayComparisonEntry[]>>
// Claves: fechas "YYYY-MM-DD" y, cuando aplica, "habitual"
// WaterDayComparisonEntry: { time, indicator, unit, value, is_average, device, measurement_point, sample_count? }
```

---

## 8. Water Readings Report (Descarga XLSX/CSV)

```
GET /headquarter/{headquarter_id}/water_pipe/{water_pipe_id}/measurement_point_water/{measurement_point_id}/readings/report?date_after={YYYY-MM-DD}&date_before={YYYY-MM-DD}&file_format={csv|xlsx}
```

Descarga el reporte de lecturas de un punto de medición de agua como archivo binario (no JSON). Se consume con `downloadExcelFile` (helper compartido en `src/features/dashboard/api/alerts/shared/download.ts`), que agrega el header `Authorization: Token {token}` y dispara la descarga en el navegador.

**Usado por:** Análisis por Indicador Agua (`/energia/water/dashboard/home`) — botón de descarga en `WaterHomeFilters`.

**Path params:**
- `headquarter_id` (number, required)
- `water_pipe_id` (number, required)
- `measurement_point_id` (number, required)

**Query params:**
- `date_after` (string) — format `YYYY-MM-DD`
- `date_before` (string) — format `YYYY-MM-DD`
- `file_format` (string) — `csv` | `xlsx`

**Implementación:** `downloadWaterReadingsReport()` en `src/features/water/api/water-download-report.ts`. El filename se construye como `{nombre_del_punto}_{dd-mm-yy}_{dd-mm-yy}.{format}` (espacios reemplazados por `_`).

---

## 9. Water Billing Cycles (Ciclos de Facturación de Agua)

```
GET /headquarter/{headquarter_id}/water/billing-cycles/
```

Devuelve los ciclos de facturación de agua de una sede. El ciclo con `is_current: true` es el vigente: es el mes por defecto del tab Mensual y el ciclo que usa `WaterBillingDetailTable`. La lista completa alimenta `WaterMonthlyBillingChart` y los selectores de `WaterBillingComparison`.

**Usado por:** Consumo Tarifario Agua (`/energia/water/dashboard/tarifario`).

**Path params:**
- `headquarter_id` (number, required)

**Implementación:** `fetchWaterBillingCycles()` en `src/features/water/api/water-billing-cycles.ts` (hook `useWaterBillingCycles`).

**Response:** `WaterBillingCyclesResponse` (see `src/features/water/types.ts`)

```typescript
interface WaterBillingCycleItem {
  id: number
  energy_headquarter: number
  name: string        // etiqueta del ciclo enviada por el backend, p.ej. "Octubre 2026"
  start_date: string  // formato YYYY-MM-DD
  end_date: string    // formato YYYY-MM-DD
  is_current: boolean
  billing_type: string  // 'water'
}

interface WaterBillingCyclesResponse {
  count: number
  results: WaterBillingCycleItem[]
}
```

Ejemplo de respuesta:

```json
{
  "count": 2,
  "results": [
    {
      "id": 30,
      "energy_headquarter": 200,
      "name": "Octubre 2026",
      "start_date": "2026-09-30",
      "end_date": "2026-10-29",
      "is_current": true,
      "billing_type": "water"
    },
    {
      "id": 28,
      "energy_headquarter": 200,
      "name": "Septiembre 2026",
      "start_date": "2026-09-04",
      "end_date": "2026-09-29",
      "is_current": false,
      "billing_type": "water"
    }
  ]
}
```

> **Nota:** `name` es la etiqueta visible del ciclo. La UI la muestra vía `getWaterCycleLabel()` (`src/features/water/lib/water-billing-format.ts`, re-export de `getCycleLabel()`) en los selectores del comparador, la gráfica mensual (el eje usa sus 3 primeras letras), el desglose y el hero. No se deriva de `start_date` porque un ciclo puede empezar el último día del mes anterior (`start_date: "2026-09-30"` → `name: "Octubre 2026"`). Si `name` falta o viene vacío, se usa como respaldo el mes de `start_date`.
