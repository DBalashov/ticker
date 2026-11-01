<script setup lang="ts">
import { computed, ref } from 'vue'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'
import Button from 'primevue/button'
import InputNumber from 'primevue/inputnumber'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import Tag from 'primevue/tag'
import TickerTable from '@/components/TickerTable.vue'
import { PERIODS, searchSymbols } from '@/api/marketData'
import { useDarkMode } from '@/composables/useDarkMode'
import { useWatchlist } from '@/composables/useWatchlist'
import type { SymbolSuggestion } from '@/types'

const {
  period,
  list,
  tags,
  quantities,
  eurRate,
  isDemo,
  isLoading,
  add,
  remove,
  addTag,
  removeTag,
  setQuantity,
  refresh,
} = useWatchlist()
const { isDark, toggle } = useDarkMode()

const periodOptions = PERIODS
const input = ref<string | SymbolSuggestion>('')
const suggestions = ref<SymbolSuggestion[]>([])
const adding = ref(false)
const error = ref<string | null>(null)
/** Колонку ISIN показываем, только если источник данных её вернул хотя бы для одной подсказки */
const hasIsin = computed(() => suggestions.value.some((s) => s.isin))

let searchSeq = 0
async function onComplete(e: AutoCompleteCompleteEvent) {
  const seq = ++searchSeq
  const result = await searchSymbols(e.query)
  if (seq === searchSeq) suggestions.value = result
}

const price = (value: number | undefined, currency: string | undefined) => {
  if (value == null) return ''
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency ?? 'USD' }).format(value)
  } catch {
    return value.toFixed(2)
  }
}

async function addSymbol(symbol: string) {
  adding.value = true
  error.value = await add(symbol)
  adding.value = false
  if (!error.value) input.value = ''
}

function onSubmit() {
  const symbol = typeof input.value === 'string' ? input.value : input.value.symbol
  if (symbol.trim()) void addSymbol(symbol)
}
</script>

<template>
  <main class="app">
    <header class="app__header">
      <h1>Ticker</h1>
      <Tag
        v-if="isDemo"
        value="Демо-данные"
        severity="warn"
        title="Live-котировки недоступны, показаны сгенерированные данные"
      />

      <form class="add" @submit.prevent="onSubmit">
        <AutoComplete
          v-model="input"
          :suggestions="suggestions"
          option-label="symbol"
          placeholder="Тикер или название, например AAPL"
          input-class="add__input"
          class="add__autocomplete"
          :min-length="1"
          aria-label="Тикер"
          @complete="onComplete"
          @item-select="addSymbol($event.value.symbol)"
        >
          <template #option="{ option }: { option: SymbolSuggestion }">
            <div class="suggestion">
              <span class="suggestion__symbol">{{ option.symbol }}</span>
              <span class="suggestion__name">
                {{ option.name }}
                <span v-if="option.exchange" class="suggestion__exch">{{ option.exchange }}</span>
              </span>
              <span class="suggestion__price">{{ price(option.price, option.currency) }}</span>
              <span v-if="hasIsin" class="suggestion__isin">{{ option.isin }}</span>
            </div>
          </template>
        </AutoComplete>
        <Button type="submit" icon="pi pi-plus" label="Добавить" :loading="adding" />
      </form>
      <span class="spacer" />
      <InputNumber
        v-model="eurRate"
        class="rate-input"
        input-class="rate-input-field"
        mode="decimal"
        :min-fraction-digits="0"
        :max-fraction-digits="6"
        placeholder="€/$"
        aria-label="Курс евро к доллару"
      />
      <div class="period">
        <SelectButton v-model="period" :options="periodOptions" :allow-empty="false" aria-label="Период" />
      </div>

      <Button
        class="header-action"
        icon="pi pi-refresh"
        severity="secondary"
        text
        rounded
        :loading="isLoading"
        aria-label="Обновить"
        @click="refresh()"
      />
      <Button
        class="header-action"
        :icon="isDark ? 'pi pi-sun' : 'pi pi-moon'"
        severity="secondary"
        text
        rounded
        aria-label="Переключить тему"
        @click="toggle"
      />
    </header>

    <Message v-if="error" severity="error" closable class="mb" @close="error = null">{{ error }}</Message>

    <TickerTable
      :rows="list"
      :period="period"
      :tags="tags"
      :quantities="quantities"
      :eur-rate="eurRate"
      @remove="remove"
      @add-tag="addTag"
      @remove-tag="removeTag"
      @set-quantity="setQuantity"
    />
  </main>
</template>

<style scoped>
.app {
  padding: 1rem;
}
.app__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1rem;
}
.app__header h1 {
  margin: 0;
  font-size: 1.5rem;
}
.spacer {
  flex: 1;
}
.add {
  display: flex;
  gap: 0.5rem;
  flex: 1 1 18rem;
  max-width: 26rem;
}
.add__autocomplete {
  flex: 1;
  min-width: 0;
}
.add :deep(.add__input) {
  width: 100%;
  text-transform: uppercase;
}
.add :deep(.add__input::placeholder) {
  text-transform: none;
}
.suggestion {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
  width: 100%;
  min-width: 0;
}
.suggestion__symbol {
  font-weight: 700;
  min-width: 4rem;
}
.suggestion__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--p-text-muted-color);
}
.suggestion__exch {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}
.suggestion__price {
  flex-shrink: 0;
  min-width: 4rem;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.suggestion__isin {
  flex-shrink: 0;
  min-width: 7rem;
  text-align: right;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  color: var(--p-text-muted-color);
}
:deep(.rate-input) {
  width: 9.6em;
  min-width: 0;
}
:deep(.rate-input-field) {
  width: 100%;
  min-width: 0;
}
.period {
  max-width: 100%;
  overflow-x: auto;
}
.mb {
  margin-bottom: 1rem;
}

@media (max-width: 767px) {
  .app {
    padding: 0.75rem;
  }
  .app__header h1 {
    order: 1;
  }
  .spacer {
    order: 2;
  }
  .header-action {
    order: 3;
  }
  .add {
    order: 4;
    flex: 1 1 100%;
    max-width: none;
  }
  .rate-input {
    order: 5;
  }
  .period {
    order: 6;
    flex: 1 1 100%;
  }
  .period :deep(.p-selectbutton) {
    display: flex;
  }
  .period :deep(.p-togglebutton) {
    flex: 1;
    padding-inline: 0.4rem;
  }
}
</style>
