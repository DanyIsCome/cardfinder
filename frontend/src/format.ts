export function formatCents(cents: number, currency: string | null): string {
  return formatAmount(cents / 100, currency ?? 'EUR')
}

// Scryfall publishes prices as decimal strings, e.g. "1.23".
export function formatEuroString(value: string | null): string | null {
  return value === null ? null : formatAmount(Number(value), 'EUR')
}

function formatAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(amount)
  } catch {
    // Unknown currency code from upstream: show the plain amount rather than crash the page.
    return `${amount.toFixed(2)} ${currency}`
  }
}
