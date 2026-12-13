import { describe, expect, it } from 'vitest'
import type { Print } from './api.ts'
import { DEFAULT_SORT, isLowestPrice, lowestPrices, nextSort, sortPrints } from './printSort.ts'

function print(id: string, released_at: string, eur: string | null, eur_foil: string | null = null): Print {
  return {
    id,
    set_code: id,
    set_name: id,
    collector_number: '1',
    released_at,
    rarity: 'common',
    finishes: ['nonfoil'],
    image_url: null,
    thumbnail_url: null,
    cardmarket: { eur, eur_foil, url: null },
  }
}

// Scryfall order: newest first.
const prints = [
  print('new', '2024-01-01', null, '9.00'),
  print('mid', '2010-01-01', '2.50'),
  print('old', '1993-01-01', '10.00', '1.00'),
  print('twin', '1990-01-01', '2.50'),
]
const ids = (list: Print[]) => list.map((p) => p.id)
// CardTrader cents per printing: 'mid' has no offers, 'twin' is still loading.
const cardtrader = { new: 300, mid: null, old: 120, twin: undefined }

describe('sortPrints', () => {
  it('sorts by Cardmarket reference price, cheapest first, numerically', () => {
    expect(ids(sortPrints(prints, { key: 'eur', direction: 'ascending' }))).toEqual(['mid', 'twin', 'old', 'new'])
  })

  it('keeps printings without a price at the bottom in both directions', () => {
    expect(ids(sortPrints(prints, { key: 'eur', direction: 'descending' }))).toEqual(['old', 'mid', 'twin', 'new'])
  })

  it('sorts by the cheapest CardTrader offer, with missing and loading prices last', () => {
    expect(ids(sortPrints(prints, { key: 'cardtrader', direction: 'ascending' }, cardtrader))).toEqual(['old', 'new', 'mid', 'twin'])
    expect(ids(sortPrints(prints, { key: 'cardtrader', direction: 'descending' }, cardtrader))).toEqual(['new', 'old', 'mid', 'twin'])
  })

  it('sorts by release date and keeps the Scryfall order for ties', () => {
    expect(ids(sortPrints(prints, DEFAULT_SORT))).toEqual(['new', 'mid', 'old', 'twin'])
    expect(ids(sortPrints(prints, { key: 'released', direction: 'ascending' }))).toEqual(['twin', 'old', 'mid', 'new'])
  })

  it('does not modify the original list', () => {
    const copy = [...prints]
    sortPrints(prints, { key: 'eur', direction: 'ascending' })
    expect(prints).toEqual(copy)
  })
})

describe('nextSort', () => {
  it('starts prices from the cheapest and dates from the newest, then flips on the same column', () => {
    expect(nextSort(DEFAULT_SORT, 'eur')).toEqual({ key: 'eur', direction: 'ascending' })
    expect(nextSort({ key: 'eur', direction: 'ascending' }, 'eur')).toEqual({ key: 'eur', direction: 'descending' })
    expect(nextSort({ key: 'eur', direction: 'ascending' }, 'released')).toEqual(DEFAULT_SORT)
  })
})

describe('lowestPrices', () => {
  it('finds the lowest price of each column, numerically', () => {
    expect(lowestPrices(prints, cardtrader)).toEqual({ eur: 2.5, cardtrader: 120 })
  })

  it('returns null for a column without prices', () => {
    expect(lowestPrices([print('a', '2024-01-01', null)])).toEqual({ eur: null, cardtrader: null })
  })
})

describe('isLowestPrice', () => {
  const lowest = lowestPrices(prints, cardtrader)
  const lowestIds = (key: 'eur' | 'cardtrader') => ids(prints.filter((p) => isLowestPrice(p, key, lowest, cardtrader)))

  it('marks every printing that ties for the lowest price', () => {
    expect(lowestIds('eur')).toEqual(['mid', 'twin'])
    expect(lowestIds('cardtrader')).toEqual(['old'])
  })

  it('never marks a printing without a price', () => {
    expect(isLowestPrice(print('a', '2024-01-01', null), 'eur', { eur: null, cardtrader: null }, {})).toBe(false)
  })
})
