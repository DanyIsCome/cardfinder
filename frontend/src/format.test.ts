import { describe, expect, it } from 'vitest'
import { formatCents, formatEuroString } from './format.ts'

describe('format', () => {
  it('formats cents and Scryfall decimal strings', () => {
    expect(formatCents(1999, 'EUR')).toBe('€19.99')
    expect(formatEuroString('1500.00')).toBe('€1,500.00')
    expect(formatEuroString(null)).toBeNull()
  })

  it('falls back to a plain amount for an unknown currency instead of throwing', () => {
    expect(formatCents(150, 'not-a-currency')).toBe('1.50 not-a-currency')
  })
})
