import { useCallback, useMemo, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Building2, CalendarRange, Droplets, Flame, Wallet, Zap } from 'lucide-react'
import { DashboardShell } from '@/features/dashboard/components/shell'
import { ToolbarSegmented } from '@/features/dashboard/components/network-map-ui'
import { useResource } from '@/features/auth/hooks/use-resource'
import { ENERGY_HOME_URL } from '@/features/auth/lib/modules'
import { ALL_SEDES_PARAM } from '@/features/dashboard/lib/network-company'
import { usePersistFilterSelection } from '@/hooks/use-persist-filter-selection'
import type { ConsumptionYearlyMonth, ConsumptionYearlyResponse, Resource, YearlySede } from '../types'
import { useYearlySedes } from '../hooks/use-yearly-sedes'
import { useConsumptionYearly } from '../hooks/use-consumption-yearly'
import { mergeYearlySedes, resolveSedeSelection } from '../lib/yearly-sedes'
import { paramToNumber, type GeneralSearch } from '../lib/yearly-search'
import {
  amountIn,
  buildSedeSeries,
  closedMonths,
  compareSameMonths,
  findYear,
  isCurrentCycle,
  isUnsettled,
  lastMonthWithCycle,
  latestCalculatedAt,
  monthOf,
  monthlyAverage,
  otherAmounts,
  peakMonth,
  percentChange,
  pickMainCurrency,
  resolveYear,
  sedeYearValues,
  yearValues,
  type SedeSeries,
  type YearlyMetric,
} from '../lib/yearly-data'
import {
  RESOURCE_META,
  amountParts,
  consumptionParts,
  currencySymbol,
  formatAmount,
  formatCalculatedAt,
  formatCompact,
  formatCompactAmount,
  formatConsumption,
  monthName,
  monthsLabel,
} from '../lib/yearly-format'
import { BODY_GRID, CHART_AREA, DETAIL_AREA, RANKING_AREA } from '../lib/yearly-layout'
import { YearToolbar } from '../components/year-toolbar'
import { KpiRow, LoadingState, type KpiCardProps } from '../components/year-kpis'
import { MonthBars } from '../components/month-bars'
import { GeneralMonthDetail } from '../components/general-month-detail'
import { SedeRanking } from '../components/sede-ranking'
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
    <DashboardShell>
      <GeneralDashboardContent {...props} />
    </DashboardShell>
  )
}

interface ResourceView {
  resource: Resource
  response: ConsumptionYearlyResponse
  unit: string
  currency: string | null
  series: SedeSeries
}

/** Suma mes a mes de dos series (null solo si las dos lo son). */
function addMonths(a: Array<number | null>, b: Array<number | null>): Array<number | null> {
  return a.map((value, i) => (value == null && b[i] == null ? null : (value ?? 0) + (b[i] ?? 0)))
}

const EMPTY_MONTHS: Array<number | null> = Array(12).fill(null)

export function GeneralDashboardContent({ search, onSearchChange }: GeneralDashboardProps) {
  const { enabledResources } = useResource()
  const hasEnergy = enabledResources.includes('energy')
  const hasWater = enabledResources.includes('water')
  // Con un solo servicio los textos no hablan del otro ("Luz mes a mes", no "Luz y agua").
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
    () =>
      energy.data
        ? { resource: 'energy', response: energy.data, unit: energy.data.unit, currency: pickMainCurrency([energy.data]), series: buildSedeSeries(energy.data) }
        : null,
    [energy.data]
  )
  const waterView = useMemo<ResourceView | null>(
    () =>
      water.data
        ? { resource: 'water', response: water.data, unit: water.data.unit, currency: pickMainCurrency([water.data]), series: buildSedeSeries(water.data) }
        : null,
    [water.data]
  )
  const views = [energyView, waterView].filter((v): v is ResourceView => v != null)
  // Moneda común para sumar luz y agua (no se convierten monedas).
  const commonCurrency = pickMainCurrency(views.map((v) => v.response))
  const metric: YearlyMetric = search.ver === 'consumo' || !commonCurrency ? 'consumo' : 'monto'

  const years = [...new Set(views.flatMap((v) => v.response.available_years))].sort((a, b) => a - b)
  const year = resolveYear(years, paramToNumber(search.anio))
  const requestedMonth = paramToNumber(search.mes)

  const sedeById = useMemo(() => new Map(allSedes.map((s) => [s.id, s])), [allSedes])
  const sedeName = useCallback((id: number) => sedeById.get(id)?.name ?? `Sede ${id}`, [sedeById])

  const set = {
    ubicacion: (value: string | undefined) => onSearchChange({ ubicacion: value, sede: undefined, mes: undefined }),
    sede: (id: number | null) => onSearchChange({ sede: id != null ? String(id) : undefined, mes: undefined }),
    year: (value: number) => onSearchChange({ anio: String(value), mes: undefined }),
    metric: (value: YearlyMetric) => onSearchChange({ ver: value === 'consumo' ? 'consumo' : undefined }),
    month: (value: number) => onSearchChange({ mes: String(value) }),
  }

  const queries = [hasEnergy ? energy : null, hasWater ? water : null].filter((q) => q != null)
  const failed: Resource[] = [hasEnergy && energy.isError ? 'energy' : null, hasWater && water.isError ? 'water' : null].filter(
    (r): r is Resource => r != null
  )
  const retryFailed = () => {
    if (failed.includes('energy')) energy.retry()
    if (failed.includes('water')) water.retry()
  }

  const scope =
    selection.sede?.name ??
    selection.locations.find((l) => l.value === selection.ubicacion)?.label ??
    (allSedes.length > 1 ? 'Todas las sedes' : null)

  // Del resumen al detalle, con lo mismo que se ve aquí: la sede a la vista o, si son
  // varias, todas las sedes juntas en el Mapa de Red.
  const mapSedeId = selection.sede?.id ?? (selection.ids.length === 1 ? selection.ids[0] : null)
  const mapSede = mapSedeId != null ? (energySedes.find((s) => s.id === mapSedeId) ?? null) : null
  const mapScope = mapSede ? String(mapSede.id) : energyIds.length > 1 ? ALL_SEDES_PARAM : undefined
  const mapScopeName = mapSede ? ` de ${mapSede.name}` : mapScope === ALL_SEDES_PARAM ? ' de todas las sedes' : ''
  const mapLinkClass =
    'inline-flex items-center gap-1 rounded text-xs font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
  const mapLink = hasEnergy ? (
    <Link
      to={ENERGY_HOME_URL}
      search={{ sede: mapScope, periodo: 'mes' }}
      title={`Mapa de Red${mapScopeName}: consumo de este mes por tablero`}
      className={mapLinkClass}
    >
      Ver dónde se consume
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  ) : null
  // El ciclo del mes elegido, tablero por tablero: responde "¿en qué se fue este monto?".
  const cycleLink = (resource: Resource, month: ConsumptionYearlyMonth) =>
    resource === 'energy' && month.period_start && month.period_end ? (
      <Link
        to={ENERGY_HOME_URL}
        search={{
          sede: mapScope,
          periodo: 'custom',
          desde: month.period_start,
          hasta: month.period_end,
          capa: metric === 'monto' ? 'costo' : undefined,
        }}
        title={`Mapa de Red${mapScopeName}: ${metric === 'monto' ? 'costo' : 'consumo'} de cada tablero en este ciclo`}
        className={mapLinkClass}
      >
        {metric === 'monto' ? 'Ver en qué tableros se gastó' : 'Ver en qué tableros se consumió'}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    ) : null

  const toolbar = (
    <YearToolbar
      title="Dashboard General"
      subtitle={[`${servicesLabel} mes a mes`, scope].filter(Boolean).join(' · ')}
      isLoading={energySedesQuery.isLoading || waterSedesQuery.isLoading}
      locations={selection.locations}
      ubicacion={selection.ubicacion}
      sedes={selection.sedesInLocation}
      sedeId={selectedSede}
      years={years}
      year={year}
      onUbicacionChange={set.ubicacion}
      onSedeChange={set.sede}
      onYearChange={set.year}
    />
  )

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
    body = <StateCard icon={Building2} text="No hay sedes en esta ubicación." />
  } else if (failed.length > 0 && failed.length === queries.length) {
    body = <ErrorLine text="No se pudo cargar el histórico anual. Intenta de nuevo en unos minutos." onRetry={retryFailed} />
  } else if (queries.some((q) => q.isLoading)) {
    body = <LoadingState text={`Cargando histórico de ${servicesLabel.toLowerCase()}...`} />
  } else if (year == null) {
    body = <StateCard icon={CalendarRange} text="Todavía no hay ciclos de facturación para esta selección." />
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
        consumptionChange: compareSameMonths(closedMonths(yearData, consumption), prevConsumption),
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
    const excluded = lanes.flatMap((l) =>
      l.yearData ? otherAmounts(l.yearData, commonCurrency).map((o) => formatAmount(o.amount, o.currency)) : []
    )
    const covered = [...new Set(lanes.flatMap((l) => l.yearData?.months.filter((m) => m.has_cycle).map((m) => m.month) ?? []))].sort(
      (a, b) => a - b
    )
    const coveredText = covered.length < 12 ? `${covered.length} de 12 meses con ciclo (${monthsLabel(covered)})` : '12 meses con ciclo'
    const versus = (months: number[]) => `vs ${monthsLabel(months)} ${year - 1}`
    const noPrevious = `Sin datos de ${year - 1} para comparar`
    const both = lanes.length > 1
    // Promedio sin los meses con un ciclo vigente (van a medias).
    const avgSpend = monthlyAverage(
      spend.map((value, i) => (lanes.some((l) => isCurrentCycle(monthOf(l.yearData, i + 1))) ? null : value))
    )
    const peakSpend = peakMonth(spend)
    const peakValue = peakSpend != null ? spend[peakSpend - 1] : null
    const peakInProgress = peakSpend != null && lanes.some((l) => isCurrentCycle(monthOf(l.yearData, peakSpend)))
    const peakPrevious = peakSpend != null && !peakInProgress ? prevSpend[peakSpend - 1] : null

    const cards: KpiCardProps[] = [
      ...(commonCurrency
        ? [
            {
              label: `Gasto total ${year}`,
              icon: Wallet,
              color: TOTAL_COLOR,
              figure: amountParts(spendTotal, commonCurrency),
              context: (
                <>
                  {avgSpend != null && <span className="block">≈ {formatAmount(avgSpend, commonCurrency)} al mes</span>}
                  <span className="block">{coveredText}</span>
                  {excluded.length > 0 && (
                    <span className="block font-mono">{excluded.map((e) => `+ ${e}`).join(' · ')}</span>
                  )}
                </>
              ),
              change: spendCmp.months.length > 0 ? { pct: spendCmp.pct, label: versus(spendCmp.months) } : null,
              note: noPrevious,
            },
          ]
        : []),
      ...lanes.map(
        (l): KpiCardProps => ({
          label: `${l.meta.label} ${year}`,
          icon: RESOURCE_ICON[l.resource],
          color: l.meta.color,
          figure: consumptionParts(l.consumptionTotal, l.unit),
          context:
            l.amountTotal != null ? (
              <span className="block">
                <span className="font-mono font-medium text-text-secondary">{formatAmount(l.amountTotal, commonCurrency)}</span>
                {both && spendTotal ? ` · ${Math.round((l.amountTotal / spendTotal) * 100)}% del gasto` : ''}
              </span>
            ) : undefined,
          share: both && spendTotal && l.amountTotal != null ? { value: l.amountTotal / spendTotal, color: l.meta.color } : undefined,
          action: l.resource === 'energy' ? mapLink : undefined,
          change:
            l.consumptionChange.months.length > 0
              ? { pct: l.consumptionChange.pct, label: versus(l.consumptionChange.months) }
              : null,
          note: l.yearData ? noPrevious : `Sin ciclos en ${year}`,
        })
      ),
      // Con menos de 3 meses no hay un "mes más alto" que decir.
      ...(commonCurrency && peakSpend != null
        ? [
            {
              label: 'Mes más alto',
              icon: Flame,
              color: TOTAL_COLOR,
              figure: amountParts(peakValue, commonCurrency),
              context: (
                <span className="block">
                  {monthName(peakSpend, 'title')} {year}
                  {avgSpend != null && peakValue != null && avgSpend > 0 && (
                    <> · {Math.round(((peakValue - avgSpend) / avgSpend) * 100)}% sobre el promedio</>
                  )}
                </span>
              ),
              change:
                peakPrevious != null
                  ? { pct: percentChange(peakValue, peakPrevious), label: `vs ${monthName(peakSpend, 'short')} ${year - 1}` }
                  : null,
              note: `Sin ${monthName(peakSpend)} ${year - 1} para comparar`,
            },
          ]
        : []),
    ]

    const updated = formatCalculatedAt(
      lanes.map((l) => latestCalculatedAt(l.yearData)).filter((v): v is string => v != null).sort().pop() ?? null
    )
    const hasPrevious = lanes.some((l) => l.previous.some((v) => v != null))
    const hasUnsettled = lanes.some((l) => Array.from({ length: 12 }, (_, i) => isUnsettled(monthOf(l.yearData, i + 1))).some(Boolean))
    const lastMonth = Math.max(0, ...lanes.map((l) => lastMonthWithCycle(l.yearData) ?? 0))
    const detailMonth =
      requestedMonth != null && requestedMonth >= 1 && requestedMonth <= 12 ? requestedMonth : lastMonth > 0 ? lastMonth : 12

    // Gasto por sede: luz + agua de cada sede en la moneda común (el único total que se puede sumar).
    const rankingRows =
      commonCurrency && selection.ids.length > 1
        ? selection.ids
            .map((sedeId) => {
              const parts = views.map((v) => ({ view: v, values: sedeYearValues(v.series, sedeId, year, 'monto', commonCurrency) }))
              const segments = parts.flatMap(({ view, values }) => {
                const total = values.reduce<number>((a, b) => a + (b ?? 0), 0)
                return values.some((v) => v != null)
                  ? [{ value: total, color: RESOURCE_META[view.resource].color, label: `${RESOURCE_META[view.resource].label}: ${formatAmount(total, commonCurrency)}` }]
                  : []
              })
              const total = segments.reduce((a, s) => a + s.value, 0)
              // Para la variación, sin el ciclo vigente de la sede (va a medias).
              const combined = views.reduce<Array<number | null>>(
                (acc, v) => addMonths(acc, sedeYearValues(v.series, sedeId, year, 'monto', commonCurrency, true)),
                EMPTY_MONTHS
              )
              const combinedPrev = views.reduce<Array<number | null>>(
                (acc, v) => addMonths(acc, sedeYearValues(v.series, sedeId, year - 1, 'monto', commonCurrency)),
                EMPTY_MONTHS
              )
              return { sedeId, segments, total, change: compareSameMonths(combined, combinedPrev).pct }
            })
            .filter((row) => row.segments.length > 0)
            .sort((a, b) => b.total - a.total)
        : []

    body = (
      <div className="space-y-4">
        {failed.length > 0 && (
          <ErrorLine
            text={`No se pudo cargar el histórico de ${failed.map((r) => RESOURCE_META[r].label.toLowerCase()).join(' y ')}.`}
            onRetry={retryFailed}
          />
        )}

        <KpiRow cards={cards} />

        <div className={BODY_GRID}>
          <SectionCard
            className={CHART_AREA}
            title={
              <>
                {metric === 'monto' ? 'Gasto' : 'Consumo'} por mes <span className="font-normal text-text-muted">· {year}</span>
              </>
            }
            description={both ? 'Cada servicio tiene su propia escala' : undefined}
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
            <div className="space-y-2 px-3 pt-4 sm:px-5">
              {lanes.map((lane, index) => {
                const Icon = RESOURCE_ICON[lane.resource]
                // Si el servicio de arriba tiene los mismos meses vacíos, el rótulo del hueco no se repite.
                const isEmpty = (l: typeof lane) => l.current.map((v, i) => v == null && l.previous[i] == null).join()
                const sameGapsAsAbove = index > 0 && isEmpty(lanes[index - 1]) === isEmpty(lane)
                return (
                  <div key={lane.resource} className="flex items-end gap-3">
                    <div className="w-24 shrink-0 pb-8 sm:w-32">
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <Icon className="h-4 w-4" style={{ color: lane.meta.color }} aria-hidden="true" />
                        {lane.meta.label}
                      </p>
                      <p className="mt-0.5 font-mono text-xs tabular-nums text-text-secondary">
                        {lane.format(metric === 'monto' ? lane.amountTotal : lane.consumptionTotal)}
                      </p>
                      {lane.change.months.length > 0 && <DeltaText pct={lane.change.pct} className="text-[11px]" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <MonthBars
                        data={lane.current.map((value, i) => ({
                          value,
                          previous: lane.previous[i],
                          unsettled: isUnsettled(monthOf(lane.yearData, i + 1)),
                          inProgress: isCurrentCycle(monthOf(lane.yearData, i + 1)),
                        }))}
                        year={year}
                        color={lane.meta.color}
                        formatLabel={(value) =>
                          metric === 'monto' ? formatCompactAmount(value, commonCurrency) : formatCompact(value)
                        }
                        formatFull={(value) => `${lane.meta.label}: ${lane.format(value)}`}
                        selectedMonth={detailMonth}
                        peakMonth={peakMonth(lane.current)}
                        onSelect={set.month}
                        height={150}
                        showMonthNames={index === lanes.length - 1}
                        showGapLabels={!sameGapsAsAbove}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
            <ChartLegend
              legend={[
                ...lanes.map((l) => ({ kind: 'bar' as const, label: l.meta.label, color: l.meta.color })),
                ...(hasPrevious ? [{ kind: 'previous' as const, label: `${year - 1}, mismo mes` }] : []),
                ...(hasUnsettled ? [{ kind: 'unsettled' as const, label: 'Puede cambiar', color: '#88939B' }] : []),
              ]}
              notes={updated ? [`Actualizado: ${updated}`] : []}
              hint="Clic en un mes para ver su detalle"
            />
          </SectionCard>

          <GeneralMonthDetail
            className={DETAIL_AREA}
            year={year}
            month={detailMonth}
            metric={metric}
            commonCurrency={commonCurrency}
            resources={lanes.map((l) => ({
              resource: l.resource,
              unit: l.unit,
              currency: metric === 'monto' ? commonCurrency : l.currency,
              data: monthOf(l.yearData, detailMonth),
              previous: monthOf(l.prevYearData, detailMonth),
            }))}
            onMonthChange={set.month}
            resourceAction={cycleLink}
          />

          {rankingRows.length > 1 && (
            <SedeRanking
              className={RANKING_AREA}
              title={`Gasto por sede · ${year}`}
              description={`${both ? 'Luz y agua juntas' : lanes[0].meta.label} en ${currencySymbol(commonCurrency!).trim()} · variación vs los mismos meses de ${year - 1}`}
              rows={rankingRows.map((row) => ({
                id: row.sedeId,
                name: sedeName(row.sedeId),
                segments: row.segments,
                total: row.total,
                totalLabel: formatAmount(row.total, commonCurrency),
                change: row.change,
              }))}
              onSelect={(id) => set.sede(id)}
            />
          )}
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
