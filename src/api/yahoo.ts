import type { PeriodKey, PricePoint, SymbolSuggestion, TickerData } from '@/types'
import { SymbolNotFoundError } from './errors'

const BASE = import.meta.env.VITE_YAHOO_BASE ?? '/api/yahoo'

const PERIOD_PARAMS: Record<PeriodKey, { range: string; interval: string }> = {
  '1D': { range: '1d', interval: '5m' },
  '5D': { range: '5d', interval: '30m' },
  '1M': { range: '1mo', interval: '1d' },
  '3M': { range: '3mo', interval: '1d' },
  '6M': { range: '6mo', interval: '1d' },
  '1Y': { range: '1y', interval: '1d' },
  '5Y': { range: '5y', interval: '1wk' },
}

interface YahooChartMeta {
  currency?: string
  symbol: string
  shortName?: string
  longName?: string
  regularMarketPrice?: number
  chartPreviousClose?: number
  /** Яхоо сейчас ISIN не отдаёт, но поле учитываем на случай появления */
  isin?: string
}

interface YahooChartResponse {
  chart: {
    result:
      | {
          meta: YahooChartMeta
          timestamp?: number[]
          indicators: { quote: { close: (number | null)[] }[] }
        }[]
      | null
    error: { code: string; description: string } | null
  }
}

export async function fetchYahoo(symbol: string, period: PeriodKey, signal?: AbortSignal): Promise<TickerData> {
  const { range, interval } = PERIOD_PARAMS[period]
  const url = `${BASE}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`
  const res = await fetch(url, { signal })

  if (res.status === 404) throw new SymbolNotFoundError(symbol)
  if (!res.ok) throw new Error(`Yahoo Finance: HTTP ${res.status}`)

  const json = (await res.json()) as YahooChartResponse
  if (json.chart.error?.code === 'Not Found') throw new SymbolNotFoundError(symbol)
  const result = json.chart.result?.[0]
  if (!result) throw new Error(json.chart.error?.description ?? 'Пустой ответ Yahoo Finance')

  const closes = result.indicators.quote[0]?.close ?? []
  const points: PricePoint[] = []
  ;(result.timestamp ?? []).forEach((ts, i) => {
    const c = closes[i]
    if (c != null) points.push({ t: ts * 1000, c })
  })
  if (!points.length) throw new Error('Нет данных за выбранный период')

  return {
    symbol,
    name: result.meta.shortName ?? result.meta.longName ?? symbol,
    currency: result.meta.currency ?? 'USD',
    price: result.meta.regularMarketPrice ?? points[points.length - 1].c,
    baseline: result.meta.chartPreviousClose ?? points[0].c,
    points,
    source: 'live',
    isin: result.meta.isin,
  }
}

/** Лёгкий снимок котировки (цена + ISIN, если есть) — для обогащения подсказок автодополнения. */
export async function fetchYahooQuoteSnapshot(
  symbol: string,
  signal?: AbortSignal,
): Promise<{ price?: number; currency?: string; isin?: string }> {
  const url = `${BASE}/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`Yahoo Finance: HTTP ${res.status}`)
  const json = (await res.json()) as YahooChartResponse
  const meta = json.chart.result?.[0]?.meta
  if (!meta) throw new Error(json.chart.error?.description ?? 'Пустой ответ Yahoo Finance')
  return { price: meta.regularMarketPrice, currency: meta.currency, isin: meta.isin }
}

const SUGGESTED_TYPES = new Set(['EQUITY', 'ETF', 'INDEX', 'CRYPTOCURRENCY'])

interface YahooSearchResponse {
  quotes?: {
    symbol?: string
    shortname?: string
    longname?: string
    exchDisp?: string
    quoteType?: string
    /** Поиск Yahoo сейчас ISIN не отдаёт, но поле учитываем на случай появления */
    isin?: string
  }[]
}

export async function searchYahoo(query: string, signal?: AbortSignal): Promise<SymbolSuggestion[]> {
  const url = `${BASE}/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=8&newsCount=0`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`Yahoo Finance: HTTP ${res.status}`)
  const json = (await res.json()) as YahooSearchResponse
  return (json.quotes ?? [])
    .filter((x) => x.symbol && SUGGESTED_TYPES.has(x.quoteType ?? ''))
    .map((x) => ({ symbol: x.symbol!, name: x.longname ?? x.shortname ?? x.symbol!, exchange: x.exchDisp, isin: x.isin }))
}
