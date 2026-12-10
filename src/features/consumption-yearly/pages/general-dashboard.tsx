import { useMemo, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Building2, CalendarRange, Droplets, Zap } from 'lucide-react'
import { DashboardShell } from '@/features/dashboard/components/shell'
import { ModulesMenu } from '@/features/dashboard/components/modules-menu'
import { ToolbarSegmented } from '@/features/dashboard/components/network-map-ui'
import { useResource } from '@/features/auth/hooks/use-resource'
import { ENERGY_HOME_URL } from '@/features/auth/lib/modules'
import { ALL_SEDES_PARAM } from '@/features/dashboard/lib/network-company'
import { usePersistFilterSelection } from '@/hooks/use-persist-filter-selection'
import type { ConsumptionYearlyMonthBase, ConsumptionYearlyResponse, Resource, YearlySede } from '../types'
import { useYearlySedes } from '../hooks/use-yearly-sedes'
import { useConsumptionYearly } from '../hooks/use-consumption-yearly'
import { mergeYearlySedes, resolveSedeSelection } from '../lib/yearly-sedes'
import {
  cycleRows,
  describeSedeGap,
  monthsInOtherCurrency,
  otherCurrencyAmounts,
  rankSedes,
  yearSpan,
  type SedeSource,
} from '../lib/sede-breakdown'
import { paramToNumber, type GeneralSearch } from '../lib/yearly-search'
import {
  amountIn,
  amountsOf,
  buildSedeSeries,
  closedMonths,
  compareSameMonths,
  findYear,
  isCurrentCycle,
  isUnsettled,
  latestCalculatedAt,
  monthOf,
  monthlyAverage,
  peakMonth,
  pickMainCurrency,
  rankMonths,
  resolveYear,
  yearValues,
  type YearlyMetric,
} from '../lib/yearly-data'
import {
  RESOURCE_META,
  amountParts,
  currencySymbol,
  formatAmount,
  formatCalculatedAt,
  formatCompact,
  formatCompactAmount,
  formatConsumption,
  monthName,
  monthsLabel,
} from '../lib/yearly-format'
import { YearToolbar } from '../components/year-toolbar'
import { LoadingState } from '../components/year-loading'
import { MonthBars } from '../components/month-bars'
import { SedeRanking } from '../components/sede-ranking'
import { CycleTable } from '../components/cycle-table'
import { GeneralHero } from '../components/general-hero'
import { TopMonths } from '../components/top-months'
import { SedePicker, type SedePick } from '../components/sede-picker'
import { ChartLegend, DeltaText, ErrorLine, SectionCard, StateCard } from '../components/year-ui'

const NO_SEDES: YearlySede[] = []
const RESOURCE_ICON = { energy: Zap, water: Droplets } as const
/** Color de lo que suma luz y agua (gasto total, promedio, detalle). */
const TOTAL_COLOR = '#4D5A63'

export interface GeneralDashboardProps {
  search: GeneralSearch
  onSearchChange: (patch: Partial<GeneralSearch>) => void
}

/** Dashboard General: luz y agua de las sedes del usuario, por año (el Panel Dashboard, en cambio, es el detalle de tableros y puntos). */
export function GeneralDashboardPage(props: GeneralDashboardProps) {
  return (
    // Sin sidebar, como el Mapa de Red: todo el ancho para la gráfica y las sedes; los módulos van en el menú «Módulos».
    <DashboardShell showSidebar={false}>
      <GeneralDashboardContent {...props} />
    </DashboardShell>
  )
}

interface ResourceView {
  resource: Resource
  response: ConsumptionYearlyResponse
  unit: string
  currency: string | null
}

/** Suma mes a mes de dos series (null solo si las dos lo son). */
function addMonths(a: Array<number | null>, b: Array<number | null>): Array<number | null> {
  return a.map((value, i) => (value == null && b[i] == null ? null : (value ?? 0) + (b[i] ?? 0)))
}

const EMPTY_MONTHS: Array<number | null> = Array(12).fill(null)
/** Con menos meses cerrados no se muestra un promedio por mes (sería casi el mismo mes). */
const MIN_MONTHS_FOR_AVERAGE = 3

/** Meses del año (1-12) con ciclo que cumplen `test`. */
function monthsWhere(
  year: { months: ConsumptionYearlyMonthBase[] } | null | undefined,
  test: (month: ConsumptionYearlyMonthBase) => boolean
): number[] {
  return (year?.months ?? []).filter((m) => m.has_cycle && test(m)).map((m) => m.month)
}

/** «3 sedes: A, B y C»; con más de 4, «9 sedes: A, B, C y 6 más». */
function sedeListText(names: string[]): string | null {
  if (names.length === 0) return null
  const shown = names.length > 4 ? names.slice(0, 3) : names
  const rest = names.length - shown.length
  const list =
    rest > 0
      ? `${shown.join(', ')} y ${rest} más`
      : shown.length > 1
        ? `${shown.slice(0, -1).join(', ')} y ${shown[shown.length - 1]}`
        : shown[0]
  return `${names.length} ${names.length === 1 ? 'sede' : 'sedes'}: ${list}`
}

export function GeneralDashboardContent({ search, onSearchChange }: GeneralDashboardProps) {
  const { enabledResources } = useResource()
  const hasEnergy = enabledResources.includes('energy')
  const hasWater = enabledResources.includes('water')
  // Con un solo servicio los textos no hablan del otro ("Cargando histórico de luz...", no "de luz y agua").
  const servicesLabel = hasEnergy && hasWater ? 'Luz y agua' : hasWater ? 'Agua' : 'Luz'

  // ─── Sedes de los dos servicios (mismo id = misma sede) ───────────────────
  const energySedesQuery = useYearlySedes('energy', hasEnergy)
  const waterSedesQuery = useYearlySedes('water', hasWater)
  const energySedes = energySedesQuery.data ?? NO_SEDES
  const waterSedes = waterSedesQuery.data ?? NO_SEDES
  const allSedes = useMemo(() => mergeYearlySedes(energySedes, waterSedes), [energySedes, waterSedes])
  const selection = useMemo(
    () => resolveSedeSelection(allSedes, { ubicacion: search.ubicacion, sede: search.sede }),
    [allSedes, search.ubicacion, search.sede]
  )
  const selectedSede = selection.sede?.id ?? null
  usePersistFilterSelection('energy', { sede: { value: selectedSede, candidates: energySedes } })
  usePersistFilterSelection('water', { sede: { value: selectedSede, candidates: waterSedes } })

  const energyIds = useMemo(() => {
    const selected = new Set(selection.ids)
    return energySedes.filter((s) => selected.has(s.id)).map((s) => s.id).sort((a, b) => a - b)
  }, [energySedes, selection.ids])
  const waterIds = useMemo(() => {
    const selected = new Set(selection.ids)
    return waterSedes.filter((s) => selected.has(s.id)).map((s) => s.id).sort((a, b) => a - b)
  }, [waterSedes, selection.ids])

  const energy = useConsumptionYearly('energy', {
    sedeIds: energyIds,
    probeSedeId: energySedes[0]?.id ?? null,
    enabled: hasEnergy && energySedesQuery.isSuccess,
  })
  const water = useConsumptionYearly('water', {
    sedeIds: waterIds,
    probeSedeId: waterSedes[0]?.id ?? null,
    enabled: hasWater && waterSedesQuery.isSuccess,
  })

  const energyView = useMemo<ResourceView | null>(
    () => (energy.data ? { resource: 'energy', response: energy.data, unit: energy.data.unit, currency: pickMainCurrency([energy.data]) } : null),
    [energy.data]
  )
  const waterView = useMemo<ResourceView | null>(
    () => (water.data ? { resource: 'water', response: water.data, unit: water.data.unit, currency: pickMainCurrency([water.data]) } : null),
    [water.data]
  )
  const views = [energyView, waterView].filter((v): v is ResourceView => v != null)
  // Moneda común para sumar luz y agua (no se convierten monedas).
  const commonCurrency = pickMainCurrency(views.map((v) => v.response))
  const metric: YearlyMetric = search.ver === 'consumo' || !commonCurrency ? 'consumo' : 'monto'

  const years = [...new Set(views.flatMap((v) => v.response.available_years))].sort((a, b) => a - b)
  const year = resolveYear(years, paramToNumber(search.anio))
  // El mes elegido en la gráfica; sin mes, el detalle por sede muestra el año completo.
  const selectedMonth = paramToNumber(search.mes)

  const set = {
    // Una sede, una ubicación o todas: lo que se eligió en el título de la cabecera.
    scope: (pick: SedePick) =>
      onSearchChange({ ubicacion: pick.ubicacion, sede: pick.sede != null ? String(pick.sede) : undefined, mes: undefined }),
    year: (value: number) => onSearchChange({ anio: String(value), mes: undefined }),
    metric: (value: YearlyMetric) => onSearchChange({ ver: value === 'consumo' ? 'consumo' : undefined }),
    // Otro clic en el mes elegido lo suelta: vuelve al año.
    month: (value: number) => onSearchChange({ mes: value === selectedMonth ? undefined : String(value) }),
  }

  const queries = [hasEnergy ? energy : null, hasWater ? water : null].filter((q) => q != null)
  const failed: Resource[] = [hasEnergy && energy.isError ? 'energy' : null, hasWater && water.isError ? 'water' : null].filter(
    (r): r is Resource => r != null
  )
  const retryFailed = () => {
    if (failed.includes('energy')) energy.retry()
    if (failed.includes('water')) water.retry()
  }

  // Del resumen al detalle, con lo mismo que se ve aquí: la sede a la vista o, si son
  // varias, todas las sedes juntas en el Mapa de Red.
  const mapSedeId = selection.sede?.id ?? (selection.ids.length === 1 ? selection.ids[0] : null)
  const mapSede = mapSedeId != null ? (energySedes.find((s) => s.id === mapSedeId) ?? null) : null
  const mapScope = mapSede ? String(mapSede.id) : energyIds.length > 1 ? ALL_SEDES_PARAM : undefined
  const mapScopeName = mapSede ? ` de ${mapSede.name}` : mapScope === ALL_SEDES_PARAM ? ' de todas las sedes' : ''
  const mapSearch = { sede: mapScope, periodo: 'mes' as const }
  const mapTitle = `Mapa de Red${mapScopeName}: consumo de este mes por tablero`
  const mapLinkClass =
    'inline-flex items-center gap-1 rounded text-xs font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
  const mapLink = hasEnergy ? (
    <Link to={ENERGY_HOME_URL} search={mapSearch} title={mapTitle} className={mapLinkClass}>
      Ver dónde se consume
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  ) : null

  const toolbar = (
    <YearToolbar
      title="Dashboard General"
      leading={<ModulesMenu />}
      isLoading={energySedesQuery.isLoading || waterSedesQuery.isLoading}
      years={years}
      year={year}
      onYearChange={set.year}
    />
  )

  // La sede se elige en el título grande de la cabecera (con una sola sede, es solo texto).
  const scopeLabel =
    selection.sede?.name ??
    selection.locations.find((l) => l.value === selection.ubicacion)?.label ??
    (allSedes.length === 1 ? allSedes[0].name : 'Todas las sedes')
  const picker =
    allSedes.length > 1 ? (
      <SedePicker
        label={scopeLabel}
        sedes={allSedes}
        locations={selection.locations}
        ubicacion={selection.ubicacion}
        sedeId={selectedSede}
        onChange={set.scope}
      />
    ) : null
  // Sin datos que mostrar, igual se puede cambiar de sede.
  const pickerOnly = picker ? (
    <div className="rounded-2xl border border-border/70 bg-[#F5F5F0] px-6 py-4 shadow-soft">
      <p className="label-executive">Sede</p>
      <div className="mt-1">{picker}</div>
    </div>
  ) : null

  let body: ReactNode
  if (enabledResources.length === 0) {
    body = <StateCard icon={Building2} text="Tu usuario no tiene luz ni agua habilitados." />
  } else if ((energySedesQuery.isError || waterSedesQuery.isError) && allSedes.length === 0) {
    body = (
      <ErrorLine
        text="No se pudieron cargar las sedes."
        onRetry={() => {
          void energySedesQuery.refetch()
          void waterSedesQuery.refetch()
        }}
      />
    )
  } else if (energySedesQuery.isLoading || waterSedesQuery.isLoading) {
    body = <LoadingState text="Cargando datos..." />
  } else if (allSedes.length === 0) {
    body = <StateCard icon={Building2} text="No hay sedes disponibles para tu usuario." />
  } else if (selection.ids.length === 0) {
    body = (
      <div className="space-y-4">
        {pickerOnly}
        <StateCard icon={Building2} text="No hay sedes en esta ubicación." />
      </div>
    )
  } else if (failed.length > 0 && failed.length === queries.length) {
    body = (
      <div className="space-y-4">
        {pickerOnly}
        <ErrorLine text="No se pudo cargar el histórico anual. Intenta de nuevo en unos minutos." onRetry={retryFailed} />
      </div>
    )
  } else if (queries.some((q) => q.isLoading)) {
    body = <LoadingState text={`Cargando histórico de ${servicesLabel.toLowerCase()}...`} />
  } else if (year == null) {
    body = (
      <div className="space-y-4">
        {pickerOnly}
        <StateCard icon={CalendarRange} text="Todavía no hay ciclos de facturación para esta selección." />
      </div>
    )
  } else {
    const lanes = views.map((view) => {
      const meta = RESOURCE_META[view.resource]
      const yearData = findYear(view.response, year)
      const prevYearData = findYear(view.response, year - 1)
      const consumption = yearValues(yearData, 'consumo', null)
      const prevConsumption = yearValues(prevYearData, 'consumo', null)
      // Los montos van en la moneda común: son los que se pueden sumar entre servicios.
      const amount = yearValues(yearData, 'monto', commonCurrency)
      const prevAmount = yearValues(prevYearData, 'monto', commonCurrency)
      const current = metric === 'monto' ? amount : consumption
      const previous = metric === 'monto' ? prevAmount : prevConsumption
      return {
        ...view,
        meta,
        yearData,
        prevYearData,
        consumption,
        amount,
        prevAmount,
        current,
        previous,
        consumptionTotal: yearData?.consumption ?? null,
        amountTotal: yearData && commonCurrency ? amountIn(yearData, commonCurrency) : null,
        // Las variaciones dejan fuera el ciclo vigente (va a medias).
        closedAmount: closedMonths(yearData, amount),
        change: compareSameMonths(closedMonths(yearData, current), previous),
        format: (value: number | null) =>
          metric === 'monto' ? formatAmount(value, commonCurrency) : formatConsumption(value, view.unit),
      }
    })

    const spend = lanes.reduce((acc, l) => addMonths(acc, l.amount), EMPTY_MONTHS)
    const prevSpend = lanes.reduce((acc, l) => addMonths(acc, l.prevAmount), EMPTY_MONTHS)
    const spendTotal = lanes.some((l) => l.amountTotal != null)
      ? lanes.reduce((acc, l) => acc + (l.amountTotal ?? 0), 0)
      : null
    const spendCmp = compareSameMonths(
      lanes.reduce((acc, l) => addMonths(acc, l.closedAmount), EMPTY_MONTHS),
      prevSpend
    )
    const both = lanes.length > 1
    // Montos en otra moneda: no se suman al total; van aparte, con sus meses («+ S/1,764 (mar–oct)»).
    const excluded = lanes.flatMap((l) =>
      otherCurrencyAmounts(l.yearData, commonCurrency).map(
        (o) => `+ ${formatAmount(o.amount, o.currency)}${both ? ` de ${l.meta.label.toLowerCase()}` : ''} (${monthsLabel(o.months)})`
      )
    )
    const versus = (months: number[]) => `vs ${monthsLabel(months)} ${year - 1}`
    const noPrevious = `Sin datos de ${year - 1} para comparar`
    // Promedio sin los meses con un ciclo vigente (van a medias), y solo con 3 meses
    // cerrados o más: con uno o dos, el «promedio» es casi el mismo mes.
    const closedSpend = spend.map((value, i) => (lanes.some((l) => isCurrentCycle(monthOf(l.yearData, i + 1))) ? null : value))
    const avgSpend =
      closedSpend.filter((v) => v != null).length >= MIN_MONTHS_FOR_AVERAGE ? monthlyAverage(closedSpend) : null

    // ─── Cabecera: de qué sede y de qué año es todo, y cuánto se gastó ─────────
    const sedeNames = new Map(allSedes.map((s) => [s.id, s.name]))
    const inView = new Set(selection.ids)
    const sedesInView = allSedes.filter((s) => inView.has(s.id)).sort((a, b) => a.name.localeCompare(b.name, 'es'))
    const onlySede = sedesInView.length === 1 ? sedesInView[0] : null
    const locationLabel = selection.locations.find((l) => l.value === selection.ubicacion)?.label ?? null
    const heroScope = onlySede
      ? { kind: 'sede' as const, title: onlySede.name, detail: onlySede.department?.name ?? null }
      : { kind: 'sedes' as const, title: locationLabel ?? 'Todas las sedes', detail: sedeListText(sedesInView.map((s) => s.name)) }
    const subject = onlySede ? onlySede.name : locationLabel ? `las sedes de ${locationLabel}` : 'todas las sedes'
    // Cuentan como facturados los meses que entran en el gasto total (con monto en su moneda).
    const span = yearSpan(
      lanes.map((l) => l.yearData),
      commonCurrency ? (m) => amountIn(m, commonCurrency) != null : undefined
    )

    const hero = (
      <GeneralHero
        scope={heroScope}
        picker={picker}
        year={year}
        span={span}
        spanCurrency={excluded.length > 0 && commonCurrency ? currencySymbol(commonCurrency).trim() : null}
        totalLabel="Gasto total"
        sentence={`Lo que ${onlySede ? 'gastó' : 'gastaron'} ${subject} en ${year}${both ? ', luz y agua' : ''}`}
        total={amountParts(spendTotal, commonCurrency)}
        // De qué meses es la cifra: «$38,551 (nov–dic)».
        totalMonths={commonCurrency && span.months.length > 0 ? monthsLabel(span.months) : null}
        totalContext={
          <>
            {avgSpend != null && <span className="block">≈ {formatAmount(avgSpend, commonCurrency)} al mes</span>}
            {excluded.length > 0 && (
              <span className="block">
                <span className="font-mono">{excluded.join(' · ')}</span> en otra moneda: no se suma al total
              </span>
            )}
            {!commonCurrency && <span className="block">Sin montos facturados en {year}</span>}
          </>
        }
        change={spendCmp.months.length > 0 ? { pct: spendCmp.pct, label: versus(spendCmp.months) } : null}
        note={noPrevious}
        services={lanes.map((l) => {
          // Si el consumo y el monto no son de los mismos meses, cada cifra lleva los suyos.
          const consumptionMonths = monthsWhere(l.yearData, (m) => m.consumption != null)
          const amountMonths = commonCurrency ? monthsWhere(l.yearData, (m) => amountIn(m, commonCurrency) != null) : []
          const differ = consumptionMonths.join() !== amountMonths.join()
          return {
            key: l.resource,
            label: l.meta.label,
            icon: RESOURCE_ICON[l.resource],
            color: l.meta.color,
            amount: l.amountTotal != null ? formatAmount(l.amountTotal, commonCurrency) : null,
            consumption: formatConsumption(l.consumptionTotal, l.unit),
            consumptionMonths: differ && consumptionMonths.length > 0 ? monthsLabel(consumptionMonths) : null,
            amountMonths:
              amountMonths.length > 0 && (differ || amountMonths.join() !== span.months.join()) ? monthsLabel(amountMonths) : null,
            share: both && spendTotal && l.amountTotal != null ? l.amountTotal / spendTotal : null,
            action: l.resource === 'energy' ? mapLink : undefined,
          }
        })}
      />
    )

    const updated = formatCalculatedAt(
      lanes.map((l) => latestCalculatedAt(l.yearData)).filter((v): v is string => v != null).sort().pop() ?? null
    )
    const hasUnsettled = lanes.some((l) => Array.from({ length: 12 }, (_, i) => isUnsettled(monthOf(l.yearData, i + 1))).some(Boolean))

    // ─── Debajo de la gráfica: cada sede o, con una sede, cada ciclo ────────────
    // Todo sale de `consumption-yearly`: las sedes de `periods` (pedido de varias sedes) y
    // los ciclos de los meses (pedido de una sede). Sin `billing-calculate` por tablero.
    const multiSede = selection.ids.length > 1
    const periodLabel = selectedMonth != null ? monthName(selectedMonth, 'title') : 'todo el año'
    const selectSede = (id: number) =>
      onSearchChange({ sede: String(id), mes: selectedMonth != null ? String(selectedMonth) : undefined })

    let breakdown: ReactNode
    if (multiSede) {
      const sourceOf = (l: (typeof lanes)[number]): SedeSource => ({
        key: l.resource,
        label: l.meta.label,
        color: l.meta.color,
        series: buildSedeSeries(l.response),
      })
      // En S/ luz y agua se suman; en consumo cada servicio va aparte (kWh y m³ no se suman).
      const groups =
        metric === 'monto'
          ? [{ key: 'monto', title: 'Gasto por sede', sources: lanes.map(sourceOf), format: (v: number) => formatAmount(v, commonCurrency) }]
          : lanes.map((l) => ({
              key: l.resource,
              title: `${l.meta.label} por sede`,
              sources: [sourceOf(l)],
              format: (v: number) => formatConsumption(v, l.unit),
            }))
      breakdown = (
        // Uno debajo del otro: a lo ancho, las barras de las sedes tienen espacio para compararse.
        <div className="space-y-4">
          {groups.map((group) => {
            const rows = rankSedes({
              sources: group.sources,
              sedeIds: selection.ids,
              names: sedeNames,
              year,
              month: selectedMonth,
              metric,
              currency: commonCurrency,
            })
            const gap = describeSedeGap(rows, metric)
            return rows.length === 0 ? (
              <StateCard key={group.key} icon={Building2} text={`Ninguna sede tiene ciclo en ${periodLabel}.`} />
            ) : (
              <SedeRanking
                key={group.key}
                title={`${group.title} · ${periodLabel}`}
                description={gap ?? 'Lo facturado en los ciclos de cada sede'}
                rows={rows.map((row) => ({
                  id: row.id,
                  name: row.name,
                  segments: row.values.flatMap((value, i) =>
                    value != null
                      ? [{ value, color: group.sources[i].color, label: `${group.sources[i].label}: ${group.format(value)}` }]
                      : []
                  ),
                  total: row.total,
                  totalLabel: `${group.format(row.total)} · ${Math.round(row.share * 100)}%`,
                  change: row.change,
                }))}
                onSelect={selectSede}
              />
            )
          })}
        </div>
      )
    } else {
      breakdown = (
        <SectionCard
          title={
            <>
              Ciclos de facturación{onlySede && <span className="font-normal text-text-muted"> · {onlySede.name}</span>}
            </>
          }
          description="Cada ciclo con su consumo, su monto y cuánto cambió"
        >
          <CycleTable
            year={year}
            metric={metric}
            selectedMonth={selectedMonth}
            onSelectMonth={set.month}
            lanes={lanes.map((l) => ({
              key: l.resource,
              label: l.meta.label,
              icon: RESOURCE_ICON[l.resource],
              color: l.meta.color,
              unit: l.unit,
              currency: commonCurrency,
              rows: cycleRows({
                yearData: l.yearData,
                prevYearData: l.prevYearData,
                metric,
                currency: commonCurrency,
                unit: l.unit,
              }),
            }))}
          />
        </SectionCard>
      )
    }

    // ─── Gasto por mes: la tarjeta más visual, para ver dónde se fue la plata ───
    const chartHint =
      selectedMonth != null
        ? `Otro clic en ${monthName(selectedMonth, 'title')} vuelve al año completo`
        : multiSede
          ? 'Clic en un mes para ver cada sede en ese mes'
          : 'Clic en un mes para marcar su ciclo'
    // Meses con ciclo cuyo monto está en otra moneda: no tienen barra en la moneda principal.
    const otherCurrencyNotes =
      metric === 'monto'
        ? lanes.flatMap((l) => {
            const months = monthsInOtherCurrency(l.yearData, commonCurrency)
            return months.length > 0 ? [`${l.meta.label}: ${monthsLabel(months)} con monto en otra moneda`] : []
          })
        : []
    const missingLabel = (months: Array<ConsumptionYearlyMonthBase | undefined>) => {
      if (metric !== 'monto') return 'sin consumo'
      const others = [...new Set(months.flatMap((m) => (m?.has_cycle ? Object.keys(amountsOf(m)) : [])))]
      return others.length > 0 ? `en ${others.map((c) => currencySymbol(c).trim()).join(' + ')}` : 'sin monto'
    }
    /** La línea del promedio solo dice algo con 3 meses cerrados o más. */
    const averageOf = (closed: Array<number | null>, format: (v: number) => string) => {
      const count = closed.filter((v) => v != null).length
      const avg = monthlyAverage(closed)
      return count >= MIN_MONTHS_FOR_AVERAGE && avg != null ? { value: avg, label: `Promedio ${format(avg)} al mes` } : null
    }
    const inProgressMonths = new Set(
      Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => lanes.some((l) => isCurrentCycle(monthOf(l.yearData, m))))
    )
    const sumOf = (values: Array<number | null>) => values.reduce<number>((acc, v) => acc + (v ?? 0), 0)

    // En S/, luz y agua van en la misma barra (misma moneda, misma escala): se ve el gasto
    // de cada mes y cuánto puso cada servicio. En consumo, cada servicio en su unidad.
    const stacked = metric === 'monto' && commonCurrency != null
    const chartRows = stacked
      ? [
          {
            key: 'gasto',
            label: null,
            values: spend,
            color: lanes[0]?.meta.color ?? TOTAL_COLOR,
            data: spend.map((value, i) => {
              const months = lanes.map((l) => monthOf(l.yearData, i + 1))
              return {
                value,
                previous: prevSpend[i],
                unsettled: months.some((m) => isUnsettled(m)),
                inProgress: months.some((m) => isCurrentCycle(m)),
                hasCycle: months.some((m) => !!m?.has_cycle),
                missingLabel: missingLabel(months),
                segments: lanes.flatMap((l) =>
                  l.amount[i] != null
                    ? [{ value: l.amount[i]!, color: l.meta.color, label: `${l.meta.label} ${formatAmount(l.amount[i], commonCurrency)}` }]
                    : []
                ),
              }
            }),
            average: averageOf(closedSpend, (v) => formatCompactAmount(v, commonCurrency)),
            formatLabel: (v: number) => formatCompactAmount(v, commonCurrency),
            formatFull: (v: number) => formatAmount(v, commonCurrency),
          },
        ]
      : lanes.map((l) => ({
          key: l.resource,
          label: l,
          values: l.current,
          color: l.meta.color,
          data: l.current.map((value, i) => {
            const month = monthOf(l.yearData, i + 1)
            return {
              value,
              previous: l.previous[i],
              unsettled: isUnsettled(month),
              inProgress: isCurrentCycle(month),
              hasCycle: !!month?.has_cycle,
              missingLabel: missingLabel([month]),
            }
          }),
          average: averageOf(closedMonths(l.yearData, l.current), (v) => l.format(v)),
          formatLabel: (v: number) => (metric === 'monto' ? formatCompactAmount(v, commonCurrency) : formatCompact(v)),
          formatFull: (v: number) => `${l.meta.label}: ${l.format(v)}`,
        }))
    // Los meses que más pesan, al lado: con una sola escala (gasto, o el consumo de un servicio).
    const focus = chartRows.length === 1 ? chartRows[0] : null
    const hasPrevious = chartRows.some((r) => r.data.some((d) => d.previous != null))

    const chartCard = (
      <SectionCard
        title={metric === 'monto' ? 'Gasto por mes' : 'Consumo por mes'}
        description={
          stacked && both
            ? 'Luz y agua en la misma barra · cada mes suma los ciclos que terminan en él'
            : !stacked && both
              ? 'Cada servicio en su unidad y con su escala · cada mes suma los ciclos que terminan en él'
              : 'Cada mes suma los ciclos que terminan en él'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ToolbarSegmented
              label="Ver"
              options={[
                { value: 'monto', label: commonCurrency ? currencySymbol(commonCurrency).trim() : 'Monto', disabled: !commonCurrency },
                { value: 'consumo', label: 'Consumo' },
              ]}
              value={metric}
              onChange={set.metric}
            />
          </div>
        }
      >
        <div className="flex flex-col gap-x-6 gap-y-5 px-3 pb-4 pt-5 sm:px-5 lg:flex-row">
          <div className="min-w-0 flex-1 space-y-3">
            {chartRows.map((row, index) => {
              const lane = row.label
              const Icon = lane ? RESOURCE_ICON[lane.resource] : null
              // Si el servicio de arriba tiene los mismos meses vacíos, el rótulo del hueco no se repite.
              const emptyKey = (r: (typeof chartRows)[number]) => r.data.map((d) => d.value == null && d.previous == null && !d.hasCycle).join()
              const sameGapsAsAbove = index > 0 && emptyKey(chartRows[index - 1]) === emptyKey(row)
              return (
                <div key={row.key}>
                  {lane && Icon && (
                    <p className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Icon className="h-4 w-4" style={{ color: lane.meta.color }} aria-hidden="true" />
                        {lane.meta.label}
                      </span>
                      <span className="font-mono text-xs font-normal tabular-nums text-text-secondary">
                        {lane.format(metric === 'monto' ? lane.amountTotal : lane.consumptionTotal)}
                      </span>
                      {lane.change.months.length > 0 && <DeltaText pct={lane.change.pct} className="text-[11px]" />}
                    </p>
                  )}
                  <MonthBars
                    data={row.data}
                    year={year}
                    color={row.color}
                    formatLabel={row.formatLabel}
                    formatFull={row.formatFull}
                    selectedMonth={selectedMonth}
                    peakMonth={peakMonth(row.values)}
                    onSelect={set.month}
                    height={stacked ? 250 : 170}
                    showMonthNames={index === chartRows.length - 1}
                    showGapLabels={!sameGapsAsAbove}
                    average={row.average?.value ?? null}
                    total={sumOf(row.values)}
                  />
                </div>
              )
            })}
          </div>
          {focus && (
            <TopMonths
              title={metric === 'monto' ? 'Dónde se concentra el gasto' : 'Dónde se concentra el consumo'}
              months={rankMonths(focus.values, 4)}
              inProgress={inProgressMonths}
              format={focus.formatFull}
              color={focus.color}
              selectedMonth={selectedMonth}
              onSelect={set.month}
              shareLabel={
                metric === 'monto' && excluded.length > 0 && commonCurrency
                  ? `del total en ${currencySymbol(commonCurrency).trim()}`
                  : 'del año'
              }
              className="lg:w-72 lg:shrink-0 lg:border-l lg:border-border/70 lg:pl-6"
            />
          )}
        </div>
        <ChartLegend
          legend={[
            ...lanes.map((l) => ({ kind: 'bar' as const, label: l.meta.label, color: l.meta.color })),
            ...(focus?.average ? [{ kind: 'average' as const, label: focus.average.label }] : []),
            ...(hasPrevious ? [{ kind: 'previous' as const, label: `${year - 1}, mismo mes` }] : []),
            ...(hasUnsettled ? [{ kind: 'unsettled' as const, label: 'Puede cambiar', color: '#88939B' }] : []),
          ]}
          notes={[
            ...(chartRows.some((r) => r.average) ? ['Barras más claras: bajo el promedio'] : []),
            ...otherCurrencyNotes,
            ...(updated ? [`Actualizado: ${updated}`] : []),
          ]}
          hint={chartHint}
        />
      </SectionCard>
    )

    body = (
      <div className="space-y-4">
        {failed.length > 0 && (
          <ErrorLine
            text={`No se pudo cargar el histórico de ${failed.map((r) => RESOURCE_META[r].label.toLowerCase()).join(' y ')}.`}
            onRetry={retryFailed}
          />
        )}
        {hero}
        {chartCard}
        {breakdown}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {toolbar}
      {body}
    </div>
  )
}
