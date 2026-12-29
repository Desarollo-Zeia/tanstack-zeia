# Consumption Yearly API (histórico anual de luz y agua)

Base URL: `https://api.energy.zeia.com.pe/api/v1`

Authentication: `Authorization: Token {token}` (lo agrega `apiFetch`).

Documentación completa del backend: `CONSUMPTION_YEARLY_API.md`. Aquí va lo que usa la app.

---

## Endpoints

```
GET /headquarter/{hq_id}/energy/consumption-yearly/
GET /enterprise/{enterprise_id}/energy/consumption-yearly/?headquarter_ids=67,68
GET /headquarter/{hq_id}/water/consumption-yearly/
GET /enterprise/{enterprise_id}/water/consumption-yearly/?headquarter_ids=199,200
```

| Parámetro | Dónde | Uso |
|---|---|---|
| `year` | todos | Filtra a un año. La app no lo manda en el pedido de datos: trae todos los años de una vez. |
| `year_type` | todos | `fiscal` = Año Toronto (nov–oct, etiquetado por año de cierre). Sin él, año calendario. Solo lo pide la cuenta de Scotiabank. |
| `headquarter_ids` | enterprise | Sedes separadas por coma. No puede venir vacío (400). Si una no es de la empresa, 404. |

Permisos: energía exige el módulo tarifario (`HasTarifarioModule`); sin él responde 403.

**Función:** `fetchConsumptionYearly(resource, scope, options?)` en `consumption-yearly.ts`.

```ts
fetchConsumptionYearly('energy', { kind: 'headquarter', headquarterId: 67 })
fetchConsumptionYearly('water', { kind: 'enterprise', enterpriseId: 3, headquarterIds: [199, 200] })
```

## Cómo se pide desde la app (`useConsumptionYearly`)

- **Una sede:** pedido directo a `/headquarter/{id}/...`. Trae la tarifa unitaria de cada mes.
- **Varias sedes:** primero un pedido chico (`/headquarter/{primera sede}/...?year=<año actual>`) solo para leer el
  `enterprise_id` del sobre; luego `/enterprise/{id}/...?headquarter_ids=…` con las sedes del filtro. El `enterprise_id`
  se guarda sin vencer (`staleTime: Infinity`).
- Los totales se recalculan una vez al día (05:30 de Lima): `staleTime` de 10 minutos.

> Limitación: si un usuario tuviera sedes de dos empresas, el pedido de varias sedes responde 404 (las sedes de otra
> empresa no están en la del primer pedido). Hoy la app asume una empresa por usuario.

## Respuesta

Tipos en `../types.ts` (copiados de la sección 12.1 del documento del backend).

```ts
interface ConsumptionYearlyResponse {
  enterprise_id: number
  headquarter_ids: number[]
  unit: 'kWh' | 'm³'
  available_years: number[]        // todos, aunque se filtre por year
  results: Array<{
    year: number
    consumption: number | null
    total_amount: number | null    // solo si queda en una moneda
    totals_by_currency: Record<string, number>
    months_with_cycle: number
    is_partial: boolean
    partial_reasons: string[]
    months: Array<{                // siempre 12, enero a diciembre
      month: number
      has_cycle: boolean
      has_totals: boolean
      consumption: number | null
      total_amount: number | null
      totals_by_currency: Record<string, number>
      partial_reasons: string[]
      period_start: string | null
      period_end: string | null
      totals_calculated_at: string | null
      // energía: active_energy_rate(+_currency, +_unit); agua: potable_rate(+_currency). Solo con una sede.
      periods?: Array<{            // solo con dos o más sedes, una por sede con ciclo ese mes
        headquarter_id: number
        headquarter_name: string | null
        period_start: string       // el ciclo de esa sede (el Mapa de Red del dashboard pide cada sede con los suyos)
        period_end: string
        consumption: number | null
        totals_by_currency: Record<string, number>
        is_current: boolean
      }>
    }>
  }>
}
```

## Reglas que respeta la UI

- `null` = sin dato: se muestra "—", nunca `0` (un 0 real sí llega como 0).
- El mes de un ciclo es el de su fecha de fin (un ciclo de agua del 16 ago al 15 sep cuenta en septiembre).
- Monedas: no se suman ni se convierten. La app usa la moneda con más monto como principal y muestra las demás aparte.
- Comparaciones con el año anterior: solo con los meses que tienen dato en los dos años (`compareSameMonths`).
- `partial_reasons` se traducen en `lib/yearly-format.ts` (`describePartialReasons`); nunca se muestra el código.
