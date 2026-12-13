import type { Print } from './api.ts'

export type SortKey = 'released' | 'eur' | 'eur_foil'
export type SortDirection = 'ascending' | 'descending'
export interface PrintSort {
  key: SortKey
  direction: SortDirection
}

// Scryfall's own order: newest printing first.
export const DEFAULT_SORT: PrintSort = { key: 'released', direction: 'descending' }

function sortValue(print: Print, key: SortKey): string | number | null {
  if (key === 'released') return print.released_at
  const price = print.cardmarket[key]
  return price === null ? null : Number(price)
}

// Returns a new list. Printings without a value always go last, whatever the direction;
// ties keep their original order (Array#sort is stable).
export function sortPrints(prints: readonly Print[], { key, direction }: PrintSort): Print[] {
  const sign = direction === 'ascending' ? 1 : -1
  return [...prints].sort((a, b) => {
    const left = sortValue(a, key)
    const right = sortValue(b, key)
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

export type PriceKey = Exclude<SortKey, 'released'>
export type LowestPrices = Record<PriceKey, number | null>

// Lowest Cardmarket reference price of each column (null when no printing has one).
export function lowestPrices(prints: readonly Print[]): LowestPrices {
  const lowest = (key: PriceKey) => {
    const prices = prints.flatMap((print) => (print.cardmarket[key] === null ? [] : [Number(print.cardmarket[key])]))
    return prices.length ? Math.min(...prices) : null
  }
  return { eur: lowest('eur'), eur_foil: lowest('eur_foil') }
}

// Ties all count as lowest: two printings at the same price are equally cheap.
export function isLowestPrice(print: Print, key: PriceKey, lowest: LowestPrices): boolean {
  const price = print.cardmarket[key]
  return price !== null && Number(price) === lowest[key]
}
