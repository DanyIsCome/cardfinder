import { describe, expect, it } from 'vitest'
import { formatCents, formatEuroString, pluralize } from './format.ts'

describe('format', () => {
  it('formats cents and Scryfall decimal strings', () => {
    expect(formatCents(1999, 'EUR')).toBe('€19.99')
    expect(formatEuroString('1500.00')).toBe('€1,500.00')
    expect(formatEuroString(null)).toBeNull()
  })

  it('falls back to a plain amount for an unknown currency instead of throwing', () => {
    expect(formatCents(150, 'not-a-currency')).toBe('1.50 not-a-currency')
  })

  it('uses the singular only for exactly one, following the English plural rules', () => {
    expect(pluralize(1, 'offer')).toBe('1 offer')
    expect(pluralize(0, 'offer')).toBe('0 offers')
    expect(pluralize(2, 'offer')).toBe('2 offers')
    expect(pluralize(1000, 'offer')).toBe('1,000 offers')
  })

  it('accepts an irregular plural', () => {
    expect(pluralize(3, 'printing', 'printings')).toBe('3 printings')
    expect(pluralize(2, 'copy', 'copies')).toBe('2 copies')
  })
})
