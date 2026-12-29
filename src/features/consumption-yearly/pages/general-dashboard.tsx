import { useMemo, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Building2, CalendarRange, Droplets, MousePointerClick, ReceiptText, ScanSearch, Zap } from 'lucide-react'
import { DashboardShell } from '@/features/dashboard/components/shell'
import { ModulesMenu } from '@/features/dashboard/components/modules-menu'
import { ToolbarSegmented } from '@/features/dashboard/components/network-map-ui'
import { useResource } from '@/features/auth/hooks/use-resource'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { ENERGY_HOME_URL } from '@/features/auth/lib/modules'
import { ALL_SEDES_PARAM } from '@/features/dashboard/lib/network-company'
import { usePersistFilterSelection } from '@/hooks/use-persist-filter-selection'
import { cn } from '@/lib/utils'
import type { ConsumptionYearlyMonthBase, ConsumptionYearlyResponse, Resource, YearlySede } from '../types'
import { useYearlySedes } from '../hooks/use-yearly-sedes'
import { useConsumptionYearly } from '../hooks/use-consumption-yearly'
import { mergeYearlySedes, resolveSedeSelection } from '../lib/yearly-sedes'
import { cycleRows, describeSedeGap, monthsInOtherCurrency, otherCurrencyAmounts, topSedes } from '../lib/sede-breakdown'
import { detectFindings, type Finding } from '../lib/findings'
import { MAX_COMPARE_YEARS, paramToNumber, parseYearList, type GeneralSearch } from '../lib/yearly-search'
import {
  availableYears,
  describeCalendarGap,
  monthOrder,
  resolveCompareYears,
  sedeVariations,
  unitPrice,
  yearLabel,
  yearLine,
  type CalendarKind,
  type CompareMeasure,
  type YearLinePoint,
} from '../lib/year-compare'
import { canUseTorontoCalendar, resolveGeneralCalendar } from '../lib/calendar-access'
import {
  amountIn,
  amountsOf,
  buildSedeSeries,
  closedMonths,
  compareSameMonths,
  findYear,
  isCurrentCycle,
  latestCalculatedAt,
  monthOf,
  monthlyAverage,
  peakMonth,
  pickMainCurrency,
  rankMonths,
  resolveYear,
  yearValues,
  type RankedMonth,
  type YearlyMetric,
} from '../lib/yearly-data'
import {
  RESOURCE_META,
  amountParts,
  consumptionParts,
  currencySymbol,
  formatAmount,
  formatAmounts,
  formatCalculatedAt,
  formatCompact,
  formatCompactAmount,
  formatConsumption,
  formatNumber,
  formatPeriod,
  formatRate,
  monthName,
  monthsLabelInOrder,
} from '../lib/yearly-format'
import { YearToolbar } from '../components/year-toolbar'
import { LastUpdated } from '../components/last-updated'
import { CalendarTypeSwitch } from '../components/calendar-type-switch'
import { GeneralFilters } from '../components/general-filters'
import { LoadingState } from '../components/year-loading'
import { MonthBars } from '../components/month-bars'
import { GeneralHero } from '../components/general-hero'
import { YearKpis, type KpiItem } from '../components/year-kpis'
import { ServiceSection } from '../components/service-section'
import { TopRanking, type TopRow } from '../components/top-ranking'
import { DistributionTable, type DistributionRow } from '../components/distribution-table'
import { FindingsTable, type FindingTarget } from '../components/findings-table'
import { ChartLegend, DeltaText, ErrorLine, SectionCard, StateCard } from '../components/year-ui'
import { YearCompareChart, type YearCompareLine } from '../components/year-compare-chart'
import { YearMultiSelect } from '../components/year-multi-select'
import { ZeiaSelect } from '@/components/ui/select'

const NO_SEDES: YearlySede[] = []
const RESOURCE_ICON = { energy: Zap, water: Droplets } as const
/** Color de lo que no es de un servicio (el número de inmuebles). */
const NEUTRAL_COLOR = '#4D5A63'
/** Filas del TOP antes de «Ver todos», como en el diseño (TOP 5). */
const TOP_LIMIT = 5
/** Filas del TOP de variación entre años, como en el diseño (TOP 10). */
const VARIATION_LIMIT = 10
/** Color de cada año en la gráfica «al año», del más reciente al más antiguo (como en el diseño). */
const YEAR_COLORS = ['#00B7CA', '#E71D36', '#B8BEC3', '#FF6B35', '#4D5A63', '#9B5DE5']
/** Selector compacto (32 px de alto) dentro de las tarjetas. */
const COMPACT_TRIGGER = 'h-8 gap-2 py-0 pl-3 pr-9 text-[13px]'

/** «+4,200 m³» / «−4,200 m³». */
function signed(value: number, format: (v: number) => string): string {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${format(Math.abs(value))}`
}

export interface GeneralDashboardProps {
  search: GeneralSearch
  onSearchChange: (patch: Partial<GeneralSearch>) => void
}

/** Dashboard General: luz y agua de los inmuebles del usuario, por año (el Panel Dashboard, en cambio, es el detalle de tableros y puntos). */
export function GeneralDashboardPage(props: GeneralDashboardProps) {
  return (
    // Sin sidebar, como el Mapa de Red: todo el ancho para las gráficas; los módulos van en el menú «Módulos».
    <DashboardShell showSidebar={false} showResourceSwitcher={false}>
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

/** «Octubre es el 38% del año» o, si ninguno pesa la mitad, «Los 3 meses más altos son el 52% del año». */
function monthsSummary(months: RankedMonth[], shareLabel: string): string | null {
  if (months.length < 2) return null
  const top = months[0]
  const topShare = Math.round(top.share * 100)
  const topThree = months.slice(0, 3)
  const topThreeShare = Math.round(topThree.reduce((acc, m) => acc + m.share, 0) * 100)
  return months.length >= 3 && topShare < 50
    ? `Los ${topThree.length} meses más altos son el ${topThreeShare}% ${shareLabel}`
    : `${monthName(top.month, 'title')} es el ${topShare}% ${shareLabel}`
}

export function GeneralDashboardContent({ search, onSearchChange }: GeneralDashboardProps) {
  // El recurso del header (Energía / Agua) es el servicio que muestran primero las tarjetas con «Luz | Agua».
  const { resource: headerResource, enabledResources } = useResource()
  const { user } = useAuth()
  const canFiscal = canUseTorontoCalendar(user)
  const calendar = resolveGeneralCalendar(user, search.calendario)
  const yearType = calendar.kind === 'fiscal' ? 'fiscal' : 'calendar'
  const order = monthOrder(calendar)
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
    yearType,
  })
  const water = useConsumptionYearly('water', {
    sedeIds: waterIds,
    probeSedeId: waterSedes[0]?.id ?? null,
    enabled: hasWater && waterSedesQuery.isSuccess,
    yearType,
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

  const years = [...new Set(views.flatMap((v) => availableYears(v.response, calendar)))].sort((a, b) => a - b)
  const year = resolveYear(years, paramToNumber(search.anio))
  const serviceUpdates = views.map((view) => ({
    label: RESOURCE_META[view.resource].label,
    iso: latestCalculatedAt(findYear(view.response, year)),
  }))
  const updatedIso =
    serviceUpdates
      .map((s) => s.iso)
      .filter((iso): iso is string => iso != null)
      .sort((a, b) => Date.parse(a) - Date.parse(b))
      .pop() ?? null
  // El mes elegido en la gráfica; sin mes, el TOP de inmuebles muestra el año completo.
  const selectedMonth = paramToNumber(search.mes)

  const queries = [hasEnergy ? energy : null, hasWater ? water : null].filter((q) => q != null)
  const failed: Resource[] = [hasEnergy && energy.isError ? 'energy' : null, hasWater && water.isError ? 'water' : null].filter(
    (r): r is Resource => r != null
  )
  const retryFailed = () => {
    if (failed.includes('energy')) energy.retry()
    if (failed.includes('water')) water.retry()
  }
  const sedesLoading = energySedesQuery.isLoading || waterSedesQuery.isLoading

  const set = {
    // Otra ubicación: todos sus inmuebles (el inmueble elegido puede no estar en ella).
    ubicacion: (value: string | undefined) => onSearchChange({ ubicacion: value, sede: undefined, mes: undefined }),
    // Un inmueble de la ubicación, o todos los de ella.
    sede: (id: number | null) => onSearchChange({ sede: id != null ? String(id) : undefined, mes: undefined }),
    year: (value: number) => onSearchChange({ anio: String(value), mes: undefined }),
    metric: (value: YearlyMetric) => onSearchChange({ ver: value === 'consumo' ? 'consumo' : undefined }),
    // Otro clic en el mes elegido lo suelta: vuelve al año.
    month: (value: number) => onSearchChange({ mes: value === selectedMonth ? undefined : String(value) }),
    measure: (value: CompareMeasure) => onSearchChange({ medida: value === 'consumo' ? undefined : value }),
    compareYears: (values: number[]) => onSearchChange({ anios: values.join(',') }),
    calendar: (kind: CalendarKind) =>
      onSearchChange({
        calendario: kind === 'fiscal' ? 'toronto' : undefined,
        anio: undefined,
        mes: undefined,
        anios: undefined,
      }),
  }

  // Del resumen al detalle, con lo mismo que se ve aquí: la sede a la vista o, si son
  // varias, todas las sedes juntas en el Mapa de Red.
  const mapSedeId = selection.sede?.id ?? (selection.ids.length === 1 ? selection.ids[0] : null)
  const mapSede = mapSedeId != null ? (energySedes.find((s) => s.id === mapSedeId) ?? null) : null
  const mapScope = mapSede ? String(mapSede.id) : energyIds.length > 1 ? ALL_SEDES_PARAM : undefined
  const mapScopeName = mapSede ? ` de ${mapSede.name}` : mapScope === ALL_SEDES_PARAM ? ' de todas las sedes' : ''
  const mapSearch = { sede: mapScope, periodo: 'mes' as const }
  const mapTitle = `Mapa de Red${mapScopeName}: consumo de este mes por tablero`
  const mapLink = hasEnergy ? (
    <Link
      to={ENERGY_HOME_URL}
      search={mapSearch}
      title={mapTitle}
      className="inline-flex items-center gap-1 rounded text-xs font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      Ver dónde se consume
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  ) : null

  const toolbar = (
    <YearToolbar
      title="Dashboard General"
      leading={<ModulesMenu />}
      status={updatedIso ? <LastUpdated iso={updatedIso} services={serviceUpdates} /> : null}
      filters={
        enabledResources.length > 0 ? (
          <GeneralFilters
            isLoading={sedesLoading}
            locations={selection.locations}
            ubicacion={selection.ubicacion}
            sedes={selection.sedesInLocation}
            canPick={allSedes.length > 1}
            sedeId={selectedSede}
            years={years}
            year={year}
            yearLoading={queries.some((q) => q.isLoading)}
            calendar={calendar}
            onUbicacionChange={set.ubicacion}
            onSedeChange={set.sede}
            onYearChange={set.year}
          />
        ) : null
      }
    />
  )

  let body: ReactNode
  if (enabledResources.length === 0) {
    body = <StateCard icon={Building2} text="Tu usuario no tiene luz ni agua habilitados." />
  } else if ((energySedesQuery.isError || waterSedesQuery.isError) && allSedes.length === 0) {
    body = (
      <ErrorLine
        text="No se pudieron cargar los inmuebles."
        onRetry={() => {
          void energySedesQuery.refetch()
          void waterSedesQuery.refetch()
        }}
      />
    )
  } else if (sedesLoading) {
    body = <LoadingState text="Cargando datos..." />
  } else if (allSedes.length === 0) {
    body = <StateCard icon={Building2} text="No hay inmuebles disponibles para tu usuario." />
  } else if (selection.ids.length === 0) {
    body = <StateCard icon={Building2} text="No hay inmuebles en esta ubicación." />
  } else if (failed.length > 0 && failed.length === queries.length) {
    body = <ErrorLine text="No se pudo cargar el histórico anual. Intenta de nuevo en unos minutos." onRetry={retryFailed} />
  } else if (queries.some((q) => q.isLoading)) {
    body = <LoadingState text={`Cargando histórico de ${servicesLabel.toLowerCase()}...`} />
  } else if (year == null) {
    body = <StateCard icon={CalendarRange} text="Todavía no hay ciclos de facturación para esta selección." />
  } else {
    const yearText = yearLabel(year, calendar)
    const prevYearText = yearLabel(year - 1, calendar)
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
        icon: RESOURCE_ICON[view.resource],
        yearData,
        prevYearData,
        consumption,
        amount,
        prevAmount,
        current,
        previous,
        // Cada sede por año y mes (con una sede, el mes completo es de ella).
        series: buildSedeSeries(view.response),
        sedeIds: view.response.headquarter_ids,
        consumptionTotal: yearData?.consumption ?? null,
        amountTotal: yearData && commonCurrency ? amountIn(yearData, commonCurrency) : null,
        // Las variaciones dejan fuera el ciclo vigente (va a medias).
        closedAmount: closedMonths(yearData, amount),
        change: compareSameMonths(closedMonths(yearData, current), previous),
        consumptionChange: compareSameMonths(closedMonths(yearData, consumption), prevConsumption),
        amountChange: compareSameMonths(closedMonths(yearData, amount), prevAmount),
        format: (value: number | null) =>
          metric === 'monto' ? formatAmount(value, commonCurrency) : formatConsumption(value, view.unit),
      }
    })
    type Lane = (typeof lanes)[number]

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
        (o) => `+ ${formatAmount(o.amount, o.currency)}${both ? ` de ${l.meta.label.toLowerCase()}` : ''} (${monthsLabelInOrder(o.months, order)})`
      )
    )
    const versus = (months: number[]) => `vs ${monthsLabelInOrder(months, order)} ${prevYearText}`
    const noPrevious = `Sin datos de ${prevYearText} para comparar`
    // Promedio sin los meses con un ciclo vigente (van a medias), y solo con 3 meses
    // cerrados o más: con uno o dos, el «promedio» es casi el mismo mes.
    const closedSpend = spend.map((value, i) => (lanes.some((l) => isCurrentCycle(monthOf(l.yearData, i + 1))) ? null : value))
    const avgSpend =
      closedSpend.filter((v) => v != null).length >= MIN_MONTHS_FOR_AVERAGE ? monthlyAverage(closedSpend) : null

    // ─── Cabecera: de qué inmuebles y de qué año es todo, y cuánto se gastó ────
    const sedeNames = new Map(allSedes.map((s) => [s.id, s.name]))
    const inView = new Set(selection.ids)
    const sedesInView = allSedes.filter((s) => inView.has(s.id)).sort((a, b) => a.name.localeCompare(b.name, 'es'))
    const onlySede = sedesInView.length === 1 ? sedesInView[0] : null
    const locationLabel = selection.locations.find((l) => l.value === selection.ubicacion)?.label ?? null
    const heroScope = onlySede
      ? { kind: 'sede' as const, title: onlySede.name, detail: onlySede.department?.name ?? null }
      : { kind: 'sedes' as const, title: locationLabel ?? 'Todos los inmuebles', detail: null }
    const subject = onlySede ? onlySede.name : locationLabel ? `los inmuebles de ${locationLabel}` : 'todos los inmuebles'
    const hero = (
      <GeneralHero
        scope={heroScope}
        year={yearText}
        totalLabel="Gasto total"
        sentence={`Lo que ${onlySede ? 'gastó' : 'gastaron'} ${subject} en ${yearText}${both ? ', luz y agua' : ''}`}
        total={amountParts(spendTotal, commonCurrency)}
        totalContext={
          <>
            {avgSpend != null && <span className="block">≈ {formatAmount(avgSpend, commonCurrency)} al mes</span>}
            {excluded.length > 0 && (
              <span className="block">
                <span className="font-mono">{excluded.join(' · ')}</span> en otra moneda: no se suma al total
              </span>
            )}
            {!commonCurrency && <span className="block">Sin montos facturados en {yearText}</span>}
          </>
        }
        change={spendCmp.months.length > 0 ? { pct: spendCmp.pct, label: versus(spendCmp.months) } : null}
        note={noPrevious}
        shares={
          both && spendTotal
            ? lanes.flatMap((l) =>
                l.amountTotal != null ? [{ key: l.resource, label: l.meta.label, color: l.meta.color, share: l.amountTotal / spendTotal }] : []
              )
            : []
        }
      />
    )

    // ─── Cifras del año, como en el diseño: consumo y monto de cada servicio, e inmuebles ───
    const changeOf = (cmp: Lane['change']) => (cmp.months.length > 0 ? { pct: cmp.pct, label: versus(cmp.months) } : null)
    const kpiItems: KpiItem[] = [
      ...lanes.map(
        (l): KpiItem => ({
          key: `consumo-${l.resource}`,
          label: `Consumo total de ${l.meta.label.toLowerCase()}`,
          icon: l.icon,
          color: l.meta.color,
          value: consumptionParts(l.consumptionTotal, l.unit),
          change: changeOf(l.consumptionChange),
          note: noPrevious,
          action: l.resource === 'energy' ? mapLink : undefined,
        })
      ),
      ...lanes.map(
        (l): KpiItem => ({
          key: `monto-${l.resource}`,
          label: `Monto total de ${l.meta.label.toLowerCase()}`,
          icon: ReceiptText,
          color: l.meta.color,
          value: amountParts(l.amountTotal, commonCurrency),
          change: changeOf(l.amountChange),
          note: l.amountTotal == null ? `Sin montos facturados en ${yearText}` : noPrevious,
        })
      ),
      {
        key: 'inmuebles',
        label: 'Número de inmuebles',
        icon: Building2,
        color: NEUTRAL_COLOR,
        value: { value: formatNumber(selection.ids.length) },
        note: locationLabel ? `en ${locationLabel}` : undefined,
      },
    ]

    const updated = formatCalculatedAt(updatedIso)
    const multiSede = selection.ids.length > 1
    const selectSede = (id: number) =>
      onSearchChange({ sede: String(id), mes: selectedMonth != null ? String(selectedMonth) : undefined })

    // ─── Evolución por mes: cada servicio en su gráfica, en S/ o en su unidad ────
    const chartHint =
      selectedMonth != null
        ? `Otro clic en ${monthName(selectedMonth, 'title')} vuelve al año completo`
        : multiSede
          ? 'Clic en un mes para ver el TOP de inmuebles de ese mes'
          : 'Clic en un mes para marcarlo en la distribución'
    // Meses con ciclo cuyo monto está en otra moneda: no tienen barra en la moneda principal.
    const otherCurrencyNotes =
      metric === 'monto'
        ? lanes.flatMap((l) => {
            const months = monthsInOtherCurrency(l.yearData, commonCurrency)
            return months.length > 0 ? [`${l.meta.label}: ${monthsLabelInOrder(months, order)} con monto en otra moneda`] : []
          })
        : []
    const missingLabel = (month: ConsumptionYearlyMonthBase | undefined) => {
      if (metric !== 'monto') return 'sin consumo'
      const others = month?.has_cycle ? Object.keys(amountsOf(month)) : []
      return others.length > 0 ? `en ${others.map((c) => currencySymbol(c).trim()).join(' + ')}` : 'sin monto'
    }
    /** La línea del promedio solo dice algo con 3 meses cerrados o más. */
    const averageOf = (closed: Array<number | null>, format: (v: number) => string) => {
      const count = closed.filter((v) => v != null).length
      const avg = monthlyAverage(closed)
      return count >= MIN_MONTHS_FOR_AVERAGE && avg != null ? { value: avg, label: `Promedio ${format(avg)} al mes` } : null
    }
    const sumOf = (values: Array<number | null>) => values.reduce<number>((acc, v) => acc + (v ?? 0), 0)

    // Cada servicio en su gráfica y con su escala, en los dos modos: en S/ también
    // (antes iban apilados en la misma barra). Al pasar el mouse, la otra cifra del mes.
    const chartRows = lanes.map((l) => {
      const other = metric === 'monto' ? l.consumption : l.amount
      const formatOther = (v: number) => (metric === 'monto' ? formatConsumption(v, l.unit) : formatAmount(v, commonCurrency))
      return {
        lane: l,
        values: order.map((month) => l.current[month - 1]),
        data: order.map((month) => {
          const index = month - 1
          const monthData = monthOf(l.yearData, month)
          const otherValue = other[index]
          return {
            value: l.current[index],
            previous: l.previous[index],
            inProgress: isCurrentCycle(monthData),
            hasCycle: !!monthData?.has_cycle,
            missingLabel: missingLabel(monthData),
            detail: otherValue != null && commonCurrency ? formatOther(otherValue) : null,
          }
        }),
        average: averageOf(closedMonths(l.yearData, l.current), (v) =>
          metric === 'monto' ? formatCompactAmount(v, commonCurrency) : `${formatCompact(v)} ${l.unit}`
        ),
        formatLabel: (v: number) => (metric === 'monto' ? formatCompactAmount(v, commonCurrency) : formatCompact(v)),
        formatFull: (v: number) => `${l.meta.label}: ${l.format(v)}`,
      }
    })
    const hasPrevious = chartRows.some((r) => r.data.some((d) => d.previous != null))

    const chartCard = (
      <SectionCard
        title={`Evolución ${metric === 'monto' ? 'del gasto' : 'del consumo'} en ${both ? 'luz y agua' : lanes[0].meta.label.toLowerCase()}`}
        description={
          both
            ? 'Comparativo por servicio, cada uno con su escala · cada mes suma los ciclos que terminan en él'
            : 'Cada mes suma los ciclos que terminan en él'
        }
        className="flex flex-col"
        actions={
          <ToolbarSegmented
            label="Ver"
            options={[
              { value: 'monto', label: commonCurrency ? currencySymbol(commonCurrency).trim() : 'Monto', disabled: !commonCurrency },
              { value: 'consumo', label: 'Consumo' },
            ]}
            value={metric}
            onChange={set.metric}
          />
        }
      >
        <div className="flex-1 space-y-4 px-3 pb-4 pt-4 sm:px-5">
          {chartRows.map((row, index) => {
            const lane = row.lane
            const Icon = lane.icon
            // Si el servicio de arriba tiene los mismos meses vacíos, el rótulo del hueco no se repite.
            const emptyKey = (r: (typeof chartRows)[number]) => r.data.map((d) => d.value == null && d.previous == null && !d.hasCycle).join()
            const sameGapsAsAbove = index > 0 && emptyKey(chartRows[index - 1]) === emptyKey(row)
            return (
              <div key={lane.resource} className={cn(index > 0 && 'border-t border-border/60 pt-4')}>
                <p className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon className="h-4 w-4" style={{ color: lane.meta.color }} aria-hidden="true" />
                    {lane.meta.label}
                  </span>
                  <span className="font-mono text-xs font-normal tabular-nums text-text-secondary">
                    {lane.format(metric === 'monto' ? lane.amountTotal : lane.consumptionTotal)}
                  </span>
                  {lane.change.months.length > 0 && <DeltaText pct={lane.change.pct} className="text-[11px]" />}
                  {row.average && (
                    <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-normal text-text-muted">
                      <span aria-hidden="true" className="w-4 border-t-[1.5px] border-dotted border-foreground/45" />
                      {row.average.label}
                    </span>
                  )}
                </p>
                <MonthBars
                  label={`${lane.meta.label}: meses de ${yearText}`}
                  data={row.data}
                  year={year}
                  months={order}
                  calendar={calendar}
                  gapLabel={calendar.kind === 'fiscal' ? (months) => describeCalendarGap(months, year, calendar) : undefined}
                  color={lane.meta.color}
                  formatLabel={row.formatLabel}
                  formatFull={row.formatFull}
                  selectedMonth={selectedMonth}
                  peakMonth={peakMonth(row.values, 3, order)}
                  onSelect={set.month}
                  height={both ? 160 : 220}
                  showGapLabels={!sameGapsAsAbove}
                  average={row.average?.value ?? null}
                  total={sumOf(row.values)}
                />
              </div>
            )
          })}
        </div>
        <ChartLegend
          legend={[
            ...lanes.map((l) => ({ kind: 'bar' as const, label: l.meta.label, color: l.meta.color })),
            ...(chartRows.some((r) => r.average) ? [{ kind: 'average' as const, label: 'Promedio mensual' }] : []),
            ...(hasPrevious ? [{ kind: 'previous' as const, label: `${prevYearText}, mismo mes` }] : []),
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

    // ─── TOP: los inmuebles que más gastan (con un inmueble, sus meses) ─────────
    const metricWord = metric === 'monto' ? 'gasto' : 'consumo'
    const periodLabel = selectedMonth != null ? `${monthName(selectedMonth, 'title')} ${yearText}` : yearText
    const shareLabel =
      metric === 'monto' && excluded.length > 0 && commonCurrency ? `del total en ${currencySymbol(commonCurrency).trim()}` : 'del año'
    const topServices = lanes.map((l) => {
      const formatValue = (v: number | null) => (metric === 'monto' ? formatAmount(v, commonCurrency) : formatConsumption(v, l.unit))
      // La otra cifra, debajo: en S/, el consumo; en consumo, el monto.
      const formatOther = (v: number | null) =>
        v == null ? null : metric === 'monto' ? formatConsumption(v, l.unit) : commonCurrency ? formatAmount(v, commonCurrency) : null
      const base = { key: l.resource, label: l.meta.label, icon: l.icon, color: l.meta.color }

      if (l.sedeIds.length > 1) {
        const sedes = topSedes({ series: l.series, sedeIds: l.sedeIds, names: sedeNames, year, month: selectedMonth, metric, currency: commonCurrency })
        const rows: TopRow[] = sedes.map((r) => ({
          key: String(r.id),
          name: r.name,
          value: r.total,
          primary: formatValue(r.total),
          secondary: formatOther(metric === 'monto' ? r.consumption : r.amount),
          change: r.change,
          title: `Ver solo ${r.name}`,
        }))
        return {
          ...base,
          rows,
          title: `TOP${rows.length > 0 ? ` ${Math.min(TOP_LIMIT, rows.length)}` : ''} · Inmuebles con mayor ${metricWord} · ${periodLabel}`,
          description: describeSedeGap(sedes, metric) ?? `Lo facturado en los ciclos de cada inmueble · ${l.meta.label} (${l.unit})`,
          onSelect: (key: string) => selectSede(Number(key)),
          moreLabel: (n: number) => `Ver los ${n} inmuebles`,
          emptyText: `Ningún inmueble tiene ciclo de ${l.meta.label.toLowerCase()} en ${periodLabel}.`,
          listLabel: `${l.meta.label}: inmuebles con mayor ${metricWord}`,
          hint: 'Clic en un inmueble para ver solo ese',
        }
      }

      // Un solo inmueble con este servicio: el TOP es de sus meses.
      const other = metric === 'monto' ? l.consumption : l.amount
      const months = rankMonths(l.current, 12)
      const summary = monthsSummary(months, shareLabel)
      const sedeName = l.sedeIds.length === 1 ? (sedeNames.get(l.sedeIds[0]) ?? null) : null
      const rows: TopRow[] = months.map((m) => ({
        key: String(m.month),
        name: monthName(m.month, 'title'),
        value: m.value,
        primary: formatValue(m.value),
        secondary: [formatOther(other[m.month - 1]), `${Math.round(m.share * 100)}%`].filter(Boolean).join(' · '),
        tag: isCurrentCycle(monthOf(l.yearData, m.month)) ? 'en curso' : null,
        selected: m.month === selectedMonth,
        title: `Marcar ${monthName(m.month)} en la gráfica`,
      }))
      return {
        ...base,
        rows,
        title: `TOP${rows.length > 0 ? ` ${Math.min(TOP_LIMIT, rows.length)}` : ''} · Meses con mayor ${metricWord} · ${yearText}`,
        // Con varios inmuebles a la vista pero este servicio solo en uno, se dice cuál.
        description: [multiSede && sedeName ? `Solo ${sedeName} tiene ${l.meta.label.toLowerCase()}` : null, summary].filter(Boolean).join(' · ') || null,
        onSelect: (key: string) => set.month(Number(key)),
        moreLabel: (n: number) => `Ver los ${n} meses`,
        emptyText: `Sin ciclos de ${l.meta.label.toLowerCase()} en ${yearText}.`,
        listLabel: `${l.meta.label}: meses con mayor ${metricWord}`,
        hint: 'Clic en un mes para marcarlo en la gráfica',
      }
    })

    const topCard = (
      <ServiceSection services={topServices} preferred={headerResource} title={(s) => s.title} description={(s) => s.description}>
        {(s) => (
          <div className="px-3 pb-3 pt-3">
            <TopRanking
              key={s.key}
              label={s.listLabel}
              rows={s.rows}
              color={s.color}
              onSelect={s.onSelect}
              limit={TOP_LIMIT}
              moreLabel={s.moreLabel}
              emptyText={s.emptyText}
            />
            {s.rows.length > 0 && (
              <p className="mt-2 inline-flex items-center gap-1.5 px-2 text-[11px] text-text-muted">
                <MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {s.hint}
              </p>
            )}
          </div>
        )}
      </ServiceSection>
    )

    // ─── Distribución del año: cada mes con su consumo, su monto y su período ───
    const distributionServices = lanes.map((l) => ({
      key: l.resource,
      label: l.meta.label,
      icon: l.icon,
      color: l.meta.color,
      unit: l.unit,
      updated: formatCalculatedAt(latestCalculatedAt(l.yearData)),
      // En el orden del calendario activo (Año Perú: ene–dic; Año Toronto: nov–oct).
      rows: cycleRows({
        yearData: l.yearData,
        prevYearData: l.prevYearData,
        metric,
        currency: commonCurrency,
        unit: l.unit,
        monthsOrder: order,
      })
        .reverse()
        .map(
          (row): DistributionRow => ({
            month: row.month,
            consumption: formatConsumption(row.consumption, l.unit),
            amount: formatAmounts(row.amounts),
            rate: formatRate(row.rate),
            period: formatPeriod(row.data.period_start, row.data.period_end),
            change: row.pctYearAgo,
            tag: row.inProgress ? 'en curso' : null,
          })
        ),
    }))

    const distributionCard = (
      <ServiceSection services={distributionServices} preferred={headerResource} title={() => `Distribución de consumo en el año ${yearText}`}>
        {(s) => (
          <DistributionTable
            caption={`${s.label}: distribución de ${yearText}`}
            unit={s.unit}
            currency={commonCurrency ? currencySymbol(commonCurrency).trim() : null}
            year={year}
            prevYearLabel={prevYearText}
            changeOf={metric === 'monto' ? 'del monto' : 'del consumo'}
            rows={s.rows}
            selectedMonth={selectedMonth}
            onSelectMonth={set.month}
            emptyText={`Sin ciclos de ${s.label.toLowerCase()} en ${yearText}.`}
            footer={
              <>
                {s.updated && <p>Actualizado: {s.updated}</p>}
                <p>*Cada mes suma los ciclos de facturación que terminan en él</p>
              </>
            }
          />
        )}
      </ServiceSection>
    )

    // ─── Hallazgos: lo que salta a la vista en el año, solo con meses cerrados ──
    const findingServices = lanes.map((l) => ({
      key: l.resource,
      label: l.meta.label,
      icon: l.icon,
      color: l.meta.color,
      findings: detectFindings({
        series: l.series,
        sedeIds: l.sedeIds,
        names: sedeNames,
        year,
        currency: commonCurrency,
        unit: l.unit,
        monthsOrder: order,
        prevYearLabel: prevYearText,
      }),
    }))
    const findingTarget = (finding: Finding): FindingTarget | null => {
      if (multiSede) return { title: `Ver solo ${finding.sedeName}`, onSelect: () => selectSede(finding.sedeId) }
      const month = finding.month
      return month != null ? { title: `Marcar ${monthName(month)} en la gráfica`, onSelect: () => set.month(month) } : null
    }

    const findingsCard = (
      <ServiceSection
        services={findingServices}
        preferred={headerResource}
        title={() => (
          <span className="inline-flex flex-wrap items-center gap-2">
            <ScanSearch className="h-4 w-4 text-primary" aria-hidden="true" />
            Hallazgos detectados del {yearText}
            <span
              title="Próximamente: estos hallazgos se automatizarán con IA"
              className="cursor-help whitespace-nowrap rounded-full bg-warning/10 px-2 py-0.5 text-[10px] font-semibold text-warning"
            >
              En desarrollo
            </span>
          </span>
        )}
        description={() => 'Se considera hasta el último mes completo facturado'}
      >
        {(s) => (
          <FindingsTable
            caption={`Hallazgos de ${s.label.toLowerCase()} ${yearText}`}
            rows={s.findings.map((finding) => ({ key: finding.key, finding, service: s, target: findingTarget(finding) }))}
            emptyText="Todavía no hay meses completos para comparar."
          />
        )}
      </ServiceSection>
    )

    // ─── Comparación entre años: una línea por año, en consumo, monto o monto por unidad ───
    const requestedMeasure: CompareMeasure = search.medida && commonCurrency ? search.medida : 'consumo'
    const requestedYears = parseYearList(search.anios)
    const symbol = commonCurrency ? currencySymbol(commonCurrency).trim() : null
    const compareServices = lanes.map((l) => {
      // La tarifa (monto del mes ÷ consumo del mes) solo con un inmueble: con varios no se muestra.
      const canUnit = l.sedeIds.length === 1
      const measure: CompareMeasure = requestedMeasure === 'unitario' && !canUnit ? 'consumo' : requestedMeasure
      const options = availableYears(l.response, calendar)
      const selectedYears = resolveCompareYears(options, requestedYears, year)
      // El más reciente en celeste, como en el diseño.
      const colorOf = (y: number) => YEAR_COLORS[Math.max(0, selectedYears.length - 1 - selectedYears.indexOf(y)) % YEAR_COLORS.length]
      const lines: YearCompareLine[] = selectedYears.map((y) => ({
        year: y,
        label: yearLabel(y, calendar),
        color: colorOf(y),
        points: yearLine(l.response, y, calendar, measure, commonCurrency),
      }))
      const formatPoint = (p: YearLinePoint) => {
        const both = [formatConsumption(p.consumption, l.unit), p.amount != null ? formatAmount(p.amount, commonCurrency) : null]
          .filter(Boolean)
          .join(' = ')
        if (measure !== 'unitario') return both
        const price = unitPrice(p.amount, p.consumption)
        // Solo el precio de cada kWh (o m³): el consumo y el monto del mes confunden aquí.
        return price != null ? (formatRate({ value: price, currency: commonCurrency, unit: l.unit }) ?? '—') : 'sin dato'
      }
      const formatAxis = (v: number) =>
        measure === 'consumo'
          ? formatCompact(v)
          : measure === 'monto'
            ? formatCompactAmount(v, commonCurrency)
            : `${symbol ?? ''}${formatNumber(v, 2)}`
      const label = l.meta.label.toLowerCase()
      return {
        key: l.resource,
        label: l.meta.label,
        icon: l.icon,
        color: l.meta.color,
        unit: l.unit,
        lines,
        options: options.map((y) => ({ value: y, label: yearLabel(y, calendar), color: selectedYears.includes(y) ? colorOf(y) : undefined })),
        selectedYears,
        formatPoint,
        formatAxis,
        title:
          measure === 'consumo'
            ? `Consumo de ${label} al año en ${l.unit}`
            : measure === 'monto'
              ? `Gasto de ${label} al año en ${symbol}`
              : `Costo de ${label} por ${l.unit} al año`,
        measure,
        canUnit,
        hasInProgress: lines.some((line) => line.points.some((p) => p.inProgress && p.value != null)),
      }
    })
    const compareCard = (
      <ServiceSection
        services={compareServices}
        preferred={headerResource}
        title={(s) => s.title}
        description={(s) =>
          `Comparativo mensual ${s.measure === 'monto' ? `en ${symbol}` : s.measure === 'unitario' ? `en ${symbol} por ${s.unit}` : `por ${s.unit}`}`
        }
      >
        {(s) => (
          <div className="px-3 pb-4 pt-3 sm:px-5">
            <div className="mb-3 flex flex-wrap items-end gap-x-4 gap-y-2">
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <ToolbarSegmented
                  label="Medida"
                  options={[
                    { value: 'consumo', label: s.unit },
                    { value: 'monto', label: symbol ?? 'Monto', disabled: !commonCurrency },
                    ...(s.canUnit
                      ? [{ value: 'unitario' as const, label: `${symbol ?? 'Monto'} por ${s.unit}`, disabled: !commonCurrency }]
                      : []),
                  ]}
                  value={s.measure}
                  onChange={set.measure}
                />
                {s.options.length > 0 && (
                  <YearMultiSelect options={s.options} selected={s.selectedYears} onChange={set.compareYears} max={MAX_COMPARE_YEARS} />
                )}
              </div>
            </div>
            {s.lines.length > 0 ? (
              <YearCompareChart
                key={s.key}
                label={`${s.title}: ${s.lines.map((line) => line.label).join(', ')}`}
                lines={s.lines}
                months={order}
                formatAxis={s.formatAxis}
                formatPoint={s.formatPoint}
              />
            ) : (
              <p className="rounded-lg bg-black/[0.03] px-3 py-4 text-center text-sm text-text-muted">
                Sin ciclos de {s.label.toLowerCase()} para comparar.
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-text-secondary">
              {[...s.lines].sort((a, b) => a.year - b.year).map((line) => (
                <span key={line.year} className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: line.color }} />
                  <span className="font-mono tabular-nums">{line.label}</span>
                </span>
              ))}
              {s.hasInProgress && <span className="text-[11px] text-text-muted">Punto hueco: ciclo en curso</span>}
            </div>
          </div>
        )}
      </ServiceSection>
    )

    // ─── TOP de variación: los inmuebles con mayor diferencia de consumo vs el año anterior ───
    const variationServices = lanes
      .filter((l) => l.sedeIds.length > 1)
      .map((l) => {
        const rows = sedeVariations({
          series: l.series,
          sedeIds: l.sedeIds,
          names: sedeNames,
          year,
          month: selectedMonth,
          cal: calendar,
          currency: commonCurrency,
          fiscalSeries: yearType === 'fiscal',
        })
        return {
          key: l.resource,
          label: l.meta.label,
          icon: l.icon,
          color: l.meta.color,
          unit: l.unit,
          rows: rows.map(
            (r): TopRow => ({
              key: String(r.id),
              name: r.name,
              value: Math.abs(r.diff),
              primary: signed(r.diff, (v) => formatConsumption(v, l.unit)),
              secondary: r.amountDiff != null && commonCurrency ? signed(r.amountDiff, (v) => formatAmount(v, commonCurrency)) : null,
              change: r.pct,
              title: `Ver solo ${r.name}`,
            })
          ),
        }
      })
    const pairLabel = calendar.kind === 'fiscal' ? `${prevYearText} y ${yearText}` : `${prevYearText}/${yearText}`
    const variationPeriod = selectedMonth != null ? `${monthName(selectedMonth, 'title')}` : 'meses con dato en los dos años'
    const variationCard =
      variationServices.length > 0 ? (
        <ServiceSection
          services={variationServices}
          preferred={headerResource}
          title={() => `TOP ${VARIATION_LIMIT} · Mayor variación entre ${pairLabel}`}
          description={(s) => `Diferencia de consumo por inmueble en ${s.unit} · ${variationPeriod} · sin el ciclo en curso`}
        >
          {(s) => (
            <div className="px-3 pb-3 pt-3">
              <div className="mb-2 flex justify-end px-2">
                <div className="w-[170px]">
                  <ZeiaSelect
                    options={[
                      { value: 'anio', label: 'Año completo' },
                      ...order.map((m) => ({ value: String(m), label: monthName(m, 'title') })),
                    ]}
                    value={selectedMonth != null ? String(selectedMonth) : 'anio'}
                    onChange={(value) => onSearchChange({ mes: value === 'anio' ? undefined : value })}
                    icon={CalendarRange}
                    triggerClassName={COMPACT_TRIGGER}
                  />
                </div>
              </div>
              <TopRanking
                key={s.key}
                label={`${s.label}: inmuebles con mayor variación de consumo`}
                rows={s.rows}
                color={s.color}
                onSelect={(key) => selectSede(Number(key))}
                limit={VARIATION_LIMIT}
                moreLabel={(n) => `Ver los ${n} inmuebles`}
                emptyText={`Ningún inmueble tiene consumo de ${s.label.toLowerCase()} ${selectedMonth != null ? `en ${monthName(selectedMonth)} ` : ''}en ${prevYearText} y ${yearText} para comparar.`}
              />
              {s.rows.length > 0 && (
                <p className="mt-2 inline-flex items-center gap-1.5 px-2 text-[11px] text-text-muted">
                  <MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Clic en un inmueble para ver solo ese
                </p>
              )}
            </div>
          )}
        </ServiceSection>
      ) : null

    body = (
      <div className="space-y-4">
        {failed.length > 0 && (
          <ErrorLine
            text={`No se pudo cargar el histórico de ${failed.map((r) => RESOURCE_META[r].label.toLowerCase()).join(' y ')}.`}
            onRetry={retryFailed}
          />
        )}
        {hero}
        <YearKpis items={kpiItems} />
        {canFiscal && <CalendarTypeSwitch value={calendar.kind} onChange={set.calendar} />}
        {/*
          Como en el diseño: la gráfica y la distribución a la izquierda, el TOP y los
          hallazgos a la derecha. Cada columna se apila sola (las tarjetas no tienen el
          mismo alto); en pantallas angostas va todo en una columna, en el orden de lectura.
        */}
        <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
          <div className="contents xl:flex xl:flex-col xl:gap-4">
            <div className="order-1 xl:order-none">{chartCard}</div>
            <div className="order-3 xl:order-none">{compareCard}</div>
            <div className="order-5 xl:order-none">{distributionCard}</div>
          </div>
          <div className="contents xl:flex xl:flex-col xl:gap-4">
            <div className="order-2 xl:order-none">{topCard}</div>
            {variationCard && <div className="order-4 xl:order-none">{variationCard}</div>}
            <div className="order-6 xl:order-none">{findingsCard}</div>
          </div>
        </div>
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
