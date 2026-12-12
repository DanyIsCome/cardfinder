import { describe, expect, it } from 'vitest'
import type { Print } from './api.ts'
import { cheapestPrint, DEFAULT_SORT, nextSort, sortPrints } from './printSort.ts'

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

describe('sortPrints', () => {
  it('sorts by Cardmarket reference price, cheapest first, numerically', () => {
    expect(ids(sortPrints(prints, { key: 'eur', direction: 'ascending' }))).toEqual(['mid', 'twin', 'old', 'new'])
  })

  it('keeps printings without a price at the bottom in both directions', () => {
    expect(ids(sortPrints(prints, { key: 'eur', direction: 'descending' }))).toEqual(['old', 'mid', 'twin', 'new'])
    expect(ids(sortPrints(prints, { key: 'eur_foil', direction: 'ascending' }))).toEqual(['old', 'new', 'mid', 'twin'])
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

describe('cheapestPrint', () => {
  it('picks the lowest non-foil reference price', () => {
    expect(cheapestPrint(prints)).toEqual({ print: prints[1], key: 'eur' })
  })

  it('falls back to foil prices when no printing has a non-foil price', () => {
    const foilOnly = [print('a', '2024-01-01', null, '5.00'), print('b', '2020-01-01', null, '3.00')]
    expect(cheapestPrint(foilOnly)).toEqual({ print: foilOnly[1], key: 'eur_foil' })
  })

  it('returns null when no printing has a price', () => {
    expect(cheapestPrint([print('a', '2024-01-01', null)])).toBeNull()
  })
})
