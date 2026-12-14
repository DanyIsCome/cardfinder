# CardFinder

I built this app to have an easy way to compare Magic card prices here in Europe.

Search a Magic: The Gathering card, pick a printing, and compare live CardTrader offers with the daily
Cardmarket reference price, with links to buy on both. Rails API backend, React frontend.

<p align="center">
  <img src="docs/screenshots/sol-ring-desktop.png" alt="Sol Ring on desktop, opened on its cheapest printing: the card image, the Cardmarket reference price and live CardTrader offers side by side" width="72%">
  <img src="docs/screenshots/sol-ring-mobile.png" alt="Sol Ring on a phone: a small card image next to the name, with the prices on the first screen" width="24%">
</p>

## Highlights

- **Exact printing match.** CardTrader blueprints carry the Scryfall id of their printing, so offers
  belong to the exact printing, not just to the card name. Blueprints without one are matched by
  their Cardmarket id, then by collector number and name.
- **The token stays on the server.** The Rails API is the only gateway to both upstream APIs. The
  browser never sees the personal CardTrader token.
- **Light on CardTrader's API.** CardTrader allows 1 offers request per second. Opening a card starts a
  quick check of the 20 printings most likely to be cheapest (lowest reference price first): at most
  20 automatic requests per card, one per second, about 20 seconds. The server keeps each answer for an
  hour, so later visits cost no CardTrader requests. Every other printing loads only on request.
- **Best price first.** The page opens on the cheapest printing on Cardmarket. A summary above the
  printings links the cheapest printing of each source.
- **No test calls a real API**, and CI runs every check on every push.

**Tech stack:** Ruby 4.0 · Rails 8.1 (API only) · Puma 8.2 · RSpec 3.13 · React 19 · TypeScript 7.0 ·
Vite 8 · TanStack Query 5 · Tailwind CSS 4 · shadcn/ui · Vitest 5 · Node 24 · Docker Compose · nginx 1.29

## Quick start

Requirements: Docker with Compose v2.24 or later.

```bash
cp .env.example .env              # optional: add your CardTrader token
docker compose up --build
```

- App: http://localhost:5173
- API: http://localhost:3000 (e.g. `/api/cards?name=Sol%20Ring`)

The CardTrader token is optional. Without it the app works, and the CardTrader panel says the source
is disabled. To enable it, create a personal token in your CardTrader account (Settings → API) and set
`CARDTRADER_API_TOKEN` in `.env`. `.env.example` describes every variable.

### Running the tests

```bash
docker compose run --rm backend bin/ci    # RSpec, RuboCop, bundler-audit, Brakeman
cd frontend && npm ci && npm test         # Vitest; also npm run lint, npm run build
```

GitHub Actions runs the same checks on every push and pull request. It also starts the whole stack with
`docker compose up`, without a CardTrader token. WebMock blocks outgoing HTTP in RSpec, and MSW fails
any unhandled request in Vitest.

## How it works

```
Browser (React) ──► Rails API ──► Scryfall   (cards, printings, Cardmarket reference prices)
                         └──────► CardTrader (expansions, blueprints, marketplace offers)
```

| Endpoint | Purpose |
| --- | --- |
| `GET /api/cards/autocomplete?q=` | Card name suggestions |
| `GET /api/cards?name=` | A card with its paper printings and Cardmarket reference prices |
| `GET /api/prints/:scryfall_id/cardtrader?language=it` | CardTrader offers for one printing, summarized; `language` is optional |
| `GET /api/prints/:scryfall_id/cardtrader/cheapest` | Only the cheapest CardTrader offer, cached for an hour |

Errors share one shape, `{ "error": { "code": "...", "message": "..." } }`. A printing that is not on
CardTrader is not an error: the offers endpoint returns `{ "data": null }`.

To find the offers for a printing, the backend:

1. finds the Magic expansions whose code ends with the Scryfall set code. CardTrader files commander
   decks, collector extras and promos under sibling codes (`dcmr`, `ccmr`, `pcmr`);
2. downloads their blueprints one expansion at a time and looks the printing up by `scryfall_id`. Some
   blueprints have `scryfall_id: null` (Arcane Signet, Commander Masters #367, is one), so it then tries
   the Scryfall `cardmarket_id` against the blueprints' `card_market_ids`, and last the collector number
   with the card name. Each key is tried in every candidate expansion before the next, weaker one;
3. requests the marketplace listings for that blueprint and condenses them into minimum prices per
   condition, finish and language. Sellers on vacation and graded copies are left out.

Caching, rate limits and the other design choices are explained in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Known limitations

- **The automatic quick check covers 20 printings.** It starts when a card opens and picks the 20 with
  the lowest reference price. The cheapest CardTrader offer is usually among them, but not always. The
  summary says how many printings were checked, and "All N printings" loads the rest on request: about
  two and a half minutes for Sol Ring's 143. Each visitor opening a new card spends up to 20 requests,
  about 20 seconds of the shared one-per-second throttle.
- **The first load is slower.** The first visit to an expansion downloads its catalog, which can take
  up to 30 seconds; the CardTrader panel says so after a few seconds of waiting. Each open page
  runs its own queue, so several users share the same server throttle.
- **The default printing uses the daily reference price.** The cheapest printing on Cardmarket may not
  be the cheapest on CardTrader.
- **Expansion matching relies on set codes.** A printing that CardTrader files under an unrelated code
  shows "Not found on CardTrader" even if it is sold there. For example, Arcane Signet from Foundations
  Commander (`fdc` #1) sits in CardTrader's `fdns` (Foundations: Starter Collection).
- **Reference prices are shown as Scryfall publishes them; occasional outliers happen.** For example,
  Counterspell from Secret Lair (#7120) has had a Cardmarket reference of €0.02 while its CardTrader
  offers started above €20, so the page opened on that printing and "Best price" showed €0.02. The app
  does not filter these values.
- **Cache and throttle are per process.** Correct for a single process. Several Puma workers or hosts
  would need a shared store such as Redis or Solid Cache.
- **Printings are capped at the first Scryfall page** (175). This only affects basic lands.
- **The CardTrader currency** depends on the account that owns the token.
- The Cardmarket link opens Scryfall's product or search page, not a specific offer.

## Next steps

- A shared cache, a distributed throttle and a background job that preloads CardTrader prices, so the
  full column is ready on the first visit.
- A lookup table for CardTrader expansions whose codes differ from Scryfall's.
- Condition and foil filters, and sorting offers by seller country to account for shipping.
- Contract tests recorded with VCR.
- A Playwright end-to-end test of the main flow in CI.
- TCGplayer prices in USD, which Scryfall already provides.
- Affiliate links, with offers always ranked by price and never by commission.

## Legal

Card data, images and Cardmarket reference prices from Scryfall. Offers from the CardTrader API. Not
affiliated with Scryfall, Cardmarket or CardTrader.

CardFinder is unofficial Fan Content permitted under the
[Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy). Not approved/endorsed by
Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.

Copyright (c) 2026 Matteo Danieli. All rights reserved. See [LICENSE](LICENSE).
