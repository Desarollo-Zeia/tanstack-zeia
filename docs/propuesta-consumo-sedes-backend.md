# Propuesta para el backend de energía: consumo de todos los tableros en un solo pedido

Para el equipo de backend. **Estado: propuesta.** Nada de esto está implementado.

Revisado contra el código del backend de energía (`gitlab.com/zeia2/energy`, rama `main`, commit `69cb147`). Los números de línea citados son de ese commit.

## Problema

El Mapa de Red muestra los kWh de cada tablero y de cada punto de monitoreo. Hoy el único endpoint que los da es por tablero:

```
GET /headquarter/{headquarter_id}/electrical_panel/{panel_id}/consumption-distribution/?date_after=&date_before=
```

Vista: `ConsumptionDistributionByMeasurementPointsAPI`, `apps/enterprises/api/v1/views.py:324`.

En la vista «Todas las sedes» del mapa, el frontend hace **un pedido por cada tablero activo de cada sede**. Con 5 sedes y 20 tableros son 20 pedidos. El frontend los manda de a 4 para no saturar el servidor, así que el usuario espera unas 5 tandas antes de ver el mapa completo. Con los períodos de varios días son el triple: el frontend parte el rango en tres tramos (días anteriores, ayer y anteayer, hoy) para guardar en el navegador los que ya no cambian.

Dentro de cada pedido, `get_consumption_difference` hace 1 consulta de agregación y hasta 2 consultas más **por punto de monitoreo**: la primera y la última lectura del rango. Un tablero con 10 puntos son unas 21 consultas a `Reading`.

## Objetivo

- Un solo pedido trae el consumo de todos los tableros activos de las sedes pedidas.
- Los números son **idénticos** a los del endpoint por tablero. El frontend guarda cada tablero en caché con la misma clave que usa hoy y mezcla las dos fuentes, así que no pueden diferir.
- La cantidad de consultas a `Reading` no crece con la cantidad de puntos.

## Endpoint

```
GET /user/consumption-distribution/?headquarter_ids=12,15,18&date_after=2026-06-01&date_before=2026-06-10
```

Va bajo `/user/`, como `/user/headquarters/`, porque el frontend no conoce el `enterprise_id`: `/user/headquarters/` no lo devuelve. Con un endpoint bajo `/enterprise/{id}/` el mapa tendría que hacer antes otro pedido solo para averiguarlo, que es lo que hoy hace el Dashboard General con `consumption-yearly`. Ver «Por confirmar».

| Parámetro | Obligatorio | Uso |
|---|---|---|
| `headquarter_ids` | sí | Sedes separadas por coma. Vacío o con un valor que no es entero positivo: 400. |
| `date_after` | sí | `YYYY-MM-DD`. Inicio del rango, desde las 00:00. |
| `date_before` | sí | `YYYY-MM-DD`. Fin del rango, inclusive (hasta las 23:59:59.999999), igual que hoy. |

No hace falta `this_week` ni `this_month`: el frontend siempre manda las fechas.

**Permisos:** las mismas que el endpoint por tablero. Cada sede tiene que ser de una empresa del usuario (`request.user.enterprise_roles`). Si alguna no lo es, 404 para todo el pedido, sin decir cuál (no se revela qué sedes existen).

**Tableros incluidos:** los tableros activos (`ElectricalPanel.is_active = True`) de cada sede pedida. Es lo mismo que hoy pide el frontend, uno por uno.

## Respuesta

```json
{
  "date_range": { "type": "custom", "start_date": "2026-06-01", "end_date": "2026-06-10" },
  "panels": [
    {
      "headquarter_id": 12,
      "electrical_panel_id": 101,
      "electrical_panel_name": "TG-01",
      "main_consumption_kwh": 1520.4,
      "total_measurement_points": 6,
      "date_range": { "type": "custom", "start_date": "2026-06-01", "end_date": "2026-06-10" },
      "results": [
        {
          "measurement_point_id": 75,
          "measurement_point_name": "Medidor general",
          "device_name": "EM-01",
          "is_main": true,
          "is_active": true,
          "consumption_kwh": 1520.4,
          "consumption_percentage": 100.0,
          "channel": "1",
          "type": "...",
          "capacity": "...",
          "hardware": "...",
          "first_reading_value": 10234.5,
          "last_reading_value": 11754.9,
          "first_reading_time": "2026-06-01T00:00:12-05:00",
          "last_reading_time": "2026-06-10T23:59:40-05:00"
        }
      ]
    }
  ],
  "errors": [
    {
      "headquarter_id": 15,
      "electrical_panel_id": 140,
      "electrical_panel_name": "TGE-TR1",
      "status": 400,
      "detail": "Main measurement point has no consumption data for the selected period (2026-06-01 to 2026-06-10)"
    }
  ]
}
```

Reglas:

- **Cada elemento de `panels` es exactamente el cuerpo que hoy devuelve el endpoint por tablero con 200.** Mismos campos, mismo redondeo, mismo orden de `results` (el medidor principal primero y después por porcentaje, de mayor a menor). Incluye el caso de un tablero sin puntos activos, que hoy responde 200 con `detail` y `results: []`.
- **Cada tablero que hoy respondería 400 va en `errors`**, con el `status` y el `detail` que devolvería: sin medidor principal (`Main measurement point not found`) o con el principal sin consumo en el período. Un tablero con error no hace fallar a los demás.
- El pedido completo responde 200 aunque todos los tableros estén en `errors`. Solo responde 400 por parámetros inválidos y 404 por permisos.
- La fila «Otros» (`is_other_loads`) se sigue armando solo para los tableros 4 y 35, como hoy (`views.py:650`). Cambiar esa regla es otra discusión (B11 en `propuesta-facturas-backend.md`). Si cambia, tiene que cambiar en los dos endpoints a la vez.
- Mismo cálculo de kWh: última lectura menos primera dentro del rango, con `EPpos` más `EPneg`, y nunca negativo. No hay que corregirlo en este endpoint aunque no cuadre con la facturación (B12 en `propuesta-facturas-backend.md`). Si se corrige, en los dos a la vez.

## Implementación sugerida

### 1. Sacar el cálculo a una función compartida

Mover el cuerpo de `get` y `get_consumption_difference` a una función de servicio, por ejemplo `apps/enterprises/services/consumption_distribution.py`:

```python
def panel_distributions(panels, start_date, end_date, date_info):
    """
    Devuelve (bodies, errors): el cuerpo de cada tablero, igual al del endpoint
    por tablero, y los tableros que hoy responderían 400.
    """
```

El endpoint por tablero la llama con un solo tablero y devuelve su cuerpo o su error. Así los dos endpoints no se pueden separar con el tiempo.

### 2. Leer las lecturas de todos los puntos juntas

En lugar de buscar la primera y la última lectura punto por punto, dos consultas para todos los puntos de todos los tableros. Producción usa PostgreSQL (`config/settings/production.py`), así que se puede usar `DISTINCT ON`:

```python
base = Reading.objects.filter(
    measurement_point_id__in=mp_ids,
    created_at__gte=start_date,
    created_at__lt=end_date,
).filter(Q(EPpos_value__isnull=False) | Q(EPneg_value__isnull=False))

fields = ('measurement_point_id', 'EPpos_value', 'EPneg_value', 'created_at')

first = base.order_by('measurement_point_id', 'created_at').distinct('measurement_point_id').values(*fields)
last = base.order_by('measurement_point_id', '-created_at').distinct('measurement_point_id').values(*fields)
```

Resultado: 2 consultas a `Reading` por pedido, sin importar cuántos tableros y puntos haya. Más las consultas chicas de sedes, tableros y puntos (con `select_related('device')`).

Ojo con el caso de una sola lectura en el rango: hoy la primera y la última son la misma y el consumo da 0. Con estas dos consultas pasa lo mismo, pero conviene cubrirlo con una prueba.

### 3. Índice para esas consultas

`Reading` no tiene un índice por `(measurement_point, created_at)`. Solo tiene uno por `(device, created_at)` con `P_value` no nulo (`apps/readings/models.py`, `idx_reading_device_created`). Las dos consultas de arriba, y también las del endpoint actual, se beneficiarían de:

```python
models.Index(
    fields=['measurement_point', 'created_at'],
    name='idx_reading_mp_created_energy',
    condition=Q(EPpos_value__isnull=False) | Q(EPneg_value__isnull=False),
)
```

`Reading` es una tabla grande: crear el índice con `AddIndexConcurrently` (`django.contrib.postgres.operations`) en una migración con `atomic = False`, para no bloquear las escrituras de los medidores.

### 4. Límites

- Máximo de sedes por pedido: 50, por ejemplo. Más que eso, 400. El frontend nunca pide más sedes que las del usuario.
- Máximo de rango: el mismo que tenga hoy el endpoint por tablero (no tiene). El mapa pide como mucho un ciclo de facturación o un rango elegido a mano.

## Pruebas sugeridas

- **Igualdad con el endpoint actual:** para una sede con varios tableros y un rango fijo, cada elemento de `panels` es igual, campo por campo, a la respuesta del endpoint por tablero con el mismo rango. Cada elemento de `errors` corresponde a un tablero que hoy responde 400 con el mismo `detail`.
- Un tablero sin medidor principal y otro con el principal en 0 van en `errors`, y los demás tableros llegan bien.
- Un tablero sin puntos activos va en `panels` con `detail` y `results: []`.
- Una sede de otra empresa en `headquarter_ids`: 404.
- `headquarter_ids` vacío o con texto: 400.
- Un punto con una sola lectura en el rango: consumo 0.
- Cantidad de consultas: con `assertNumQueries`, la misma para 2 tableros que para 20.

## Cambios en el frontend (los hace el equipo de la SPA)

- Una función `fetchSedesConsumptionDistribution(headquarterIds, dateAfter, dateBefore)` en `src/features/dashboard/api/`.
- En «Todas las sedes» (`use-company-network.ts`), un solo pedido por tramo del rango en lugar de uno por tablero. Al llegar la respuesta, cada tablero se guarda en la caché con la clave que usa hoy, así el mapa de cada sede abre al instante.
- El mapa de una sede (`use-network-map.ts`) puede usar el mismo endpoint con una sola sede.
- Mientras el endpoint no exista en producción (404 de la ruta), el frontend sigue con los pedidos por tablero.

## Por confirmar

- **La ruta.** `/user/consumption-distribution/` evita un pedido extra en el frontend. La alternativa coherente con `consumption-yearly` es `/enterprise/{enterprise_id}/consumption-distribution/?headquarter_ids=`, pero entonces conviene que `/user/headquarters/` devuelva el `enterprise_id` de cada sede. Si un usuario tiene sedes de dos empresas, la ruta bajo `/user/` lo resuelve sin cambios. La de empresa necesitaría un pedido por empresa.
- **`billing-calculate` tiene el mismo problema:** el mapa hace un pedido por sede para la capa Costo. Si se acepta esta propuesta, conviene una versión por varias sedes con la misma forma (`panels`/`errors` → `headquarters`/`errors`).
