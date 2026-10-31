export class SymbolNotFoundError extends Error {
  constructor(symbol: string) {
    super(`Тикер ${symbol} не найден`)
  }
}
