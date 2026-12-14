import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import type { Card, CardtraderOffers } from '../api.ts'

export const API = '/api'

export const solRing: Card = {
  name: 'Sol Ring',
  type_line: 'Artifact',
  image_url: 'https://cards.scryfall.io/normal/sol-ring.jpg',
  prints: [
    {
      id: 'print-cmr',
      set_code: 'cmr',
      set_name: 'Commander Legends',
      collector_number: '472',
      released_at: '2020-11-20',
      rarity: 'uncommon',
      finishes: ['nonfoil', 'foil'],
      image_url: 'https://cards.scryfall.io/normal/sol-ring-cmr.jpg',
      thumbnail_url: 'https://cards.scryfall.io/small/sol-ring-cmr.jpg',
      cardmarket: { eur: '1.20', eur_foil: '4.50', url: 'https://www.cardmarket.com/en/Magic/Products/Search?searchString=Sol+Ring' },
    },
    {
      id: 'print-lea',
      set_code: 'lea',
      set_name: 'Limited Edition Alpha',
      collector_number: '270',
      released_at: '1993-08-05',
      rarity: 'uncommon',
      finishes: ['nonfoil'],
      image_url: null,
      thumbnail_url: null,
      cardmarket: { eur: '1500.00', eur_foil: null, url: null },
    },
  ],
}

export const cmrOffers: CardtraderOffers = {
  blueprint_id: 55,
  url: 'https://www.cardtrader.com/cards/55',
  currency: 'EUR',
  offers_count: 3,
  cheapest: { price_cents: 95, condition: 'Slightly Played', language: 'it', foil: false },
  by_condition: [
    { condition: 'Near Mint', foil: false, min_price_cents: 110, offers: 2 },
    { condition: 'Slightly Played', foil: false, min_price_cents: 95, offers: 1 },
  ],
  by_language: [
    { language: 'it', min_price_cents: 95, offers: 1 },
    { language: 'en', min_price_cents: 110, offers: 2 },
  ],
}

// The same printing filtered to English: every language stays in the list.
export const cmrOffersEnglish: CardtraderOffers = {
  ...cmrOffers,
  offers_count: 2,
  cheapest: { price_cents: 110, condition: 'Near Mint', language: 'en', foil: false },
  by_condition: [{ condition: 'Near Mint', foil: false, min_price_cents: 110, offers: 2 }],
}

export const handlers = [
  http.get(`${API}/cards/autocomplete`, ({ request }) => {
    const query = new URL(request.url).searchParams.get('q')?.toLowerCase() ?? ''
    const names = ['Sol Ring', 'Solemn Simulacrum'].filter((name) => name.toLowerCase().startsWith(query))
    return HttpResponse.json({ data: names })
  }),
  http.get(`${API}/cards`, () => HttpResponse.json({ data: solRing })),
  http.get(`${API}/prints/print-cmr/cardtrader`, ({ request }) =>
    HttpResponse.json({
      data: new URL(request.url).searchParams.get('language') === 'en' ? cmrOffersEnglish : cmrOffers,
    }),
  ),
  // The printings table asks only for the cheapest offer.
  http.get(`${API}/prints/print-cmr/cardtrader/cheapest`, () =>
    HttpResponse.json({ data: { url: cmrOffers.url, currency: cmrOffers.currency, cheapest: cmrOffers.cheapest } }),
  ),
  http.get(`${API}/prints/print-lea/cardtrader/cheapest`, () => HttpResponse.json({ data: null })),
  // Not on CardTrader: an expected answer, not an error.
  http.get(`${API}/prints/print-lea/cardtrader`, () => HttpResponse.json({ data: null })),
]

export const server = setupServer(...handlers)
