<script setup lang="ts">
import { computed, ref } from 'vue'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Skeleton from 'primevue/skeleton'
import Popover from 'primevue/popover'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import ConfirmPopup from 'primevue/confirmpopup'
import Chart from 'primevue/chart'
import { useConfirm } from 'primevue/useconfirm'
import PriceChart from './PriceChart.vue'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { useDarkMode } from '@/composables/useDarkMode'
import { TAG_COLORS } from '@/tagColors'
import type { PeriodKey, TagColor, TagItem, TickerRow } from '@/types'

const props = defineProps<{
  rows: TickerRow[]
  period: PeriodKey
  tags: Record<string, TagItem[]>
  quantities: Record<string, number>
  /** Курс евро за доллар (€/$); пересчёт долларовых сумм включается, только если он задан */
  eurRate: number | null
}>()
const emit = defineEmits<{
  remove: [symbol: string]
  'add-tag': [symbol: string, label: string, color: TagColor]
  'remove-tag': [symbol: string, id: string]
  'set-quantity': [symbol: string, value: number | null]
}>()

const isMobile = useMediaQuery('(max-width: 767px)')
const expandedRows = ref<Record<string, boolean>>({})
const confirm = useConfirm()

function confirmRemoveTag(event: Event, symbol: string, tag: TagItem) {
  confirm.require({
    target: event.currentTarget as HTMLElement,
    message: `Удалить тег «${tag.label}»?`,
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Удалить',
    rejectLabel: 'Отмена',
    acceptProps: { severity: 'danger', size: 'small' },
    rejectProps: { severity: 'secondary', text: true, size: 'small' },
    accept: () => emit('remove-tag', symbol, tag.id),
  })
}

function confirmRemove(event: Event, symbol: string) {
  confirm.require({
    target: event.currentTarget as HTMLElement,
    message: `Удалить тикер «${symbol}»?`,
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Удалить',
    rejectLabel: 'Отмена',
    acceptProps: { severity: 'danger', size: 'small' },
    rejectProps: { severity: 'secondary', text: true, size: 'small' },
    accept: () => emit('remove', symbol),
  })
}

const tagPopover = ref<InstanceType<typeof Popover>>()
const editingSymbol = ref<string | null>(null)
const newTagLabel = ref('')
const newTagColor = ref<TagColor>(TAG_COLORS[0].key)

function openTagEditor(event: Event, symbol: string) {
  editingSymbol.value = symbol
  newTagLabel.value = ''
  newTagColor.value = TAG_COLORS[0].key
  tagPopover.value?.toggle(event)
}

function submitTag() {
  const label = newTagLabel.value.trim()
  if (!editingSymbol.value || !label) return
  emit('add-tag', editingSymbol.value, label, newTagColor.value)
  newTagLabel.value = ''
  tagPopover.value?.hide()
}

interface FlatRow {
  symbol: string
  name: string
  isin: string | null
  currency: string
  price: number | null
  change: number | null
  changePct: number | null
  low: number | null
  high: number | null
  quantity: number | null
  amount: number | null
  /** Сумма в евро (amount, пересчитанный по eurRate для долларовых тикеров) — есть только когда задан курс */
  amountEur: number | null
  row: TickerRow
}

/** amount (в исходной валюте тикера), пересчитанный в евро: доллары — по курсу, остальные валюты — как есть */
function toEur(price: number, quantity: number, currency: string, eurRate: number): number {
  const native = price * quantity
  return Math.round((currency === 'USD' ? native * eurRate : native) * 100) / 100
}

const items = computed<FlatRow[]>(() =>
  props.rows.map((row) => {
    const d = row.data
    const quantity = props.quantities[row.symbol] ?? null
    if (!d) {
      return {
        symbol: row.symbol,
        name: '',
        isin: null,
        currency: 'USD',
        price: null,
        change: null,
        changePct: null,
        low: null,
        high: null,
        quantity,
        amount: null,
        amountEur: null,
        row,
      }
    }
    const closes = d.points.map((p) => p.c)
    const change = d.price - d.baseline
    return {
      symbol: d.symbol,
      name: d.name,
      isin: d.isin ?? null,
      currency: d.currency,
      price: d.price,
      change,
      changePct: d.baseline ? (change / d.baseline) * 100 : 0,
      low: Math.min(...closes),
      high: Math.max(...closes),
      quantity,
      amount: quantity != null ? Math.round(d.price * quantity * 100) / 100 : null,
      amountEur:
        quantity != null && props.eurRate != null ? toEur(d.price, quantity, d.currency, props.eurRate) : null,
      row,
    }
  }),
)

const totalAmountEur = computed(() => {
  const withAmount = items.value.filter((it) => it.amountEur != null)
  if (!withAmount.length) return null
  return Math.round(withAmount.reduce((sum, it) => sum + (it.amountEur ?? 0), 0) * 100) / 100
})

const pieItems = computed(() => items.value.filter((it) => it.amountEur != null && it.amountEur > 0))

const { isDark } = useDarkMode()
/** Цвета Chart.js не наследуются из CSS, берём их из токенов PrimeVue (пересчитывается при смене темы) */
const pieThemeColors = computed(() => {
  void isDark.value
  const css = getComputedStyle(document.documentElement)
  return {
    text: css.getPropertyValue('--p-text-color').trim() || '#1e293b',
    border: css.getPropertyValue('--p-content-background').trim() || '#ffffff',
  }
})

const PIE_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#a855f7', '#ec4899', '#18181b']

const pieTotal = computed(() => pieItems.value.reduce((sum, it) => sum + (it.amountEur ?? 0), 0))

const pieData = computed(() => ({
  labels: pieItems.value.map(
    (it) => `${it.symbol} (${((it.amountEur as number) / pieTotal.value * 100).toFixed(1)}%)`,
  ),
  datasets: [
    {
      data: pieItems.value.map((it) => it.amountEur as number),
      backgroundColor: pieItems.value.map((_, i) => PIE_COLORS[i % PIE_COLORS.length]),
      borderColor: pieThemeColors.value.border,
      borderWidth: 2,
    },
  ],
}))

const pieOptions = computed(() => ({
  animation: false,
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { position: 'right' as const, labels: { color: pieThemeColors.value.text } },
    tooltip: {
      callbacks: {
        label: (ctx: { label?: string; parsed: number }) =>
          `${ctx.label}: ${money(ctx.parsed, 'EUR')}`,
      },
    },
  },
}))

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
        <div class="symbol-row">
          <div class="symbol">
            <span class="symbol__code">{{ data.symbol }}</span>
            <span v-if="data.name && data.name !== data.symbol" class="symbol__name"
              >{{ data.name }}<template v-if="data.isin"> ({{ data.isin }})</template></span
            >
          </div>
          <div class="tags">
            <Tag
              v-for="t in props.tags[data.symbol] ?? []"
              :key="t.id"
              :value="t.label"
              :class="['tag-pill', `tag-${t.color}`]"
              title="Нажмите, чтобы удалить"
              @click="confirmRemoveTag($event, data.symbol, t)"
            />
            <button
              type="button"
              class="tag-add"
              :aria-label="`Добавить тег для ${data.symbol}`"
              @click="openTagEditor($event, data.symbol)"
            >
              <i class="pi pi-plus" />
            </button>
          </div>
        </div>
      </template>
    </Column>

    <Column field="quantity" header="Количество" class="num" style="max-width: 9.6em">
      <template #body="{ data }: { data: FlatRow }">
        <InputNumber
          :model-value="props.quantities[data.symbol] ?? null"
          mode="decimal"
          :min-fraction-digits="0"
          :max-fraction-digits="4"
          :use-grouping="false"
          input-class="qty-input"
          :aria-label="`Количество акций ${data.symbol}`"
          @update:model-value="(v) => emit('set-quantity', data.symbol, (v as number | null))"
        />
      </template>
    </Column>

    <Column field="amount" header="Сумма" sortable class="num" style="max-width: 23.04em">
      <template #body="{ data }: { data: FlatRow }">
        <Skeleton v-if="data.quantity != null && data.price === null && data.row.loading" width="5rem" class="ml-auto" />
        <span v-else-if="data.amount != null" class="price">{{ money(data.amount, data.currency) }}</span>
      </template>
      <template v-if="totalAmountEur != null" #footer>
        <span class="price">{{ money(totalAmountEur, 'EUR') }}</span>
      </template>
    </Column>

    <Column field="price" header="Цена" sortable class="num price-col" style="max-width: 16em">
      <template #body="{ data }: { data: FlatRow }">
        <Skeleton v-if="data.price === null && data.row.loading" width="5rem" class="ml-auto" />
        <Tag v-else-if="data.price === null" value="Ошибка" severity="danger" :title="data.row.error" />
        <span v-else class="price">{{ money(data.price, data.currency) }}</span>
      </template>
    </Column>

    <Column field="changePct" :header="`за ${period}`" sortable class="num" style="max-width: 14em">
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
          class="row-delete"
          icon="pi pi-trash"
          severity="secondary"
          text
          rounded
          size="small"
          :aria-label="`Удалить ${data.symbol}`"
          @click="confirmRemove($event, data.symbol)"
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

  <Popover ref="tagPopover">
    <div class="tag-editor">
      <div class="tag-editor__swatches">
        <button
          v-for="c in TAG_COLORS"
          :key="c.key"
          type="button"
          class="tag-editor__swatch"
          :class="[`tag-${c.key}`, { 'is-selected': newTagColor === c.key }]"
          :aria-label="c.label"
          :title="c.label"
          @click="newTagColor = c.key"
        />
      </div>
      <form class="tag-editor__form" @submit.prevent="submitTag">
        <InputText v-model="newTagLabel" placeholder="Название тега" class="tag-editor__input" autofocus />
        <Button type="submit" icon="pi pi-check" size="small" :disabled="!newTagLabel.trim()" aria-label="Добавить тег" />
      </form>
    </div>
  </Popover>

  <ConfirmPopup />

  <div v-if="pieItems.length" class="portfolio-pie">
    <div class="portfolio-pie__chart">
      <Chart type="pie" :data="pieData" :options="pieOptions" class="portfolio-pie__canvas" />
    </div>
  </div>
</template>

<style scoped>
.ticker-table {
  /* Вдвое меньше вертикальный паддинг строк (0.75rem -> 0.375rem), горизонтальный не трогаем */
  --p-datatable-body-cell-padding: 0.375rem 1rem;
}
.symbol-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-width: 0;
}
.symbol {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex-shrink: 0;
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
.tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.3rem;
  min-width: 0;
}
.tag-pill {
  cursor: pointer;
  border: none;
}
.tag-add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.4rem;
  height: 1.4rem;
  border-radius: 999px;
  border: 1px dashed var(--p-content-border-color);
  background: transparent;
  color: var(--p-text-muted-color);
  font-size: 0.7rem;
  cursor: pointer;
  padding: 0;
}
.tag-add:hover {
  background: var(--p-content-hover-background);
}
.tag-editor {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 14rem;
}
.tag-editor__swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.tag-editor__swatch {
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
}
.tag-editor__swatch.tag-black {
  box-shadow: inset 0 0 0 1px var(--p-content-border-color);
}
.tag-editor__swatch.is-selected {
  border-color: var(--p-text-color);
}
.tag-editor__form {
  display: flex;
  gap: 0.5rem;
}
.tag-editor__input {
  flex: 1;
  min-width: 0;
}
.tag-red {
  background: #ef4444 !important;
  color: #fff !important;
}
.tag-orange {
  background: #f97316 !important;
  color: #fff !important;
}
.tag-amber {
  background: #eab308 !important;
  color: #422006 !important;
}
.tag-green {
  background: #22c55e !important;
  color: #fff !important;
}
.tag-teal {
  background: #14b8a6 !important;
  color: #fff !important;
}
.tag-blue {
  background: #3b82f6 !important;
  color: #fff !important;
}
.tag-purple {
  background: #a855f7 !important;
  color: #fff !important;
}
.tag-pink {
  background: #ec4899 !important;
  color: #fff !important;
}
.tag-black {
  background: #18181b !important;
  color: #fff !important;
}
.price {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
:deep(.p-inputnumber) {
  width: 100%;
  min-width: 0;
}
:deep(.qty-input) {
  width: 100%;
  min-width: 0;
  text-align: right;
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
.portfolio-pie {
  padding-top: 0.4em;
}
.portfolio-pie__chart {
  height: 40rem;
  max-width: 56rem;
  margin: 0 auto;
}
.portfolio-pie__canvas {
  width: 100%;
  height: 100%;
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

/* Вертикальный разделитель перед колонкой «Цена» */
.ticker-table .price-col {
  border-left: 1px solid var(--p-content-border-color);
}

/* Кнопки добавления тега и удаления тикера — только при наведении на строку (видны и при фокусе — для клавиатуры) */
.ticker-table .p-datatable-tbody > tr .tag-add,
.ticker-table .p-datatable-tbody > tr .row-delete {
  opacity: 0;
  transition: opacity 0.15s;
}
.ticker-table .p-datatable-tbody > tr:hover .tag-add,
.ticker-table .p-datatable-tbody > tr:hover .row-delete,
.ticker-table .p-datatable-tbody > tr:focus-within .tag-add,
.ticker-table .p-datatable-tbody > tr:focus-within .row-delete {
  opacity: 1;
}
</style>
