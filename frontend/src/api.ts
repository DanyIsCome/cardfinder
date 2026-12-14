// Types and fetchers for the CardFinder Rails API.
// The browser only talks to our backend: API tokens never reach it.
// By default paths are relative (/api/...): the page and the API share one origin. In
// development Vite proxies /api to Rails, in production nginx does (see frontend/nginx.conf).
// VITE_API_URL (build time) is only for a split deployment, e.g. https://be.cardfinder.com:
// the browser then calls that URL directly, and the backend must allow this origin via
// FRONTEND_ORIGIN (CORS).
const API_BASE_URL = import.meta.env.VITE_API_URL ?? ''

export type CardmarketReference = {
  eur: string | null
  eur_foil: string | null
  url: string | null
}

export type Print = {
  id: string
  set_code: string
  set_name: string
  collector_number: string
  released_at: string
  rarity: string
  finishes: string[]
  image_url: string | null
  thumbnail_url: string | null
  cardmarket: CardmarketReference
}

export type Card = {
  name: string
  type_line: string
  image_url: string | null
  prints: Print[]
}

export type ConditionOffer = { condition: string; foil: boolean; min_price_cents: number; offers: number }
export type LanguageOffer = { language: string; min_price_cents: number; offers: number }

export type CardtraderOffers = {
  blueprint_id: number
  url: string
  currency: string | null
  offers_count: number
  cheapest: { price_cents: number; condition: string; language: string; foil: boolean } | null
  by_condition: ConditionOffer[]
  by_language: LanguageOffer[]
}

// What the printings table needs for every printing; the server keeps it for an hour.
export type CardtraderCheapest = Pick<CardtraderOffers, 'url' | 'currency' | 'cheapest'>

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function getData<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { signal, headers: { Accept: 'application/json' } })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(0, 'network_error', 'Cannot reach the CardFinder server.')
  }
  const body: { data?: T; error?: { code?: string; message?: string } } | null = await response
    .json()
    .catch(() => null)
  if (!response.ok) {
    throw new ApiError(response.status, body?.error?.code ?? 'unknown', body?.error?.message ?? 'Unexpected server error.')
  }
  if (body?.data === undefined) {
    throw new ApiError(response.status, 'bad_response', 'Unexpected response from the CardFinder server.')
  }
  return body.data
}

export const fetchAutocomplete = (query: string, signal?: AbortSignal) =>
  getData<string[]>(`/api/cards/autocomplete?q=${encodeURIComponent(query)}`, signal)

export const fetchCard = (name: string, signal?: AbortSignal) =>
  getData<Card>(`/api/cards?name=${encodeURIComponent(name)}`, signal)

// language: a CardTrader language code ("en", "it"…), or null for every language.
// Resolves to null when the printing is not on CardTrader.
export function fetchCardtraderOffers(printId: string, language: string | null, signal?: AbortSignal) {
  const query = language ? `?language=${encodeURIComponent(language)}` : ''
  return getData<CardtraderOffers | null>(`/api/prints/${encodeURIComponent(printId)}/cardtrader${query}`, signal)
}

// CardTrader's site search, for printings the API could not match: "not found" is our matching,
// not a promise that CardTrader does not sell the card.
export function cardtraderSearchUrl(cardName: string): string {
  return `https://www.cardtrader.com/en/manasearch_results?q=${encodeURIComponent(cardName)}`
}

// Cheapest offer of one printing (every language), or null when it is not on CardTrader.
export function fetchCardtraderCheapest(printId: string, signal?: AbortSignal) {
  return getData<CardtraderCheapest | null>(`/api/prints/${encodeURIComponent(printId)}/cardtrader/cheapest`, signal)
}
