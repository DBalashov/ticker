import type { PeriodKey, SymbolSuggestion, TickerData } from '@/types'
import { SymbolNotFoundError } from './errors'
import { generateMock, searchPopular } from './mock'
import { fetchYahoo, fetchYahooQuoteSnapshot, searchYahoo } from './yahoo'

export { SymbolNotFoundError } from './errors'

export const PERIODS: PeriodKey[] = ['1D', '5D', '1M', '3M', '6M', '1Y', '5Y']

const FORCE_MOCK = import.meta.env.VITE_DATA_SOURCE === 'mock'

/**
 * Возвращает данные по тикеру за период из Yahoo Finance.
 * При сбое (CORS, сеть, лимиты) откатывается на демо-данные.
 * Несуществующий тикер всегда приводит к SymbolNotFoundError.
 */
export async function fetchTicker(symbol: string, period: PeriodKey): Promise<TickerData> {
  if (!FORCE_MOCK) {
    try {
      return await fetchYahoo(symbol, period)
    } catch (e) {
      if (e instanceof SymbolNotFoundError) throw e
      console.warn(`[market] live-данные Yahoo недоступны для ${symbol}, используются демо-данные`, e)
    }
  }
  return generateMock(symbol, period)
}

/** Подсказки тикеров. При недоступности поиска используется локальный список популярных. */
export async function searchSymbols(query: string): Promise<SymbolSuggestion[]> {
  const q = query.trim()
  if (!q) return []
  if (FORCE_MOCK) return searchPopular(q)
  try {
    const suggestions = await searchYahoo(q)
    return await withQuotes(suggestions)
  } catch (e) {
    console.warn('[market] поиск тикеров недоступен, используется локальный список', e)
    return searchPopular(q)
  }
}

/** Поиск Yahoo не возвращает цену — подгружаем её отдельно для каждой подсказки. */
async function withQuotes(suggestions: SymbolSuggestion[]): Promise<SymbolSuggestion[]> {
  const snapshots = await Promise.allSettled(suggestions.map((s) => fetchYahooQuoteSnapshot(s.symbol)))
  return suggestions.map((s, i) => {
    const snapshot = snapshots[i]
    if (snapshot.status !== 'fulfilled') return s
    return { ...s, price: snapshot.value.price, currency: snapshot.value.currency, isin: s.isin ?? snapshot.value.isin }
  })
}
