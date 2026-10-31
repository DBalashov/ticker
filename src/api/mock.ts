import type { PeriodKey, PricePoint, SymbolSuggestion, TickerData } from '@/types'

const MOCK_POINTS: Record<PeriodKey, { count: number; stepMs: number }> = {
  '1D': { count: 78, stepMs: 5 * 60_000 },
  '5D': { count: 65, stepMs: 30 * 60_000 },
  '1M': { count: 22, stepMs: 86_400_000 },
  '3M': { count: 63, stepMs: 86_400_000 },
  '6M': { count: 126, stepMs: 86_400_000 },
  '1Y': { count: 252, stepMs: 86_400_000 },
  '5Y': { count: 260, stepMs: 7 * 86_400_000 },
}

function hash(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Детерминированный ГСЧ (mulberry32) */
function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Детерминированная «текущая» цена тикера: 20 … 500, зависит только от символа */
function basePrice(symbol: string): number {
  return 20 + (hash(symbol) % 48000) / 100
}

export function generateMock(symbol: string, period: PeriodKey): TickerData {
  const { count, stepMs } = MOCK_POINTS[period]
  const base = basePrice(symbol)
  const rand = rng(hash(symbol + period))
  const volatility = period === '1D' || period === '5D' ? 0.003 : period === '5Y' ? 0.03 : 0.012

  // Идём назад от «текущей» цены, чтобы она совпадала для всех периодов
  const now = Date.now()
  const points: PricePoint[] = [{ t: now, c: base }]
  for (let i = 1; i < count; i++) {
    const prev = points[0].c
    points.unshift({ t: now - i * stepMs, c: Math.max(1, prev / (1 + (rand() - 0.5) * 2 * volatility)) })
  }
  const round = (n: number) => Math.round(n * 100) / 100
  points.forEach((p) => (p.c = round(p.c)))

  return {
    symbol,
    name: symbol,
    currency: 'USD',
    price: points[points.length - 1].c,
    baseline: points[0].c,
    points,
    source: 'demo',
  }
}

const POPULAR: SymbolSuggestion[] = [
  { symbol: 'AAPL', name: 'Apple Inc.' },
  { symbol: 'MSFT', name: 'Microsoft Corporation' },
  { symbol: 'GOOGL', name: 'Alphabet Inc.' },
  { symbol: 'AMZN', name: 'Amazon.com, Inc.' },
  { symbol: 'TSLA', name: 'Tesla, Inc.' },
  { symbol: 'NVDA', name: 'NVIDIA Corporation' },
  { symbol: 'META', name: 'Meta Platforms, Inc.' },
  { symbol: 'NFLX', name: 'Netflix, Inc.' },
  { symbol: 'AMD', name: 'Advanced Micro Devices, Inc.' },
  { symbol: 'INTC', name: 'Intel Corporation' },
  { symbol: 'ORCL', name: 'Oracle Corporation' },
  { symbol: 'IBM', name: 'International Business Machines' },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.' },
  { symbol: 'V', name: 'Visa Inc.' },
  { symbol: 'KO', name: 'The Coca-Cola Company' },
  { symbol: 'DIS', name: 'The Walt Disney Company' },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust' },
  { symbol: 'QQQ', name: 'Invesco QQQ Trust' },
]

/** Локальные подсказки — запасной вариант, когда поиск источника недоступен. */
export function searchPopular(query: string): SymbolSuggestion[] {
  const q = query.toLowerCase()
  return POPULAR.filter((s) => s.symbol.toLowerCase().startsWith(q) || s.name.toLowerCase().includes(q))
    .slice(0, 8)
    .map((s) => ({ ...s, price: Math.round(basePrice(s.symbol) * 100) / 100, currency: 'USD' }))
}
