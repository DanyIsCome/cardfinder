import { describe, expect, it } from 'vitest'
import { editDistance, rankBySimilarity } from './nameSimilarity.ts'

describe('editDistance', () => {
  it('counts insertions, deletions and substitutions', () => {
    expect(editDistance('sol ring', 'sol ring')).toBe(0)
    expect(editDistance('sol ring', 'sol rings')).toBe(1)
    expect(editDistance('sol ring', 'sol rin')).toBe(1)
    expect(editDistance('sol ring', 'sol rinq')).toBe(1)
  })

  it('counts two swapped letters as one typo', () => {
    expect(editDistance('sol rnig', 'sol ring')).toBe(1)
  })
})

describe('rankBySimilarity', () => {
  it('puts the name closest to the query first, ignoring case', () => {
    expect(rankBySimilarity('Sol Rnig', ['Soliton', 'Sol Ring', 'Sold Out'])).toEqual(['Sol Ring', 'Soliton', 'Sold Out'])
  })

  it('keeps the original order between equally close names and does not mutate the input', () => {
    const names = ['Sold Out', 'Sol Grail']
    expect(rankBySimilarity('Sol', names)).toEqual(['Sold Out', 'Sol Grail'])
    expect(names).toEqual(['Sold Out', 'Sol Grail'])
  })
})
