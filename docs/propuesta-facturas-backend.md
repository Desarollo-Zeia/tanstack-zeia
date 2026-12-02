# Propuesta para el backend de energía: facturas, dinero por punto y asistente IA

Para el equipo de backend. **Estado: propuesta.** Nada de esto está implementado.

Revisado contra el código del backend de energía (`gitlab.com/zeia2/energy`, rama `main`, commit `69cb147`): Django 4.2.19, DRF 3.15.2, Celery 5.4. Los números de línea citados son de ese commit. Este archivo puede copiarse a `docs/` del repositorio `energy`.

**Probado en un prototipo.** Las fases 1, 2 y 3 están armadas en Python/Django en `zeia-ia-v2/backend/` (ver su `README.md`). El prototipo lee la copia local de la base de energía en solo lectura y guarda lo nuevo en SQLite. Se probó con la factura real de Kallpa de junio 2026 de Salaverry (sede 67): el parser lee todas las líneas, las 8 validaciones pasan, y puntos + cargos de sede cuadran al céntimo con la factura (US$ 15,283.67 y S/ 56,252.80 con IGV). Los resultados de esa prueba están en "Problemas encontrados".

## Objetivo

- El cliente ve cuánto le cuesta cada punto de medición, con montos que cuadran con su factura.
- El asistente IA responde sobre consumo y dinero con los mismos números que la plataforma, y solo con datos de las sedes del usuario.
- Cada factura se lee una sola vez. Sus números verificados se muestran al instante, sin abrir el PDF y sin IA.
- Solo el equipo de ZEIA sube facturas (por ahora). El cliente solo las ve.
- Los montos se muestran como en la factura: dólares y soles por separado. Nunca se suman entre sí ni se convierten.

## Plan

| Fase | Qué | Depende de |
|---|---|---|
| 1 | Facturas: archivo privado, lectura automática, revisión en el admin, endpoints | Nada |
| 2 | Dinero por punto: `is_main` y `fed_by` en tableros, endpoint `billing-allocation` | Fase 1 para montos reales; sin factura entrega un estimado |
| 3 | Asistente IA dentro de este backend (app nueva `apps/assistant`) | Puede empezar en paralelo con herramientas de consumo; las de dinero llegan con las fases 1 y 2 |
| 4 | Estimado más cercano a la factura: demanda de 15 minutos, VAD, una sola regla de tarifa | Nada |
| 5 | Correcciones encontradas en la revisión | Nada |

## Problemas encontrados

Todo lo que apareció al revisar el código y al probar el prototipo con datos reales. Cada fila dice qué fase lo resuelve.

### A. Medición en Salaverry (sede 67), junio 2026

Estos problemas no son de código: son de la configuración de la sede y de los medidores. Hay que resolverlos con quien conoce la instalación, no en el backend.

| # | Problema | Datos | Efecto | Qué hacer |
|---|---|---|---|---|
| A1 | Los medidores generales registran solo una parte de lo que cobra Kallpa | Los dos tableros principales, TG-TR1 (punto 75) y TG-TR2 (punto 76), midieron **164,159 kWh**. Kallpa cobró **236,727 kWh** en el punto de suministro (240,290 kWh en la barra BRG). Cobertura: **69.3 %** de la energía. En el intervalo de la demanda coincidente (15/06 18:30 a 18:45) los medidores suman **390.98 kW** y Kallpa cobró **541 kW**: **72.3 %** | Lo que no se mide no se puede asignar a ningún punto. En junio quedaron sin asignar **US$ 4,677.71 y S/ 15,339.29** con IGV (31 % de lo facturado en dólares y 27 % en soles). El estimado de la plataforma también sale bajo | Resolver A2, A3 y A4. Lo que quede son pérdidas del transformador y de los cables, y cargas sin medidor |
| A2 | TTA-TR1 (tablero 34) y TGE-TR1 (tablero 35) están marcados como no principales (`is_main = False`) y no dicen de qué circuito cuelgan | Sus puntos (67 "Red normal", 68, 69 y 70) no entran en el total de la sede | Si se alimentan directo del transformador, su energía falta en el total. Prueba en el prototipo, sin guardar: TTA-TR1 como principal y TGE-TR1 colgando de "Red normal" sube la cobertura a **81.8 %** de la energía y **83.5 %** de la demanda | Confirmar en sitio cómo se alimentan. Si cuelgan de un circuito de TG-TR1 o TG-TR2, marcarlos como principales contaría su energía dos veces |
| A3 | El medidor general de TG-TR1 (punto 75) lee menos que sus propios circuitos | Circuitos: **77,657.8 kWh** y **167.7 kW** en el intervalo cobrado. Medidor general: **68,911.8 kWh** y **146.9 kW**. Unos **11 %** menos | Un tablero no puede consumir menos que sus circuitos. "Otras cargas" de TG-TR1 da negativo (se deja en 0 con aviso) y el total de la sede sale bajo | Revisión física: relación de los transformadores de corriente (CT) configurada en el equipo, un CT faltante o invertido en una fase, o un circuito asignado al tablero equivocado |
| A4 | Huecos de datos | TF-UMAS 1 tiene lecturas en el **83.3 %** de los minutos de junio | Sus kWh y su costo salen bajos | Revisar el equipo o su conexión |
| A5 | La potencia contratada de la sede está en dos lugares | `Power.power_contracted` (tarifario) y `EnergyThresholdProfile.contracted_power_kw` de los puntos 75 y 76 (lo que usa el mapa). En Salaverry ambos dicen 686 kW, igual que la factura | Hoy cuadran, pero nada impide que se desfasen | Validación 8 de la fase 1 (aviso) |

### B. Código del backend de energía

| # | Problema | Dónde | Efecto | Fase |
|---|---|---|---|---|
| B1 | `ElectricalPanelSerializer` no devuelve `is_main` | `apps/enterprises/api/v1/serializers.py:13` | El frontend no sabe qué tableros son principales: el mapa y "Todos los tableros" suman todos los medidores generales y cuentan dos veces los subtableros | 2.1 |
| B2 | No existe `fed_by` en los tableros | `ElectricalPanel` | No se sabe de qué circuito cuelga cada subtablero (ver A2) | 2.2 |
| B3 | La demanda en HP se estima con el mayor minuto, no con 15 minutos | `potencia_activa_generacion_punta`, `apps/enterprises/services/billing/energy.py:365` | En junio: 462.33 kW en 1 minuto (25/06 19:03) frente a 449.62 kW en 15 minutos (25/06 19:00 a 19:15). Kallpa cobró potencia sobre 541 kW de demanda coincidente | 4 |
| B4 | El VAD y otras siete fórmulas devuelven `None` | `energy.py:492` y líneas 511 a 804 | En junio, lo que no tiene fórmula fue cerca del 97 % de lo facturado en soles antes de IGV | 4 |
| B5 | Peajes, alumbrado, mantenimiento, FOSE, LER y FISE no tienen concepto | Motor de facturación | Mismo efecto que B4 | 4 |
| B6 | Tres reglas distintas para la tarifa de energía | Facturación (HP o HFP según la hora); `value_cost` de `graph-especific` (`apps/readings/api/v1/views/energy_views.py:493`, promedio de ambas, con la moneda de `BillingData` aunque el concepto tenga otra); alertas (`apps/alerts/utils/energy_rate.py:7`, solo `charge_for_active_energy`) | Montos distintos para el mismo kWh. Las sedes con tarifa por franja no reciben montos en sus alertas de sobreconsumo | 4 |
| B7 | `first_max_demand_last_six_months` y `second_max_demand_last_six_months` no se usan | `apps/enterprises/models.py:109` | Campos muertos; podrían ser la base del VAD (ver "Por confirmar") | 4 |
| B8 | La clave de caché `main_point_ids_{id}` se llena con dos consultas distintas | `energy.py:75` (filtra tableros activos) y `energy.py:411` (no filtra) | El resultado depende de qué concepto se calcula primero | 5 |
| B9 | `powers/graph` por hora o por día arma fechas sin zona horaria | `apps/readings/api/v1/views/power_views.py:364` (`.astimezone(pytz.UTC)` sobre fechas sin zona) | Si el servidor está en UTC, cada día empieza a las 19:00 (hora de Lima) del día anterior | 5 |
| B10 | `powers/graph` devuelve una sola serie, la suma de la sede, con nombre `"A + B"` | `power_views.py:314` | No hay potencia por punto: el mapa no puede mostrar qué punto empujó el pico | 2.3 (`max_kw` por punto) |
| B11 | `consumption-distribution` arma "Otros" solo para los tableros 4 y 35 | `apps/enterprises/api/v1/views.py:650` | Los demás tableros no muestran la diferencia entre el general y sus circuitos. El 35 es TGE-TR1, uno de los tableros de A2 | 5 |
| B12 | `consumption-distribution` calcula kWh con la primera y la última lectura dentro del rango y suma `EPneg` | `apps/enterprises/api/v1/views.py` | No cuadra con la facturación, que usa la última lectura antes del inicio como base | 2.3 (no reutilizarlo) |
| B13 | `tariff-pdfs` mezcla PDF de agua y de energía, y su serializer solo devuelve `id`, `title` y `pdf_url` | `apps/enterprises/api/v1/views.py:1500`, `serializers.py:297` | El tarifario de energía puede listar facturas de agua | 1 |
| B14 | `HeadquarterTariffPdf.month_date` se guarda con el último día del mes (30 o 31), no con el 1 | Datos de la base | Quien filtre por `month_date = AAAA-MM-01` no encuentra nada | 1 (comparar por año y mes) |
| B15 | `print()` en las fórmulas de facturación | `energy.py:276, 353, 476, 581, 658, 751` | Ruido en los logs de producción | 5 |
| B16 | La facturación hace dos consultas por punto y por día para la energía en HP | `_calculate_energy_consumption_in_daily_window`, `energy.py:125` | Lento en sedes con muchos puntos | 2.3 |
| B17 | No hay `CACHES` configurado | `config/settings` | Con el caché por defecto, cada proceso de Gunicorn tiene el suyo: un límite por usuario (throttle) se cuenta por proceso | 3 |
| B18 | Los workers de Gunicorn son síncronos y comparten el tráfico de los gateways; Celery es un solo worker con `--beat` | `etc/gunicorn/gunicorn_start.sh`, `etc/celery/celery-beat-start.sh` | Una conversación larga del asistente dentro de la petición deja a los gateways sin workers | 3 |

### C. Seguridad y privacidad

| # | Problema | Efecto | Fase |
|---|---|---|---|
| C1 | El visor de facturas incrusta la vista previa de Google Drive, que exige compartir el archivo con "cualquiera que tenga el enlace" | Quien reciba el enlace ve precios negociados | 1 (bucket privado y enlace firmado de 5 minutos) |
| C2 | Producción inicia Sentry con `send_default_pii=True` (`config/settings/production.py:82`) | Si el parser falla, el texto de la factura puede llegar a Sentry | 1 |
| C3 | El prototipo `zeia-ia-v2` en TypeScript usa la empresa 3 para todos si `DEFAULT_ENTERPRISE_ID` no está definido (`src/config.ts:9`), y si vale 0 confía en los `scope_enterprise_ids` que manda el cliente (`src/server.ts:98`) | Un usuario podría ver datos de otra empresa | 3 (no abrirlo a clientes) |
| C4 | El prototipo en TypeScript calcula costos con su propio SQL (`src/queries.ts:602`): kWh desde la potencia promedio por hora, una sola moneda, sin conceptos activos ni snapshot del ciclo | Números distintos a los de la plataforma | 3 |
| C5 | Con OpenRouter, los montos de las facturas salen hacia OpenRouter y el proveedor del modelo | Precios negociados fuera de la cuenta de AWS | 3 (decisión pendiente; en el prototipo las herramientas de dinero están apagadas por defecto) |

### D. Método de reparto

| # | Problema | Datos | Qué se cambió |
|---|---|---|---|
| D1 | El reparto por participación (versión anterior de este documento) cobra de más a todos los puntos | Como los medidores ven el 69.3 % de la energía, repartir el 100 % de la factura entre ellos sube el costo de cada kWh medido cerca de **44 %** (1 ÷ 0.693) y el de cada kW cerca de **38 %** (1 ÷ 0.723) | Cada punto paga lo que midió por el precio unitario de la factura. Lo que los medidores no explican queda a nivel sede como **"Sin medición y pérdidas"** (ver 2.3). Así, Chiller 1 (37,300.5 kWh) cuesta US$ 2,405.32 + S/ 8,460.70 con IGV en junio |
| D2 | No se sabía si la hora de la demanda en la factura marca el inicio o el fin del intervalo de 15 minutos | La máxima en HFP impresa a las 12:15 coincide con el intervalo de 12:00 a 12:15 de los medidores (529.44 kW; el de 12:15 a 12:30 da 330.55 kW). La máxima en HP impresa a las 19:15 coincide con el pico de 15 minutos de la plataforma (449.62 kW, de 19:00 a 19:15) | **La hora impresa es el fin del intervalo.** El reparto usa el intervalo que termina a esa hora |
| D3 | La reactiva se cobra solo por el exceso sobre el 30 % de la energía activa | Repartirla por kVArh totales cobra a puntos que no tienen exceso | Se reparte por el exceso de cada punto: kVArh − 30 % de sus kWh |

### E. Frontend (SPA)

| # | Problema | Efecto | Depende de |
|---|---|---|---|
| E1 | El mapa y "Todos los tableros" suman el medidor general de todos los tableros | Cuentan dos veces los subtableros | B1 |
| E2 | La capa de potencia del mapa recibe una sola serie de `powers/graph` | Debe tratarse como el total de la sede, no como un punto | B10 |
| E3 | El asistente hace una llamada larga de hasta 180 s (`src/features/assistant/api/send-chat-message.ts`) | Tiene que pasar a `POST` y consulta periódica cuando el asistente corra en Celery | Fase 3 |

## Lo que ya existe y se reutiliza

| Pieza | Dónde | Para qué |
|---|---|---|
| `BillingBaseView` | `apps/readings/api/v1/views/rate_consumption_views.py:66` | Permisos del tarifario (`IsAuthenticated`, `IsUserEnergyMonitoring`, `HasTarifarioModule`) y 404 si la sede no es de una empresa del usuario |
| Motor de facturación | `apps/enterprises/services/billing/` (`calculate_billing`, `run_billing_calculation`) | Códigos de conceptos, moneda por concepto (`BillingActive.currency`) y snapshot de tarifas por ciclo (`BillingCycle.concepts`) |
| `HeadquarterTariffPdf` | `apps/enterprises/models.py:932` | Ya permite un solo PDF por sede, mes y tipo (`unique_together`, línea 963), con admin (`apps/enterprises/admin.py:126`) y endpoint `tariff-pdfs` |
| `PrivateMediaStorage` | `config/utils/storages.py:15` | Bucket privado de S3 |
| `TimeStampedModel` | `apps/common/models.py:4` | Base de los modelos nuevos |
| Alertas con dinero | `apps/alerts/models.py:212` (`extra_cost`, `currency`, `rate`) | Costo extra por sobreconsumo, ya calculado por punto |
| "Lo habitual" por punto | `apps/alerts/models.py:589` (`EnergyThresholdProfile.eppos_*_average` y perfiles horarios) | Línea base mensual que ya usan las alertas |
| Tareas | `@shared_task` y `app.autodiscover_tasks()` (`config/celery.py:23`) | Lectura de facturas y asistente |

**Total de la sede.** El backend ya lo define como la suma de los puntos `is_main` de los tableros `is_main`: facturación (`apps/enterprises/services/billing/energy.py:75`), `powers/graph` (`apps/readings/api/v1/views/power_views.py:99`) y reporte mensual. Todo lo nuevo usa la misma regla.

---

## Fase 1: Facturas

### Modelos

El archivo se guarda en el `HeadquarterTariffPdf` que ya existe, no en una tabla paralela. Lo leído de la factura va en tablas nuevas enlazadas a él.

```python
# apps/enterprises/models.py

from django.conf import settings
from django.core.serializers.json import DjangoJSONEncoder

from config.utils.storages import PrivateMediaStorage


def money():
    return models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)


def quantity():
    return models.DecimalField(max_digits=16, decimal_places=3, null=True, blank=True)


class HeadquarterTariffPdf(TimeStampedModel):
    # ... campos actuales sin cambios, salvo:
    pdf_url = models.URLField(verbose_name='PDF URL', max_length=2000, blank=True)   # deja de ser obligatorio
    pdf_file = models.FileField('PDF', storage=PrivateMediaStorage(),
                                upload_to='tariff-pdfs/%Y/%m/', blank=True)

    def clean(self):
        super().clean()
        if not self.pdf_url and not self.pdf_file:
            raise ValidationError('Sube el PDF o ingresa un enlace.')


class Invoice(TimeStampedModel):
    """Datos leídos de un PDF de energía (is_water=False). Uno por HeadquarterTariffPdf."""
    class Status(models.TextChoices):
        NEEDS_REVIEW = 'needs_review', 'Por revisar'
        READY = 'ready', 'Lista para publicar'
        PUBLISHED = 'published', 'Publicada'

    tariff_pdf = models.OneToOneField('enterprises.HeadquarterTariffPdf', related_name='invoice',
                                      on_delete=models.CASCADE)
    billing_cycle = models.ForeignKey('enterprises.BillingCycle', related_name='invoices',
                                      on_delete=models.SET_NULL, null=True, blank=True)

    # Lo que llena el parser
    supplier = models.CharField('proveedor', max_length=120, blank=True)
    parser = models.CharField(max_length=30, blank=True)                       # "kallpa_v1"
    period_start = models.DateField(null=True, blank=True)
    period_end = models.DateField(null=True, blank=True)
    supply_number = models.CharField('punto de suministro', max_length=30, blank=True)
    reference_bar = models.CharField('barra de referencia (BRG)', max_length=80, blank=True)
    contracted_power_hp_kw = quantity()
    contracted_power_hfp_kw = quantity()
    min_billable_power_kw = quantity()                                         # puede venir vacía
    energy_hp_kwh = quantity()                                                 # en la barra de referencia
    energy_hfp_kwh = quantity()
    energy_brg_kwh = quantity()                                                # total en BRG; el punto de suministro va en la línea de peaje secundario
    max_demand_hp_kw = quantity()
    max_demand_hp_at = models.DateTimeField(null=True, blank=True)
    max_demand_hfp_kw = quantity()
    max_demand_hfp_at = models.DateTimeField(null=True, blank=True)
    coincident_demand_kw = quantity()                                          # base de potencia y peaje principal
    coincident_demand_at = models.DateTimeField(null=True, blank=True)
    distribution_demand_kw = quantity()                                        # base del VAD (ver "Por confirmar")
    load_factor = models.DecimalField(max_digits=5, decimal_places=3, null=True, blank=True)

    # Control
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NEEDS_REVIEW)
    validation = models.JSONField(default=list, blank=True, encoder=DjangoJSONEncoder)  # [{check, expected, found, ok, blocking}]
    raw_text = models.TextField(blank=True)                                    # auditoría y re-proceso
    allocation = models.JSONField(null=True, blank=True, encoder=DjangoJSONEncoder)     # reparto por punto (fase 2)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='+',
                                    on_delete=models.SET_NULL, null=True, blank=True)
    published_by = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='+',
                                     on_delete=models.SET_NULL, null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = 'Factura'
        verbose_name_plural = 'Facturas'
        ordering = ('-period_start',)


class InvoiceSection(TimeStampedModel):
    """Cada bloque con su propio subtotal, IGV y total."""
    invoice = models.ForeignKey(Invoice, related_name='sections', on_delete=models.CASCADE)
    code = models.CharField(max_length=40)          # energia_potencia | peajes | otros_cargos
    name = models.CharField(max_length=120)         # como está impreso
    currency = models.CharField(max_length=3)       # USD | PEN
    subtotal = money()
    tax_rate = models.DecimalField(max_digits=5, decimal_places=4, default=0)   # 0.18, o 0 en LER y FISE
    tax = money()
    total = money()
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ('position',)


class InvoiceLine(TimeStampedModel):
    """Cada cargo, en unidad base. Las líneas en cero también se guardan."""
    class Driver(models.TextChoices):
        ENERGY = 'energy', 'Energía (kWh)'
        DEMAND = 'demand', 'Demanda (kW)'
        REACTIVE = 'reactive', 'Reactiva (kVArh)'
        FIXED = 'fixed', 'Fijo'
        SURCHARGE = 'surcharge', 'Recargo'

    invoice = models.ForeignKey(Invoice, related_name='lines', on_delete=models.CASCADE)
    section = models.ForeignKey(InvoiceSection, related_name='lines', on_delete=models.CASCADE)
    code = models.CharField(max_length=60)
    name = models.CharField(max_length=120)         # "Peaje Secundario (AD6-MT)"
    driver = models.CharField(max_length=12, choices=Driver.choices)
    band = models.CharField('franja', max_length=3, blank=True)                # HP | HFP | vacío (para el reparto)
    quantity = quantity()
    unit = models.CharField(max_length=10, blank=True)                         # kWh | kW | kVArh | unit
    unit_price = models.DecimalField(max_digits=16, decimal_places=6, null=True, blank=True)  # moneda por unidad base
    amount = money()                                                           # sin IGV, como está impreso
    currency = models.CharField(max_length=3)
    details = models.JSONField(null=True, blank=True, encoder=DjangoJSONEncoder)  # p. ej. FOSE por generación/transmisión/distribución
    printed = models.JSONField(default=dict, blank=True)                       # textos originales del PDF
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ('section__position', 'position')
```

- Serían los primeros `DecimalField` del código (el resto usa `FloatField`). Se justifican porque las validaciones comparan al céntimo contra lo impreso.
- En la API se exponen como números (`serializers.DecimalField(..., coerce_to_string=False)`), igual que `billing-calculate`.
- Los `JSONField` que guardan `Decimal` necesitan `encoder=DjangoJSONEncoder`; sin eso, guardar falla.
- Los totales por moneda no se guardan aparte: salen de sumar `InvoiceSection.total`. El "Resumen" impreso se compara en la validación 5.

### Códigos de las líneas

Donde el concepto ya existe en `billing-calculate`, se usa el mismo `code`. Así se compara el estimado de la plataforma contra la factura línea por línea.

| Concepto impreso (Kallpa) | `code` | ¿Existe en `billing-calculate`? | `driver` | Unidad base |
|---|---|---|---|---|
| Energía Horas Punta (HP) | `energia_activa_horas_punta` | Sí | `energy` | kWh |
| Energía Horas Fuera de Punta (HFP) | `energia_activa_horas_fuera_punta` | Sí | `energy` | kWh |
| Exceso de energía HP / HFP | `exceso_energia_horas_punta` / `exceso_energia_horas_fuera_punta` | No | `energy` | kWh |
| Potencia HP | `potencia_activa_generacion_punta` | Sí | `demand` | kW |
| Exceso de potencia HP / HFP | `exceso_potencia_punta` / `exceso_potencia_fuera_punta` | Solo HFP | `demand` | kW |
| Peaje Principal | `peaje_principal` | No | `demand` | kW |
| Peaje Secundario (AD15-MT, AD6-MT, CPSEE) | `peaje_secundario` (el tramo va en `details`) | No | `energy` | kWh |
| VAD Horas Punta | `potencia_activa_redes_distribucion_punta` | Sí, pero devuelve `None` | `demand` | kW |
| VAD Horas Fuera de Punta | `exceso_potencia_redes_distribucion_fuera_punta` (confirmar) | Sí, pero devuelve `None` | `demand` | kW |
| Exceso de energía reactiva inductiva / capacitiva | `energia_reactiva_inductiva` / `energia_reactiva_capacitiva` | Sí | `reactive` | kVArh |
| Cargo Fijo | `cargo_fijo_mensual` | Sí | `fixed` | unit |
| Cargo por Mantenimiento, Alumbrado Público | `mantenimiento_conexion`, `alumbrado_publico` | No | `fixed` | unit |
| FOSE (desglose en `details`) | `fose` | No | `surcharge` | unit |
| LER, FISE | `ler`, `fise` | No | `energy` | kWh |

### Flujo

1. **Alta, en el admin de `HeadquarterTariffPdf` (solo staff).** Staff sube `pdf_file` en un PDF de energía (`is_water = False`). En `save_model`, si `'pdf_file' in form.changed_data`:
   - Crea o reinicia la `Invoice`: estado `needs_review`, `uploaded_by = request.user`, borra los bloques y líneas de una lectura anterior.
   - Encola la lectura con `transaction.on_commit(lambda: parse_invoice.delay(invoice.id))`.
2. **Lectura, en `apps/enterprises/tasks.py` (`@shared_task`).** La app no tiene módulo de tareas todavía; `autodiscover_tasks()` lo encuentra solo. La tarea:
   - Extrae el texto con `pdfplumber` (agregarlo a `requirements.txt`). La factura de Kallpa es un PDF digital exportado de Excel: no hace falta OCR.
   - Detecta el proveedor y usa su parser (`kallpa_v1` primero, en `apps/enterprises/services/invoices/kallpa.py`).
   - Guarda cabecera, bloques y líneas en una transacción.
   - Corre las validaciones y guarda el resultado.
   - Todo cuadra: `ready`. Algo falla: `needs_review`, con el detalle visible en el admin.
3. **Revisión, en el admin de `Invoice`.** Staff ve los datos leídos y los chequeos. Si corrige un valor, al guardar se vuelven a correr las validaciones.
4. **Publicación, con la acción "Publicar" (solo desde `ready`).** Marca `published`, guarda quién y cuándo, y encola el cálculo del reparto por punto (fase 2).
5. Solo las facturas `published` se ven en la plataforma y en el asistente.

Si staff sube otro archivo para el mismo mes, se reemplaza en la misma fila y la factura vuelve a `needs_review`. No hace falta un estado "reemplazada": `unique_together` ya impide dos PDF del mismo mes. El archivo anterior queda en el bucket (`file_overwrite = False`): decidir si se borra o se conserva para auditoría.

En local, con `CELERY_TASK_ALWAYS_EAGER = True` (como indica el README), la lectura corre al guardar.

### Lectura de la factura de Kallpa (`kallpa_v1`)

Observado en la factura de junio 2026. Una sola página A3.

- **Detección:** metadata del PDF `Subject = "Cálculo para la facturación de Kallpa Generación S.A."` (generado por Excel).
- **Período:** texto `Mes: Junio 2026` → 2026-06-01 a 2026-06-30.
- **Cabecera:** `Facturación al Cliente: <razón social> (<sede>)`. Guardar la razón social solo en `raw_text`; la sede la decide staff, no el texto.
- **Información contractual:** Potencia Contratada en HP y HFP (kW-mes), Potencia Mínima Facturable (puede venir vacía), Inicio y Fin de Suministro (pueden venir vacíos), Punto de Suministro, BRG.
- **Consumo del mes:** Demanda Máxima en HP y HFP (valor y `dd/mm/aaaa hh:mm`), Demanda Mensual Coincidente (valor y fecha), Energía Activa - BRG (MWh), Factor de carga.
- **Bloques:** "ENERGÍA Y POTENCIA" (dos tablas, ENERGÍA y POTENCIA, en USD), "PEAJES Y CARGOS REGULADOS" (S/), "OTROS CARGOS" (FOSE con IGV; LER y FISE sin IGV) y "Resumen: Total a pagar" en US$ y S/.
- **Filas de cargos:** `Concepto · Cantidad · Unidad · Precio Unitario · Unidad del precio · Facturado`. Con `pdftotext -layout` las columnas quedan separadas por dos o más espacios.
- **Detalles del Excel:**
  - Caracteres sueltos al inicio de algunas filas de peajes (`#`, `6`): descartarlos.
  - Fila "Sobrecostos" sin valores: descartarla.
  - LER y FISE imprimen la energía redondeada ("240" MWh): usar la tolerancia de la validación 3.

### Normalización

- Números: `2,056.710` → `2056.71` (coma = miles, punto = decimales).
- `MWh` → kWh (× 1000) y `US$/MWh` → USD/kWh (÷ 1000).
- `ctm. S/./kWh` y `ctm. S/./kVarh` son **céntimos**: ÷ 100 → PEN por kWh o kVArh.
- `S//MWh` → PEN/kWh (÷ 1000).
- Fechas `25/06/2026 19:15` → `2026-06-25T19:15:00-05:00` (`TIME_ZONE = 'America/Lima'`, `USE_TZ = True`).

### Validaciones

Todas se guardan en `validation`. Si alguna bloqueante falla, la factura queda en `needs_review`.

| # | Chequeo | Tolerancia | ¿Bloquea? |
|---|---|---|---|
| 1 | "Punto de Suministro" = `EnergyHeadquarter.supply_number` (como entero). Si la sede no tiene `supply_number`, falla: hay que cargarlo primero | Exacto | Sí. Evita cargar la factura de un cliente en la sede de otro |
| 2 | El mes impreso = mes de `month_date` del PDF (comparar año y mes: `month_date` se guarda con el último día del mes) | Exacto | Sí |
| 3 | Por línea: `quantity × unit_price` ≈ `amount` | 0.5 % (precios y cantidades impresos redondeados) | Sí |
| 4 | Por bloque: suma de líneas = `subtotal`; `tax` = `subtotal × tax_rate`; `total` = `subtotal + tax` | Al céntimo | Sí |
| 5 | Suma de `total` de los bloques por moneda = "Resumen: Total a pagar" | Al céntimo | Sí |
| 6 | `energy_hp_kwh + energy_hfp_kwh` = Energía Activa - BRG | 0.01 MWh | Sí |
| 7 | Fechas de demanda dentro del período | Ninguna | Sí |
| 8 | Potencia contratada = `Power.power_contracted` (encabezado del tarifario) y `EnergyThresholdProfile.contracted_power_kw` (lo que `powers/graph` envía al mapa) | Exacto | No: aviso para corregir la sede |
| 9 | Estimado de la plataforma (`calculate_billing` del ciclo) frente a la factura, por `code` | Ninguna | No: informativo |

Prueba hecha con la factura de Kallpa de junio 2026, a mano y en el prototipo: todas las líneas cuadran dentro de 0.13 %, y los subtotales, el IGV y los totales cuadran al céntimo. Sirve como primer caso de prueba del parser.

### Admin

- **`HeadquarterTariffPdfAdmin` (existente):** agregar `pdf_file` al formulario y el estado de la factura en `list_display`.
- **`InvoiceAdmin` (nuevo):**
  - `list_display = ('tariff_pdf', 'supplier', 'period_start', 'status')`.
  - `list_filter = ('status', 'supplier', 'tariff_pdf__energy_headquarter__enterprise', 'tariff_pdf__month_date')`. Este proyecto no tiene `django-admin-rangefilter`; `HeadquarterTariffPdfAdmin` ya filtra por `month_date` así.
  - Datos leídos editables, `validation` como solo lectura, inlines de bloques y líneas.
  - Acciones "Publicar", "Volver a leer" y "Recalcular reparto", con el mismo patrón que `BillingCycleAdmin.actions` (`apps/enterprises/admin.py:43`).

### Endpoints para la plataforma (solo lectura)

Construirlos sobre `BillingBaseView`, que ya da los permisos del tarifario y el 404 para sedes ajenas. Registrarlos junto a `billing-calculate` en `apps/readings/api/v1/urls.py` ("MODULO CONSUMO TARIFARIO").

```
GET headquarter/<int:headquarter_id>/invoices/                        → {count, results}: publicadas, la más reciente primero, cada una con su resumen
GET headquarter/<int:headquarter_id>/invoices/<int:invoice_id>/       → detalle con bloques, líneas y resumen
GET headquarter/<int:headquarter_id>/tariff-pdfs/<int:pdf_id>/file/   → {url, expires_in: 300}
```

- La lista no se pagina, como `billing-cycles`: una sede tiene unas 12 facturas al año.
- Si la sede no es del usuario o la factura no está `published`: 404.
- El enlace del PDF sale de `pdf.pdf_file.storage.url(pdf.pdf_file.name, expire=300)`. El bucket es privado y el enlace vence en 5 minutos. Se responde JSON y no una redirección, porque el frontend llama con el token en la cabecera.
- Ajustes al `tariff-pdfs` actual:
  - Hoy mezcla PDF de agua y de energía (`apps/enterprises/api/v1/views.py:1500`). Agregar el filtro `?is_water=`.
  - Su serializer solo devuelve `id`, `title` y `pdf_url` (`apps/enterprises/api/v1/serializers.py:297`). Agregar `month_date`, `is_water`, `has_file` e `invoice_id` (solo si está publicada). Son campos nuevos: no rompe a quien lo usa hoy.

Valores de ejemplo (no son de un cliente real):

```typescript
interface InvoiceListItem {
  id: number
  tariff_pdf_id: number
  month_date: string                          // "2026-06-01"
  supplier: string                            // "Kallpa Generación S.A."
  period_start: string
  period_end: string
  billing_cycle_id: number | null
  totals_by_currency: Record<string, number>  // { "USD": 12500.0, "PEN": 48000.0 }, con IGV
  energy_kwh: number
  has_file: boolean
  summary: InvoiceSummary
}

interface InvoiceDetail extends InvoiceListItem {
  supply_number: string
  contract: { power_hp_kw: number; power_hfp_kw: number; min_billable_kw: number | null }
  demand: {
    max_hp: { kw: number; at: string }
    max_hfp: { kw: number; at: string }
    coincident: { kw: number; at: string }    // base de potencia y peaje principal
    distribution_kw: number | null            // base del VAD
    load_factor: number | null
  }
  sections: Array<{
    code: string; name: string; currency: string
    subtotal: number; tax_rate: number; tax: number; total: number
    lines: Array<{
      code: string; name: string; driver: string
      quantity: number | null; unit: string; unit_price: number | null
      amount: number; currency: string; details: Record<string, number | string> | null
    }>
  }>
}
```

### Resumen (lo calcula el backend desde las líneas, sin IA)

Es lo que el cliente ve sin abrir el PDF y lo que recibe el asistente al empezar cada conversación con sede. Los números salen de las líneas guardadas; el texto lo arma la plataforma o el asistente. Nunca se guarda prosa generada por IA.

```typescript
interface InvoiceSummary {
  totals_by_currency: Record<string, number>
  energy: { total_kwh: number; hp_share: number; same_price_hp_hfp: boolean }
  billed_demand: { kw: number; at: string }                          // demanda coincidente
  max_demand: { kw: number; at: string; period: 'HP' | 'HFP'; contracted_kw: number }
  /** Cuánto depende de cada cosa, con el IGV de su bloque, por moneda. */
  by_driver: Record<'energy' | 'demand' | 'reactive' | 'fixed' | 'surcharge', Record<string, number>>
  top_lines: Array<{ code: string; name: string; amount: number; currency: string }>   // las 3 más grandes
  avoidable: Array<{ code: string; name: string; amount: number; currency: string }>   // reactiva y excesos mayores a 0
  previous: { invoice_id: number; month_date: string; totals_by_currency: Record<string, number> } | null
}
```

### Seguridad

- El visor actual incrusta la vista previa de Google Drive. Para que el cliente la vea, el archivo debe estar compartido con "cualquiera que tenga el enlace", y cualquiera que reciba ese enlace ve precios negociados. Con `pdf_file` en el bucket privado y el enlace firmado eso ya no hace falta.
- Producción inicia Sentry con `send_default_pii=True` (`config/settings/production.py:82`). Si el parser falla con el texto del PDF en sus variables locales, ese texto puede llegar a Sentry. Usar `include_local_variables=False` o un `before_send` que limpie los eventos del parser.
- La factura real no va al repositorio. Las pruebas usan un texto sintético con la misma estructura.

---

## Fase 2: Dinero por punto

### 2.1 `is_main` en la API de sedes

- Agregar `is_main` a `ElectricalPanelSerializer` (`apps/enterprises/api/v1/serializers.py:13`).
- Por qué: `/user/headquarters/` ordena los tableros por `-is_main` pero no dice cuáles son principales. Hoy el mapa y "Todos los tableros" suman el medidor general de todos los tableros, y cuentan dos veces los subtableros. Con `is_main`, el frontend usa la misma regla que la facturación.

### 2.2 `ElectricalPanel.fed_by`: de qué circuito cuelga cada tablero

```python
fed_by = models.ForeignKey(
    'enterprises.MeasurementPoint', verbose_name='Alimentado desde', related_name='fed_panels',
    on_delete=models.SET_NULL, null=True, blank=True,
    help_text='Circuito (punto de medición de otro tablero) que alimenta este tablero. Vacío en los principales.',
)
```

- `clean()`: el punto es de la misma sede, no es de este mismo tablero, no forma ciclos, y queda vacío si el tablero es `is_main`.
- Exponerlo en `ElectricalPanelSerializer` como `fed_by` (id del punto).
- Por qué: sin esto no se sabe dentro de qué circuito está cada subtablero, y repartir dinero por tablero lo contaría dos veces. Es también lo que necesita el mapa para mostrar qué depende de qué.
- Opcional, para una vista por pisos del edificio: `floor_label` (texto) y `floor_order` (entero).

### 2.3 Endpoint `billing-allocation`

```
GET headquarter/<int:headquarter_id>/billing-allocation/?billing_cycle_id=<id>
GET headquarter/<int:headquarter_id>/billing-allocation/?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
```

Permisos: `BillingBaseView` (módulo `tarifario`).

**De dónde salen los montos**

- `source: "invoice"`: hay una factura publicada para ese ciclo o mes. Se reparten sus líneas, en el período de la factura.
- `source: "estimate"`: no hay factura. Se reparten las líneas de `calculate_billing()` con el snapshot del ciclo. Solo cubre los conceptos que hoy calcula la plataforma; el resto se informa en `warnings`.

**Reglas de reparto, por línea según su `driver`**

Cada punto paga lo que midió por el precio unitario de la línea. Lo que los medidores no explican no se reparte entre los puntos: queda a nivel sede en una línea **"Sin medición y pérdidas"** (`code: "sin_medicion"`), una por moneda, con el detalle por concepto.

| `driver` | Monto del punto | Detalle |
|---|---|---|
| `energy` | kWh del punto en la franja de la línea × `unit_price` | Líneas HP (`band = "HP"`) con los kWh de 18:00 a 23:00; HFP con el resto; las que no tienen franja (peaje secundario, LER, FISE) con el total |
| `demand` | kW medio del punto en el intervalo de 15 minutos cobrado × `unit_price` | La hora impresa en la factura es el **fin** del intervalo (ver D2). Con factura: `coincident_demand_at` para potencia y peaje principal; el VAD, con el mismo intervalo hasta confirmar su regla (aviso en `warnings`). Con estimado: el pico de HP que calcula la plataforma |
| `reactive` | Participación en el exceso de reactiva de cada punto | Exceso = kVArh (`EQpos_value`) − 30 % de sus kWh, mínimo 0. Aquí sí se reparte el 100 % de la línea, porque el exceso se mide en el mismo punto donde se cobra. Los puntos sin datos de reactiva quedan en "Otras cargas" |
| `fixed`, `surcharge` | No se reparten | Van a `sede_level_lines` |

- El monto medido de una línea nunca pasa su `amount`: si los medidores suman más que lo cobrado, se reparte el `amount` por participación.
- Dentro del árbol, lo que recibe un padre se reparte entre sus hijos con la misma métrica, y su "Otras cargas" se queda con la diferencia.
- Por qué no por participación: los medidores generales de Salaverry registran el 69.3 % de la energía y el 72.3 % de la demanda cobradas (ver A1). Repartir el 100 % de la factura entre ellos encarecería cada kWh medido cerca de 44 % (ver D1). Con precio × medida, el costo de un punto no cambia cuando falta un medidor en otro lado, y "Sin medición y pérdidas" muestra cuánto falta medir. En junio fue US$ 4,677.71 y S/ 15,339.29 con IGV.
- Kallpa factura la energía en la barra de referencia (BRG, 240,290 kWh en junio) y el peaje secundario con la energía del punto de suministro (236,727 kWh). La diferencia entre ambas (1.5 %) también cae en "Sin medición y pérdidas".
- El IGV de cada bloque se aplica a lo repartido. Se devuelve el monto sin IGV y con IGV.
- Redondeo: calcular con `Decimal` y asignar el residuo de céntimos a la mayor participación, para que puntos + nivel sede cuadren al céntimo con la factura.
- Un solo intervalo de 15 minutos define la potencia y el peaje principal; en junio, el peaje principal fue el cargo más grande en soles. Por eso este reparto es el dato más útil para el cliente: dice qué áreas estaban encendidas en ese momento.

**Cómo se calcula (mismo método que la facturación)**

- **kWh por punto:** delta del contador `EPpos_value`, con la última lectura anterior al inicio como base, igual que `_calculate_energy_consumption_kwh` (`apps/enterprises/services/billing/energy.py:39`), refactorizado para devolver el valor por punto y no solo la suma. No usar el método de `consumption-distribution` (primera y última lectura dentro del rango, sumando `EPneg`): no cuadra con la factura.
- **kWh en HP por punto:** una consulta agrupada por punto y día. No usar el bucle de `_calculate_energy_consumption_in_daily_window` (`energy.py:125`), que hace dos consultas por punto y por día.
- **kW medio en un intervalo de 15 minutos:** `(EPpos al final − EPpos al inicio) × 4`. Si faltan lecturas en los bordes, promedio de `P_value` del intervalo, con la conversión de W a kW de los equipos `ADW210` (como en `energy.py:365`).
- **Máximo de 15 minutos por punto en el período** (`max_kw`, `max_kw_at`): una consulta agrupada por punto e intervalo. Lo usa la capa de potencia del mapa: hoy `powers/graph` solo devuelve una serie, la suma de la sede.
- **Cobertura por punto** (porcentaje de minutos con datos), para avisar cuando un punto tiene huecos.
- El índice `(measurement_point_id, created_at)` ya existe (`apps/readings/migrations/0008_add_composite_index_reading.py`).
- Al publicar una factura, calcular el reparto en una tarea y guardarlo en `Invoice.allocation`. Para el ciclo en curso, calcularlo al pedirlo, con un caché corto.

**Árbol y "Otras cargas"**

- Los hijos de un punto son: los demás puntos de su tablero (si es el principal del tablero) y los principales de los tableros cuyo `fed_by` es ese punto.
- Cada padre con hijos tiene una fila "Otras cargas" (`is_other_loads: true`) = padre − suma de hijos. Si da negativa, se deja en 0 y se avisa en `warnings` (medidores desfasados o un hijo mal asignado). Pasa hoy en TG-TR1 de Salaverry (ver A3).
- El dinero de un punto incluye todo lo que cuelga de él. Para sumar sin duplicar se suman solo los hijos directos de un mismo padre.
- Mientras un tablero no tenga `fed_by`, sus puntos se devuelven con `parent_measurement_point_id = null` e `in_sede_split = false`: tienen kWh, kW y montos con las mismas reglas, pero no entran en el reparto de la sede porque ya están dentro de algún circuito del tablero principal.

**Respuesta**

```typescript
type MoneyByCurrency = Record<string, { subtotal: number; total: number }>   // sin y con IGV

interface BillingAllocation {
  headquarter_id: number
  start_date: string
  end_date: string
  source: 'invoice' | 'estimate'
  invoice_id: number | null
  billing_cycle_id: number | null
  demand_moment: { at: string; sede_kw: number; origin: 'invoice_coincident' | 'platform_peak' } | null
  sede: { kwh: number; kwh_hp: number; kwh_hfp: number; kvarh: number | null; money: MoneyByCurrency }
  /** Qué parte de lo cobrado registran los medidores generales. Solo con factura. */
  meters_vs_invoice: { energy_pct: number | null; demand_pct: number | null; invoice_energy_kwh: number | null } | null
  points: AllocationPoint[]
  /** Cargos fijos, FOSE y "Sin medición y pérdidas" (code "sin_medicion", con by_line por concepto). */
  sede_level_lines: Array<{
    code: string; name: string; driver: string; currency: string; subtotal: number; total: number
    by_line?: Array<{ code: string; name: string; driver: string; subtotal: number; total: number }>
  }>
  warnings: string[]
}

interface AllocationPoint {
  measurement_point_id: number | null           // null en "Otras cargas"
  name: string
  electrical_panel_id: number
  parent_measurement_point_id: number | null
  is_other_loads: boolean
  in_sede_split: boolean
  kwh: number
  kwh_hp: number
  kwh_hfp: number
  kwh_share: number                             // % del total de la sede
  demand_kw: number | null                      // kW medio en el intervalo cobrado
  demand_share: number | null
  max_kw: number | null                         // máximo de 15 minutos del período
  max_kw_at: string | null
  coverage: number | null                       // % de minutos con datos
  money: MoneyByCurrency
  by_driver: Array<{ driver: 'energy' | 'demand' | 'reactive'; currency: string; subtotal: number; total: number }>
}
```

### 2.4 Cambios chicos para el asistente y el mapa

- **Resumen de alertas por sede:** `GET headquarter/<id>/alerts/summary/?date_after=&date_before=`.
  - Por punto: cantidad de alertas por `alert_type` (`voltage_fluctuation`, `power_demand`, `current_monitoring`, `harmonic_distortion`, `load_imbalance`, `energy_monitoring`, `average_consumption`), cuántas son `critical`, la fecha de la última y `extra_cost` sumado por moneda (de las alertas de consumo promedio).
  - El punto sale de `reading.measurement_point` (toda alerta tiene `reading`).
  - Por qué: las vistas de alertas de energía que usa la plataforma piden un punto; armar un resumen de sede hoy cuesta cinco llamadas por punto.
- **"Lo habitual" en el listado de puntos:** agregar `eppos_workday_average`, `eppos_saturday_average` y `eppos_sunday_average` (y, si se quiere, los perfiles horarios) de `EnergyThresholdProfile` a `ListDeviceMeasurementPointSerializer` (`apps/enterprises/api/v1/serializers.py:171`). Así el mapa y el asistente comparan contra la misma línea base que las alertas de sobreconsumo.

---

## Fase 3: Asistente IA dentro de este backend

### Recomendación

Construir el asistente de producción como una app nueva de este backend: `apps/assistant`. El prototipo `zeia-ia-v2` (Bun + OpenRouter + lectura directa de la base) queda como laboratorio para probar prompts, herramientas y tarjetas. No se despliega para clientes.

Por qué aquí:

- **Mismos permisos, sin trabajo extra.** La petición llega con el token de DRF: `request.user`, sus empresas (`enterprise_roles`) y sus módulos (`has_energy_module('tarifario')`). No hay que reenviar el token a otro servicio ni confiar en una lista de empresas que manda el cliente.
- **Mismos números.** Las herramientas llaman a los servicios que usa la plataforma: `calculate_billing`, el reparto de la fase 2 y las facturas. El prototipo calcula costos con su propio SQL (`zeia-ia-v2/src/queries.ts:602`): estima los kWh con la potencia promedio por hora en vez del contador, usa una sola moneda y no considera los conceptos activos, la moneda por concepto ni el snapshot del ciclo.
- **Las facturas no salen del backend**, salvo lo que se envía al modelo.
- **Un solo despliegue**, con el Celery, Sentry, Postgres y S3 que ya existen.

Lo que cuesta:

- Portar a Python el ciclo del prototipo.
- Las respuestas tardan (el prototipo encadena hasta 18 llamadas al modelo) y no pueden correr dentro de la petición HTTP (ver "Ejecución").
- El frontend pasa de una llamada larga a "enviar y consultar".

El prototipo no debe abrirse a clientes como está: si `DEFAULT_ENTERPRISE_ID` no está definido, usa la empresa 3 para todos (`zeia-ia-v2/src/config.ts:9`); si se define en 0, confía en los `scope_enterprise_ids` que manda el cliente (`zeia-ia-v2/src/server.ts:98`).

### Ejecución: en Celery, no dentro de la petición

- Gunicorn usa workers síncronos (`cpu × 2 + 1`, `--timeout 360`, `etc/gunicorn/gunicorn_start.sh`), y los mismos workers reciben las lecturas de los gateways (`POST /api/v1/data/`). Unas pocas conversaciones largas a la vez dejarían a los gateways sin workers.
- El worker de Celery actual es uno solo, con `--beat` y `--concurrency=10` (`etc/celery/celery-beat-start.sh`), y corre tareas cada minuto (alertas, monitores de datos, reportes de estado). Las conversaciones no deben competir con eso.
- Propuesta:
  - Cola propia: `CELERY_TASK_ROUTES = {'apps.assistant.tasks.*': {'queue': 'assistant'}}`.
  - Programa nuevo de supervisor: `celery -A config worker -Q assistant --concurrency=4`, sin `--beat`.
  - Límite por tarea de unos 300 s (`@shared_task(time_limit=300, soft_time_limit=270)`).

### Modelos

```python
# apps/assistant/models.py

class AssistantConversation(TimeStampedModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='assistant_conversations',
                             on_delete=models.CASCADE)
    session_id = models.UUIDField()                                   # lo genera el frontend
    energy_headquarter = models.ForeignKey('enterprises.EnergyHeadquarter', null=True, blank=True,
                                           on_delete=models.SET_NULL)

    class Meta:
        unique_together = (('user', 'session_id'),)


class AssistantMessage(TimeStampedModel):
    class Role(models.TextChoices):
        USER = 'user', 'Usuario'
        ASSISTANT = 'assistant', 'Asistente'

    class Status(models.TextChoices):
        PENDING = 'pending', 'En proceso'
        DONE = 'done', 'Lista'
        ERROR = 'error', 'Error'

    conversation = models.ForeignKey(AssistantConversation, related_name='messages', on_delete=models.CASCADE)
    role = models.CharField(max_length=10, choices=Role.choices)
    content = models.TextField(blank=True)
    dashboard = models.JSONField(null=True, blank=True)
    context = models.JSONField(default=dict, blank=True)              # sede, puntos y ciclo que envió el frontend
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DONE)
    tool_calls = models.JSONField(default=list, blank=True)           # herramienta, argumentos y duración; no los resultados
    model = models.CharField(max_length=80, blank=True)
    prompt_tokens = models.PositiveIntegerField(null=True, blank=True)
    completion_tokens = models.PositiveIntegerField(null=True, blank=True)
    error = models.TextField(blank=True)

    class Meta:
        ordering = ('created_at',)
```

En `tool_calls` no se guardan los resultados completos de las herramientas: pueden traer montos de facturas.

### Endpoints

```
GET  /api/v1/assistant/health/              → {ok, model}
POST /api/v1/assistant/messages/            → 202 {id, status: "pending"}
GET  /api/v1/assistant/messages/<id>/       → {id, status, reply, dashboard, error}
```

Cuerpo del `POST` (valores de ejemplo):

```json
{
  "message": "¿Cuánto me costó el chiller en junio?",
  "session_id": "8f9a3c2e-0b1d-4c7e-9a52-3f6d1e2b7c40",
  "context": { "headquarter_id": 67, "measurement_point_ids": [76, 80], "billing_cycle_id": 20 }
}
```

- `context` es opcional: lo envía el mapa con su selección actual (sede, puntos, ciclo). Se valida que la sede sea del usuario y que los puntos sean de esa sede (máximo 8).
- `message`: de 1 a 1000 caracteres.
- `GET` solo devuelve mensajes del propio usuario (404 si no).
- La respuesta final tiene la misma forma que ya usa la pantalla del asistente (`reply` y `dashboard`, ver `src/features/assistant/types.ts` del frontend), así esa pantalla no cambia.
- Permisos: `IsAuthenticated`, `IsUserEnergyMonitoring` y un módulo nuevo `asistente` en `EnergyMonitoringModule` (`HasEnergyModulePermission` con `required_module = 'asistente'`). Así se activa por usuario desde el admin, como los demás módulos.
- Límite por usuario con `ScopedRateThrottle` (`throttle_scope = 'assistant'`, por ejemplo `30/hour` en `DEFAULT_THROTTLE_RATES`). Hoy no hay `CACHES` configurado: con el caché por defecto, el límite se cuenta por proceso de Gunicorn. Usar `DatabaseCache` o Redis.

### Flujo de un mensaje

1. El `POST` crea el mensaje del usuario y uno del asistente en `pending`, y encola `run_assistant` con `transaction.on_commit`.
2. La tarea arma el contexto:
   - Mensaje de sistema y los últimos 16 mensajes de la conversación (como el prototipo).
   - Si hay sede en `context`: el resumen de su última factura publicada y el estimado del ciclo en curso (un JSON de 1 a 2 KB). Así cada respuesta parte de la factura sin que el modelo tenga que pedirla. No hace falta RAG: una factura por sede y mes cabe entera como datos estructurados.
3. Ciclo de herramientas como en el prototipo: hasta 18 rondas, `temperature` 0.1 y la salida de cada herramienta recortada a 8000 caracteres.
4. Guarda `reply`, `dashboard`, tokens y duración, y pasa a `done`. Si falla: `error`, con un mensaje para el usuario en la respuesta y el detalle en el log.
5. El frontend consulta `GET /messages/<id>/` cada 2 s hasta `done` o `error`, con un máximo de 180 s como hoy.

### Herramientas

Cada herramienta recibe el usuario de la petición y valida la sede y los puntos contra sus empresas. Las de dinero exigen el módulo `tarifario`.

| Herramienta | Qué devuelve | Fuente | Módulo |
|---|---|---|---|
| `listar_sedes` | Sedes del usuario | Misma consulta que `/user/headquarters/` | `energy` |
| `estructura_sede` | Tableros (`is_main`, `fed_by`) y puntos | Modelos | `energy` |
| `consumo_puntos` | kWh por punto, por día u hora | Cálculo por punto de la fase 2.3 | `energy` |
| `comparar_puntos` | De 2 a 8 puntos: kWh, kW máximo y comparación con lo habitual | Fase 2.3 y `EnergyThresholdProfile` | `energy` |
| `potencia_sede` | Curva y pico de la sede | Misma consulta que `powers/graph` | `potencia` |
| `alertas_sede` | Resumen de alertas por punto | Fase 2.4 | `energy` |
| `costo_por_punto` | Reparto por punto | `billing-allocation` | `tarifario` |
| `factura` | Factura publicada y su resumen | `Invoice` | `tarifario` |
| `estimado_ciclo` | Estimado del ciclo | `calculate_billing` con el snapshot del ciclo | `tarifario` |
| `render_dashboard` | Tarjetas para la pantalla | Catálogo cerrado del frontend | Ninguno |

Las herramientas de consumo usan el cálculo de kWh por punto de la fase 2.3: conviene hacer esa parte primero.

Del prototipo se porta:

- El mensaje de sistema (`zeia-ia-v2/src/agent.ts:9`).
- El catálogo cerrado de tarjetas (`kpi`, `share`, `ranking`, `trend`, `table`, `context`, `structure`, `insights`, con sus límites), documentado en `src/features/assistant/api/README.md` del frontend.
- La verificación de `render_dashboard` (`zeia-ia-v2/src/tools.ts`): rechaza tarjetas con números que no salieron de una herramienta, y pide dibujar tarjetas cuando la respuesta tiene números y no las trae.

No se porta el acceso directo a la base ni el cálculo propio de costos.

### Proveedor del modelo (decisión pendiente)

- El prototipo usa OpenRouter (API compatible con OpenAI; modelo por defecto `openai/gpt-4o-mini`). En Python sirve el paquete `openai` con el `base_url` de OpenRouter, o `requests`, que ya está instalado.
- Las facturas tienen precios negociados y el consumo es dato del cliente. Con OpenRouter, esos datos pasan por OpenRouter y por el proveedor del modelo. La alternativa es Amazon Bedrock con `boto3` (ya instalado), en la misma cuenta de AWS de la base y del bucket. Decidirlo con negocio antes de conectar las herramientas de dinero.
- La clave va en el `.env` del servidor y se lee en settings con `os.getenv`, como las demás.

### Privacidad

- Cada usuario solo ve sus conversaciones.
- No registrar en logs los resultados de las herramientas ni el texto de las facturas.
- Definir cuánto tiempo se guardan las conversaciones (por ejemplo, 90 días) y borrarlas con una tarea periódica.

### Cambios en el frontend (los hace el equipo de la SPA)

- `src/lib/ai-api-client.ts` y `src/features/assistant/api/send-chat-message.ts`: apuntar a `/api/v1/assistant/` de la API de energía y cambiar la llamada larga por `POST` y consulta periódica. Los tipos de la respuesta no cambian.
- El cliente ya envía `Authorization: Token` (`src/lib/ai-api-client.ts:62`).
- El mapa envía `context` con su selección.

### Si se decidiera mantener un servicio aparte

Haría falta, como mínimo:

- Agregar a `/user/me/` (`apps/accounts/api/v1/serializers.py:198`) los campos `companies` (`[{id, name, role}]`, como en el login) y `module_codes` (el `name` de los módulos activos; `energy_modules[].name` es el nombre para mostrar).
- Que el servicio valide el token en cada petición, arme el alcance con `companies` e ignore `scope_enterprise_ids`.
- Que lea los datos por los endpoints del backend con el token del usuario, no directo de la base.

En la práctica eso repite casi toda la fase 3, con un despliegue más.

---

## Fase 4: Estimado más cercano a la factura

- **Demanda de 15 minutos.**
  - `potencia_activa_generacion_punta` (`apps/enterprises/services/billing/energy.py:365`) toma la mayor suma de 1 minuto entre 18:00 y 23:00.
  - Las facturas cobran demanda de 15 minutos, y Kallpa cobra potencia y peaje principal sobre la demanda coincidente con la máxima del sistema. En junio, la coincidente fue cerca de 9 % menor que la máxima propia en HP.
  - En junio, la plataforma estimó 462.33 kW (1 minuto, 25/06 19:03); el máximo de 15 minutos de los mismos medidores fue 449.62 kW (19:00 a 19:15). Kallpa cobró sobre 541 kW. La diferencia grande no es por el minuto: es la cobertura de los medidores (ver A1).
  - Calcular por intervalos de 15 minutos. Mientras COES no publique el momento coincidente, el estimado es un tope.
- **Cargos sin fórmula.**
  - `potencia_activa_redes_distribucion_punta` (VAD en HP) devuelve `None` (`energy.py:492`), igual que otras siete fórmulas (líneas 511 a 804).
  - Peajes, alumbrado, mantenimiento, FOSE, LER y FISE no tienen concepto.
  - En junio, lo que no tiene fórmula (incluido el VAD) fue cerca del 97 % de lo facturado en soles antes de IGV.
  - Opción mientras no haya fórmulas: que `billing-calculate` agregue esas líneas tomadas de la última factura publicada, marcadas como tales.
  - `first_max_demand_last_six_months` y `second_max_demand_last_six_months` (`apps/enterprises/models.py:109`) existen, pero ningún código los llena ni los lee.
- **Una sola regla de tarifa de energía.** Hoy hay tres:
  - La facturación aplica la tarifa de HP o de HFP según la hora.
  - `value_cost` de `graph-especific` (`apps/readings/api/v1/views/energy_views.py:493`) usa el promedio de ambas y lo etiqueta con `BillingData.currency`, aunque el concepto tenga otra moneda en `BillingActive.currency`.
  - Las alertas de sobreconsumo (`apps/alerts/utils/energy_rate.py:7`) leen solo `charge_for_active_energy`: las sedes con tarifas de HP y HFP no reciben montos en sus alertas.
  - Propuesta: un helper `energy_rate_at(headquarter, local_dt) -> (rate_per_kwh, currency)`, usado en los tres lugares. Aplica la tarifa de HP de 18:00 a 23:00 si hay tarifas por franja, convierte MWh a kWh y toma la moneda del concepto o, si no tiene, la de `BillingData`.

## Fase 5: Correcciones encontradas en la revisión

La lista completa, con su efecto, está en "Problemas encontrados" (tabla B). Aquí quedan las que no pertenecen a otra fase.

- `consumption-distribution` arma "Otros" solo para los tableros 4 y 35 (`apps/enterprises/api/v1/views.py:650`). Ofrecerlo para cualquier tablero con `?other_loads=true`, sin cambiar la respuesta por defecto.
- La clave de caché `main_point_ids_{id}` se llena con dos consultas distintas: una filtra tableros activos (`energy.py:75`) y la otra no (`energy.py:411`). El resultado depende de qué concepto se calcula primero. Usar un solo helper.
- `powers/graph` por hora o por día arma fechas sin zona horaria y llama `.astimezone(pytz.UTC)` (`apps/readings/api/v1/views/power_views.py:364`). Python usa entonces la zona del sistema operativo: si el servidor está en UTC, cada día empieza a las 19:00 (hora de Lima) del día anterior. Usar `PERU_TIMEZONE.localize(...)`.
- Hay `print()` en las fórmulas de facturación (`energy.py:276, 353, 476, 581, 658, 751`). Pasarlos a `logger.debug`.
- `tariff-pdfs` mezcla PDF de agua y de energía (ver fase 1).

## Pruebas sugeridas

En `apps/enterprises/tests/` y `apps/assistant/tests/`, con `TestCase`, como las pruebas de facturación que ya existen:

- Parser con un texto sintético con la misma estructura que la factura (no la factura real).
- Validaciones bloqueantes.
- Reparto: puntos + "Sin medición y pérdidas" + cargos de sede cuadran al céntimo por moneda; un punto paga su medida × precio unitario; un tablero cuyos circuitos suman más que su general genera aviso.
- Permisos: sede de otra empresa → 404; usuario sin `tarifario` → 403; herramienta del asistente con una sede ajena → error.

## Por confirmar

- Zona horaria del sistema operativo del servidor (`timedatectl`), por el punto de `powers/graph`.
- **Salaverry, en sitio:** cómo se alimentan TTA-TR1 y TGE-TR1 (A2), revisión del medidor general de TG-TR1 (A3) y los huecos de TF-UMAS 1 (A4).
- Si las demás sedes tienen la misma cobertura baja. El prototipo la calcula en `meters_vs_invoice` cuando se carga una factura de la sede.
- **Regla del VAD:** en junio se cobró sobre 607.80 kW, que no es ninguna demanda del mes. Si es el promedio de las dos mayores demandas de los últimos 6 meses, un pico se sigue pagando hasta 6 meses. Confirmarlo con Kallpa; cambia los consejos de ahorro.
- Si el VAD fuera de punta corresponde a `exceso_potencia_redes_distribucion_fuera_punta`.
- Si los subtableros siempre cuelgan de un circuito de un tablero principal (para llenar `fed_by`).
- Si alguna sede recibe dos facturas en el mismo mes (generador y distribuidora). En ese caso, el `unique_together` de `HeadquarterTariffPdf` tendría que incluir el proveedor.
- Proveedor del modelo (OpenRouter o Bedrock) y cuánto tiempo se guardan las conversaciones.
- **Histórico:** si se quieren leer los PDF antiguos (hoy enlaces de Drive) para comparar mes a mes desde el inicio.

## Fuera de alcance por ahora

- Que el cliente suba facturas.
- Conversión de moneda.
- Facturas escaneadas (OCR) y otros proveedores. Para esos, una extracción con IA puede servir, pero tiene que pasar las mismas validaciones.
