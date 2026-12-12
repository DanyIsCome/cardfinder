export function formatCents(cents: number, currency: string | null): string {
  return formatAmount(cents / 100, currency ?? 'EUR')
}

// Scryfall publishes prices as decimal strings, e.g. "1.23".
export function formatEuroString(value: string | null): string | null {
  return value === null ? null : formatAmount(Number(value), 'EUR')
}

const englishPlurals = new Intl.PluralRules('en')
const englishNumbers = new Intl.NumberFormat('en')

// "1 offer", "2 offers": the plural rules of the UI language (English), not a count === 1
// check, so the helper stays correct if the UI is ever translated to a language with more forms.
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  const word = englishPlurals.select(count) === 'one' ? singular : plural
  return `${englishNumbers.format(count)} ${word}`
}

function formatAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(amount)
  } catch {
    // Unknown currency code from upstream: show the plain amount rather than crash the page.
    return `${amount.toFixed(2)} ${currency}`
  }
}
