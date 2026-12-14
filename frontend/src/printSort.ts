import type { Print } from './api.ts'

export type SortKey = 'released' | 'eur' | 'cardtrader'
export type PriceKey = Exclude<SortKey, 'released'>
// Cheapest CardTrader offer per printing id, in cents: undefined while loading, null when none.
export type CardtraderPrices = Readonly<Record<string, number | null | undefined>>
export type SortDirection = 'ascending' | 'descending'
export interface PrintSort {
  key: SortKey
  direction: SortDirection
}

// Scryfall's own order: newest printing first.
export const DEFAULT_SORT: PrintSort = { key: 'released', direction: 'descending' }

// The Cardmarket reference shown for a printing: non-foil, or foil when Scryfall has only that
// (foil-only Secret Lair drops and promos). Sorting and the "Lowest" pill use this same value.
export function cardmarketPrice(print: Print): { amount: string; foil: boolean } | null {
  const { eur, eur_foil } = print.cardmarket
  if (eur !== null) return { amount: eur, foil: false }
  return eur_foil === null ? null : { amount: eur_foil, foil: true }
}

// Cardmarket: the reference price above (Scryfall). CardTrader: the cheapest live offer.
export function priceOf(print: Print, key: PriceKey, cardtrader: CardtraderPrices): number | null {
  if (key === 'cardtrader') return cardtrader[print.id] ?? null
  const price = cardmarketPrice(print)
  return price === null ? null : Number(price.amount)
}

function sortValue(print: Print, key: SortKey, cardtrader: CardtraderPrices): string | number | null {
  return key === 'released' ? print.released_at : priceOf(print, key, cardtrader)
}

// Returns a new list. Printings without a value always go last, whatever the direction;
// ties keep their original order (Array#sort is stable).
export function sortPrints(
  prints: readonly Print[],
  { key, direction }: PrintSort,
  cardtrader: CardtraderPrices = {},
): Print[] {
  const sign = direction === 'ascending' ? 1 : -1
  return [...prints].sort((a, b) => {
    const left = sortValue(a, key, cardtrader)
    const right = sortValue(b, key, cardtrader)
    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1
    if (left === right) return 0
    return left < right ? -sign : sign
  })
}

// A new column starts where it is most useful: cheapest price, newest date.
// Clicking the active column again flips it.
export function nextSort(current: PrintSort, key: SortKey): PrintSort {
  if (current.key === key) {
    return { key, direction: current.direction === 'ascending' ? 'descending' : 'ascending' }
  }
  return { key, direction: key === 'released' ? 'descending' : 'ascending' }
}

export type LowestPrices = Record<PriceKey, number | null>

// Lowest price of each column (null when no printing has one). Pass the CardTrader prices only
// once they are all loaded: a minimum over part of the printings would mark the wrong one.
export function lowestPrices(prints: readonly Print[], cardtrader: CardtraderPrices = {}): LowestPrices {
  const lowest = (key: PriceKey) => {
    const prices = prints.flatMap((print) => priceOf(print, key, cardtrader) ?? [])
    return prices.length ? Math.min(...prices) : null
  }
  return { eur: lowest('eur'), cardtrader: lowest('cardtrader') }
}

// Ties all count as lowest: two printings at the same price are equally cheap.
export function isLowestPrice(print: Print, key: PriceKey, lowest: LowestPrices, cardtrader: CardtraderPrices): boolean {
  const price = priceOf(print, key, cardtrader)
  return price !== null && price === lowest[key]
}

// The printing with the lowest price in a column, or null when none has one. Ties: the first
// in Scryfall order (the newest), since the sort is stable.
export function cheapestPrint(prints: readonly Print[], key: PriceKey, cardtrader: CardtraderPrices = {}): Print | null {
  const [first] = sortPrints(prints, { key, direction: 'ascending' }, cardtrader)
  return first && priceOf(first, key, cardtrader) !== null ? first : null
}
