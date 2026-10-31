<script setup lang="ts">
import { computed, ref } from 'vue'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Skeleton from 'primevue/skeleton'
import PriceChart from './PriceChart.vue'
import { useMediaQuery } from '@/composables/useMediaQuery'
import type { PeriodKey, TickerRow } from '@/types'

const props = defineProps<{ rows: TickerRow[]; period: PeriodKey }>()
const emit = defineEmits<{ remove: [symbol: string] }>()

const isMobile = useMediaQuery('(max-width: 767px)')
const expandedRows = ref<Record<string, boolean>>({})

interface FlatRow {
  symbol: string
  name: string
  currency: string
  price: number | null
  change: number | null
  changePct: number | null
  low: number | null
  high: number | null
  row: TickerRow
}

const items = computed<FlatRow[]>(() =>
  props.rows.map((row) => {
    const d = row.data
    if (!d) {
      return { symbol: row.symbol, name: '', currency: 'USD', price: null, change: null, changePct: null, low: null, high: null, row }
    }
    const closes = d.points.map((p) => p.c)
    const change = d.price - d.baseline
    return {
      symbol: d.symbol,
      name: d.name,
      currency: d.currency,
      price: d.price,
      change,
      changePct: d.baseline ? (change / d.baseline) * 100 : 0,
      low: Math.min(...closes),
      high: Math.max(...closes),
      row,
    }
  }),
)

const money = (value: number, currency: string) => {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
  } catch {
    return value.toFixed(2)
  }
}
const signed = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}`
const severity = (n: number) => (n >= 0 ? 'success' : 'danger')
</script>

<template>
  <DataTable
    v-model:expandedRows="expandedRows"
    :value="items"
    data-key="symbol"
    :size="isMobile ? 'small' : undefined"
    sort-field="symbol"
    :sort-order="1"
    removable-sort
    class="ticker-table"
  >
    <template #empty>
      <div class="empty">Список пуст. Добавьте тикер, например <b>AAPL</b>.</div>
    </template>

    <Column expander style="width: 3rem" />

    <!-- width: 100% — колонка забирает всё свободное место, поэтому «Цена» и «Изм.» не растут выше своих max-width -->
    <Column field="symbol" header="Тикер" sortable style="width: 100%">
      <template #body="{ data }: { data: FlatRow }">
        <div class="symbol">
          <span class="symbol__code">{{ data.symbol }}</span>
          <span v-if="data.name && data.name !== data.symbol" class="symbol__name">{{ data.name }}</span>
        </div>
      </template>
    </Column>

    <Column field="price" header="Цена" sortable class="num" style="max-width: 16em">
      <template #body="{ data }: { data: FlatRow }">
        <Skeleton v-if="data.price === null && data.row.loading" width="5rem" class="ml-auto" />
        <Tag v-else-if="data.price === null" value="Ошибка" severity="danger" :title="data.row.error" />
        <span v-else class="price">{{ money(data.price, data.currency) }}</span>
      </template>
    </Column>

    <Column field="changePct" :header="`Изм. за ${period}`" sortable class="num" style="max-width: 14em">
      <template #body="{ data }: { data: FlatRow }">
        <Skeleton v-if="data.changePct === null && data.row.loading" width="4rem" class="ml-auto" />
        <span v-else-if="data.changePct === null">—</span>
        <div v-else class="change">
          <Tag :value="`${signed(data.changePct)}%`" :severity="severity(data.changePct)" />
          <span v-if="!isMobile" class="change__abs" :class="`is-${severity(data.changePct)}`">
            {{ signed(data.change ?? 0) }}
          </span>
        </div>
      </template>
    </Column>

    <Column v-if="!isMobile" header="График" style="width: 12rem">
      <template #body="{ data }: { data: FlatRow }">
        <div class="spark">
          <PriceChart
            v-if="data.row.data"
            mini
            :points="data.row.data.points"
            :period="period"
            :currency="data.currency"
          />
          <Skeleton v-else-if="data.row.loading" height="2rem" />
        </div>
      </template>
    </Column>

    <Column style="width: 3.5rem">
      <template #body="{ data }: { data: FlatRow }">
        <Button
          icon="pi pi-trash"
          severity="secondary"
          text
          rounded
          size="small"
          :aria-label="`Удалить ${data.symbol}`"
          @click="emit('remove', data.symbol)"
        />
      </template>
    </Column>

    <template #expansion="{ data }: { data: FlatRow }">
      <div v-if="data.row.data" class="expansion">
        <div class="expansion__chart">
          <PriceChart :points="data.row.data.points" :period="period" :currency="data.currency" />
        </div>
        <dl class="expansion__stats">
          <div>
            <dt>Мин.</dt>
            <dd>{{ money(data.low ?? 0, data.currency) }}</dd>
          </div>
          <div>
            <dt>Макс.</dt>
            <dd>{{ money(data.high ?? 0, data.currency) }}</dd>
          </div>
          <div>
            <dt>Начало периода</dt>
            <dd>{{ money(data.row.data.baseline, data.currency) }}</dd>
          </div>
        </dl>
      </div>
      <div v-else class="empty">{{ data.row.error ?? 'Загрузка…' }}</div>
    </template>
  </DataTable>
</template>

<style scoped>
.symbol {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.symbol__code {
  font-weight: 700;
}
.symbol__name {
  color: var(--p-text-muted-color);
  font-size: 0.8rem;
  max-width: 16rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.price {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
.change {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.15rem;
}
.change__abs {
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}
.is-success {
  color: var(--p-green-500);
}
.is-danger {
  color: var(--p-red-500);
}
.spark {
  height: 2.5rem;
  width: 10rem;
}
.expansion {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.expansion__chart {
  height: 18rem;
}
.expansion__stats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 2rem;
  margin: 0;
}
.expansion__stats dt {
  color: var(--p-text-muted-color);
  font-size: 0.8rem;
}
.expansion__stats dd {
  margin: 0;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.empty {
  padding: 1.5rem;
  text-align: center;
  color: var(--p-text-muted-color);
}

@media (max-width: 767px) {
  .symbol__name {
    max-width: 9rem;
  }
  .expansion__chart {
    height: 14rem;
  }
}
</style>

<style>
/* Числовые колонки выравниваем вправо (ячейки PrimeVue вне scoped-области) */
.ticker-table .num,
.ticker-table th.num .p-datatable-column-header-content {
  text-align: right;
  justify-content: flex-end;
}
</style>
