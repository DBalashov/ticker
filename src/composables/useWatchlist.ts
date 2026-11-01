import { computed, ref, watch } from 'vue'
import { fetchTicker, PERIODS, SymbolNotFoundError } from '@/api/marketData'
import { TAG_COLORS } from '@/tagColors'
import type { PeriodKey, TagColor, TagItem, TickerRow } from '@/types'

const SYMBOLS_KEY = 'ticker:symbols'
const PERIOD_KEY = 'ticker:period'
const TAGS_KEY = 'ticker:tags'
const QUANTITIES_KEY = 'ticker:quantities'
const EUR_RATE_KEY = 'ticker:eurRate'
const DEFAULT_SYMBOLS = ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'TSLA', 'NVDA']
const REFRESH_MS = 60_000

function read<T>(key: string, fallback: T, valid: (v: unknown) => v is T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (valid(parsed)) return parsed
    }
  } catch {
    /* повреждённые данные / localStorage недоступен */
  }
  return fallback
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* localStorage недоступен */
  }
}

const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string')
const isPeriod = (v: unknown): v is PeriodKey => PERIODS.some((p) => p === v)

const isTagItem = (v: unknown): v is TagItem => {
  if (!v || typeof v !== 'object') return false
  const t = v as Partial<TagItem>
  return typeof t.id === 'string' && typeof t.label === 'string' && TAG_COLORS.some((c) => c.key === t.color)
}
const isTagMap = (v: unknown): v is Record<string, TagItem[]> =>
  !!v &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  Object.values(v as Record<string, unknown>).every((arr) => Array.isArray(arr) && arr.every(isTagItem))

const isQuantityMap = (v: unknown): v is Record<string, number> =>
  !!v &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  Object.values(v as Record<string, unknown>).every((n) => typeof n === 'number' && Number.isFinite(n))

const isNumberOrNull = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v))

const symbols = ref<string[]>(read(SYMBOLS_KEY, DEFAULT_SYMBOLS, isStringArray))
const period = ref<PeriodKey>(read(PERIOD_KEY, '1M', isPeriod))
const tags = ref<Record<string, TagItem[]>>(read(TAGS_KEY, {}, isTagMap))
const quantities = ref<Record<string, number>>(read(QUANTITIES_KEY, {}, isQuantityMap))
/** Курс евро за доллар (€/$) — используется для пересчёта долларовых сумм в евро */
const eurRate = ref<number | null>(read(EUR_RATE_KEY, null, isNumberOrNull))
const rows = ref<Record<string, TickerRow>>({})

/** Создаёт строку и возвращает её реактивный прокси (не сырой объект — иначе изменения не отслеживаются). */
function ensureRow(symbol: string): TickerRow {
  if (!rows.value[symbol]) rows.value[symbol] = { symbol, loading: false }
  return rows.value[symbol]
}

symbols.value.forEach(ensureRow)

/** Загружает данные по тикеру за текущий период. Устаревшие ответы (после смены периода) отбрасываются. */
async function load(symbol: string): Promise<void> {
  const requested = period.value
  const row = ensureRow(symbol)
  row.loading = true
  try {
    const data = await fetchTicker(symbol, requested)
    if (requested !== period.value) return
    row.data = data
    row.error = undefined
  } catch (e) {
    if (requested !== period.value) return
    row.error = e instanceof Error ? e.message : 'Ошибка загрузки'
  } finally {
    if (requested === period.value) row.loading = false
  }
}

function loadAll() {
  return Promise.all(symbols.value.map(load))
}

let started = false

export function useWatchlist() {
  if (!started) {
    started = true
    watch(symbols, (v) => write(SYMBOLS_KEY, v), { deep: true })
    watch(period, (v) => {
      write(PERIOD_KEY, v)
      void loadAll()
    })
    watch(tags, (v) => write(TAGS_KEY, v), { deep: true })
    watch(quantities, (v) => write(QUANTITIES_KEY, v), { deep: true })
    watch(eurRate, (v) => write(EUR_RATE_KEY, v))
    setInterval(() => {
      if (!document.hidden) void loadAll()
    }, REFRESH_MS)
    void loadAll()
  }

  const list = computed(() => symbols.value.map((s) => rows.value[s]).filter(Boolean))
  const isDemo = computed(() => list.value.some((r) => r.data?.source === 'demo'))
  const isLoading = computed(() => list.value.some((r) => r.loading))

  /** Добавляет тикер. Возвращает текст ошибки, если добавить не удалось. */
  async function add(raw: string): Promise<string | null> {
    const symbol = raw.trim().toUpperCase()
    if (!/^[A-Z0-9.\-^=]{1,15}$/.test(symbol)) return 'Некорректный тикер'
    if (symbols.value.includes(symbol)) return `${symbol} уже в списке`
    try {
      const data = await fetchTicker(symbol, period.value)
      const row = ensureRow(symbol)
      row.data = data
      row.error = undefined
      symbols.value.push(symbol)
      return null
    } catch (e) {
      delete rows.value[symbol]
      return e instanceof SymbolNotFoundError ? e.message : 'Не удалось загрузить данные'
    }
  }

  function remove(symbol: string) {
    symbols.value = symbols.value.filter((s) => s !== symbol)
    delete rows.value[symbol]
    delete tags.value[symbol]
    delete quantities.value[symbol]
  }

  /** Устанавливает количество акций по тикеру; null/undefined — очищает значение. */
  function setQuantity(symbol: string, value: number | null | undefined) {
    if (value == null || Number.isNaN(value)) {
      delete quantities.value[symbol]
      return
    }
    quantities.value[symbol] = Math.round(value * 10000) / 10000
  }

  function addTag(symbol: string, label: string, color: TagColor) {
    const trimmed = label.trim()
    if (!trimmed) return
    const list = tags.value[symbol] ?? (tags.value[symbol] = [])
    list.push({ id: crypto.randomUUID(), label: trimmed, color })
  }

  function removeTag(symbol: string, id: string) {
    const list = tags.value[symbol]
    if (!list) return
    tags.value[symbol] = list.filter((t) => t.id !== id)
  }

  return {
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
    refresh: loadAll,
  }
}
