# CardFinder

TODO: opening sentence.

Search a Magic: The Gathering card, pick a printing, and compare live CardTrader offers with the daily
Cardmarket reference price, with links to buy on both. Rails API backend, React frontend.

<p align="center">
  <img src="docs/screenshots/sol-ring-desktop.png" alt="Sol Ring on desktop, opened on its cheapest printing: the card image, the Cardmarket reference price and live CardTrader offers side by side" width="72%">
  <img src="docs/screenshots/sol-ring-mobile.png" alt="Sol Ring on a phone: a small card image next to the name, with the prices on the first screen" width="24%">
</p>

## Highlights

- **Exact printing match.** Every CardTrader blueprint carries the Scryfall id of its printing, so
  offers belong to the exact printing, not just to the card name.
- **The token stays on the server.** The Rails API is the only gateway to both upstream APIs. The
  browser never sees the personal CardTrader token.
- **Light on CardTrader's API.** CardTrader allows 1 offers request per second. Opening a card asks for
  one printing only. On request, the app loads the 20 printings cheapest on Cardmarket in about
  20 seconds, or all of them. Each cheapest offer is cached for an hour.
- **Best price first.** The page opens on the cheapest printing on Cardmarket. A summary above the
  printings links the cheapest printing of each source.
- **No test calls a real API.** CI runs tests, linters, security audits and a Docker smoke test on
  every push.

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
2. downloads their blueprints one expansion at a time and maps `scryfall_id` to `blueprint_id`, stopping
   at the first match;
3. requests the marketplace listings for that blueprint and condenses them into minimum prices per
   condition, finish and language. Sellers on vacation and graded copies are left out.

Caching, rate limits and the other design choices are explained in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Known limitations

- **The quick option checks 20 printings.** The cheapest CardTrader offer is usually among the 20
  printings cheapest on Cardmarket, but not always. The summary says how many printings were checked,
  and "All N printings" loads the rest: about two and a half minutes for Sol Ring's 143.
- **The first load is slower.** The first visit to an expansion downloads its catalog. Each open page
  runs its own queue, so several users share the same server throttle.
- **The default printing uses the daily reference price.** The cheapest printing on Cardmarket may not
  be the cheapest on CardTrader.
- **Expansion matching relies on set codes.** A printing that CardTrader files under an unrelated code
  shows "Not listed" even if it is sold there.
- **Cache and throttle are per process.** Correct for a single process. Several Puma workers or hosts
  would need a shared store such as Redis or Solid Cache.
- **Printings are capped at the first Scryfall page** (175). This only affects basic lands.
- **The CardTrader currency** depends on the account that owns the token.
- The Cardmarket link opens the product or search page provided by Scryfall, not a specific offer.

## Next steps

- A shared cache and a distributed throttle, with a background job that loads CardTrader minimum prices
  for all users. The full column would then be ready on the first visit.
- A lookup table for CardTrader expansions whose codes differ from Scryfall's.
- Condition and foil filters, and sorting offers by seller country to account for shipping.
- Contract tests recorded with VCR, to catch upstream schema changes.
- A Playwright end-to-end test of the main flow in CI.
- TCGplayer prices in USD. Scryfall already provides them, so only a currency label is needed to keep
  USD and EUR apart.
- Affiliate links, with offers always ranked by price and never by commission.

## Legal

Card data, images and Cardmarket reference prices from Scryfall. Offers from the CardTrader API. Not
affiliated with Scryfall, Cardmarket or CardTrader.

CardFinder is unofficial Fan Content permitted under the
[Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy). Not approved/endorsed by
Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.

Copyright (c) 2026 Matteo Danieli. All rights reserved. See [LICENSE](LICENSE).
