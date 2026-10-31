<script setup lang="ts">
import { computed } from 'vue'
import Chart from 'primevue/chart'
import { useDarkMode } from '@/composables/useDarkMode'
import type { PeriodKey, PricePoint } from '@/types'

const props = defineProps<{
  points: PricePoint[]
  period: PeriodKey
  currency: string
  /** Компактный режим: без осей и подсказок */
  mini?: boolean
}>()

const { isDark } = useDarkMode()

/** Цвета Chart.js не наследуются из CSS, берём их из токенов PrimeVue (пересчитывается при смене темы) */
const themeColors = computed(() => {
  void isDark.value
  const css = getComputedStyle(document.documentElement)
  return {
    text: css.getPropertyValue('--p-text-muted-color').trim() || '#64748b',
    grid: css.getPropertyValue('--p-content-border-color').trim() || '#e2e8f0',
  }
})

const isUp = computed(() => props.points.length < 2 || props.points[props.points.length - 1].c >= props.points[0].c)
const color = computed(() => (isUp.value ? '#10b981' : '#ef4444'))

const intraday = computed(() => props.period === '1D' || props.period === '5D')

const labelFormat = computed(() => {
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, o)
  if (props.period === '1D') return fmt({ hour: '2-digit', minute: '2-digit' })
  if (props.period === '5D') return fmt({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  if (props.period === '5Y') return fmt({ month: 'short', year: 'numeric' })
  return fmt({ day: 'numeric', month: 'short', year: props.period === '1Y' ? '2-digit' : undefined })
})

const priceFormat = computed(() => {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: props.currency })
  } catch {
    return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2 })
  }
})

/** Линия тренда (МНК) по ценам закрытия — только для полного графика */
const trend = computed(() => {
  const n = props.points.length
  if (props.mini || n < 2) return null
  const xs = props.points.map((_, i) => i)
  const ys = props.points.map((p) => p.c)
  const sumX = xs.reduce((a, b) => a + b, 0)
  const sumY = ys.reduce((a, b) => a + b, 0)
  const sumXY = xs.reduce((a, x, i) => a + x * ys[i], 0)
  const sumX2 = xs.reduce((a, x) => a + x * x, 0)
  const denom = n * sumX2 - sumX * sumX
  const slope = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom
  const intercept = (sumY - slope * sumX) / n
  return xs.map((x) => slope * x + intercept)
})

const data = computed(() => {
  const datasets: Record<string, unknown>[] = [
    {
      data: props.points.map((p) => p.c),
      borderColor: color.value,
      backgroundColor: color.value + (props.mini ? '00' : '22'),
      borderWidth: props.mini ? 1.5 : 2,
      fill: !props.mini,
      pointRadius: 0,
      pointHoverRadius: props.mini ? 0 : 4,
      tension: 0.2,
    },
  ]
  if (trend.value) {
    datasets.push({
      data: trend.value,
      borderColor: themeColors.value.text,
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      borderDash: [6, 4],
      fill: false,
      pointRadius: 0,
      pointHoverRadius: 0,
      tension: 0,
    })
  }
  return { labels: props.points.map((p) => labelFormat.value.format(p.t)), datasets }
})

const options = computed(() => {
  if (props.mini) {
    return {
      animation: false,
      responsive: true,
      maintainAspectRatio: false,
      events: [],
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: { x: { display: false }, y: { display: false } },
    }
  }
  return {
    animation: false,
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        displayColors: false,
        filter: (item: { datasetIndex: number }) => item.datasetIndex === 0,
        callbacks: { label: (ctx: { parsed: { y: number | null } }) => priceFormat.value.format(ctx.parsed.y ?? 0) },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: themeColors.value.text, maxTicksLimit: intraday.value ? 6 : 8, maxRotation: 0 },
      },
      y: {
        position: 'right',
        grid: { color: themeColors.value.grid },
        ticks: { color: themeColors.value.text, callback: (v: string | number) => priceFormat.value.format(Number(v)) },
      },
    },
  }
})
</script>

<template>
  <Chart type="line" :data="data" :options="options" class="price-chart" />
</template>

<style scoped>
.price-chart {
  width: 100%;
  height: 100%;
}
</style>
