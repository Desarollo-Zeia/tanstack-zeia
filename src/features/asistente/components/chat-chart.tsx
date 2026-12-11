import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartOptions,
} from 'chart.js'
import { Bar, Line, Pie } from 'react-chartjs-2'
import type { ChatChart } from '../api/chat-api'

ChartJS.register(ArcElement, BarElement, CategoryScale, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip)

const COLORS = ['#00B7CA', '#FF6B35', '#2EC4B6', '#8B5CF6', '#F59E0B', '#E71D36', '#6366F1', '#84CC16']

function formatValue(value: number | null | undefined, unit: string) {
  if (value == null || Number.isNaN(value)) return '—'
  const n = value.toLocaleString('es-PE', { maximumFractionDigits: 2 })
  if (!unit) return n
  return unit === 'S/' ? `S/ ${n}` : `${n} ${unit}`
}

export function ChatChartView({ chart }: { chart: ChatChart }) {
  const unit = chart.y_unit ?? ''
  const tooltip = {
    callbacks: {
      label: (ctx: { dataset: { label?: string }; parsed: number | { y: number | null } }) => {
        const v = typeof ctx.parsed === 'number' ? ctx.parsed : ctx.parsed.y
        return `${ctx.dataset.label ?? ''}: ${formatValue(v, unit)}`
      },
    },
  }

  if (chart.chart_type === 'pie') {
    const values = chart.series[0]?.data ?? []
    const labels =
      chart.x.length === values.length ? chart.x : values.map(() => chart.series[0]?.name ?? '')
    const options: ChartOptions<'pie'> = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'right' }, tooltip: tooltip as never },
    }
    return (
      <ChartFrame title={chart.title}>
        <Pie
          options={options}
          data={{
            labels,
            datasets: [
              {
                label: chart.series[0]?.name ?? '',
                data: values.map((v) => v ?? 0),
                backgroundColor: labels.map((_, i) => COLORS[i % COLORS.length]),
                borderWidth: 1,
              },
            ],
          }}
        />
      </ChartFrame>
    )
  }

  const datasets = chart.series.map((s, i) => {
    const color = COLORS[i % COLORS.length]
    return {
      label: s.name,
      data: s.data,
      borderColor: color,
      backgroundColor: chart.chart_type === 'bar' ? color : `${color}33`,
      fill: chart.chart_type === 'area',
      tension: 0.3,
      pointRadius: chart.x.length > 40 ? 0 : 2,
      spanGaps: false,
      borderWidth: 2,
      borderRadius: chart.chart_type === 'bar' ? 4 : 0,
    }
  })
  const options: ChartOptions<'line' | 'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: chart.series.length > 1, position: 'bottom' },
      tooltip: tooltip as never,
    },
    scales: {
      x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } },
      y: {
        beginAtZero: chart.chart_type === 'bar',
        title: { display: !!unit, text: unit },
      },
    },
  }

  return (
    <ChartFrame title={chart.title}>
      {chart.chart_type === 'bar' ? (
        <Bar options={options as ChartOptions<'bar'>} data={{ labels: chart.x, datasets }} />
      ) : (
        <Line options={options as ChartOptions<'line'>} data={{ labels: chart.x, datasets }} />
      )}
    </ChartFrame>
  )
}

function ChartFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <figure className="rounded-lg border border-border bg-card p-4">
      {title && <figcaption className="mb-3 text-sm font-medium text-foreground">{title}</figcaption>}
      <div className="h-64">{children}</div>
    </figure>
  )
}
