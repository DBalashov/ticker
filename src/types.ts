export type PeriodKey = '1D' | '5D' | '1M' | '3M' | '6M' | '1Y' | '5Y'

export interface PricePoint {
  /** Unix time, мс */
  t: number
  /** Цена закрытия */
  c: number
}

export interface TickerData {
  symbol: string
  name: string
  currency: string
  /** Текущая цена */
  price: number
  /** Цена на начало выбранного периода */
  baseline: number
  points: PricePoint[]
  /** live — реальные котировки, demo — сгенерированные */
  source: 'live' | 'demo'
}

export interface TickerRow {
  symbol: string
  loading: boolean
  error?: string
  data?: TickerData
}

export interface SymbolSuggestion {
  symbol: string
  name: string
  exchange?: string
}

export type TagColor = 'red' | 'orange' | 'amber' | 'green' | 'teal' | 'blue' | 'purple' | 'pink'

export interface TagItem {
  id: string
  label: string
  color: TagColor
}
