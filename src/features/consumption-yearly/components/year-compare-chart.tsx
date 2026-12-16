import { useMemo } from 'react'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from 'chart.js'
import type { YearLinePoint } from '../lib/year-compare'
import { monthName } from '../lib/yearly-format'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip)

export interface YearCompareLine {
  year: number
  /** «2026» o «2025/26». */
  label: string
  color: string
  points: YearLinePoint[]
}

interface YearCompareChartProps {
  /** Nombre de la gráfica para los lectores de pantalla. */
  label: string
  lines: YearCompareLine[]
  /** Meses del eje (1-12), en el orden del calendario. */
  months: number[]
  /** Cifra corta del eje y: «120 mil». */
  formatAxis: (value: number) => string
  /** Lo que dice el tooltip de un punto: «50,000 m³ = S/10,000». */
  formatPoint: (point: YearLinePoint) => string
  height?: number
}

/**
 * Una línea por año sobre los 12 meses, como en el diseño «Consumo de agua al año».
 * Un mes sin dato corta la línea (no es 0); el mes del ciclo en curso va con el punto
 * hueco porque todavía puede cambiar.
 */
export function YearCompareChart({ label, lines, months, formatAxis, formatPoint, height = 260 }: YearCompareChartProps) {
  const data = useMemo<ChartData<'line'>>(
    () => ({
      labels: months.map((m) => monthName(m, 'axis')),
      datasets: lines.map((line) => ({
        label: line.label,
        data: line.points.map((p) => p.value),
        borderColor: line.color,
        backgroundColor: line.points.map((p) => (p.inProgress ? '#FFFFFF' : line.color)),
        pointBorderColor: line.color,
        pointRadius: 3,
        pointHoverRadius: 5,
        borderWidth: 2,
        tension: 0.3,
        spanGaps: false,
      })),
    }),
    [lines, months]
  )

  const options = useMemo<ChartOptions<'line'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'nearest', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1C1C1E',
          padding: 10,
          titleFont: { family: 'Poppins', size: 12, weight: 600 },
          bodyFont: { family: 'JetBrains Mono', size: 12 },
          callbacks: {
            title: (items) => {
              const item = items[0]
              const point = item ? lines[item.datasetIndex]?.points[item.dataIndex] : undefined
              return point ? `${monthName(point.month, 'title')} ${point.calendarYear}` : ''
            },
            label: (item) => {
              const line = lines[item.datasetIndex]
              const point = line?.points[item.dataIndex]
              if (!line || !point) return ''
              return `Año ${line.label}: ${formatPoint(point)}${point.inProgress ? ' (en curso)' : ''}`
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#8E8E93', font: { family: 'Poppins', size: 11 } },
        },
        y: {
          beginAtZero: true,
          grid: { color: 'rgba(0,0,0,0.05)' },
          border: { display: false },
          ticks: { color: '#8E8E93', font: { family: 'JetBrains Mono', size: 10 }, callback: (v) => formatAxis(Number(v)) },
        },
      },
    }),
    [lines, formatAxis, formatPoint]
  )

  return (
    <div style={{ height }}>
      <Line data={data} options={options} aria-label={label} role="img" />
    </div>
  )
}
