# CardFinder

A small price comparison tool for Magic: The Gathering singles. Search a card, pick a printing, and see
**live CardTrader offers** next to the **daily Cardmarket reference price**, with links to buy on both.

Built with a Rails API backend and a React frontend.

<p align="center">
  <img src="docs/screenshots/sol-ring-desktop.png" alt="Sol Ring on desktop: the card image, the Cardmarket reference price and live CardTrader offers side by side" width="72%">
  <img src="docs/screenshots/sol-ring-mobile.png" alt="Sol Ring on a phone: a small card image next to the name, with the prices on the first screen" width="24%">
</p>

## Highlights

- **Scryfall and CardTrader linked by `scryfall_id`.** Every CardTrader blueprint carries the Scryfall id
  of its printing, so offers match the exact printing, not just the card name.
  See [How it works](#how-it-works).
- **The CardTrader token never reaches the browser.** The Rails API is the only gateway to both
  upstream APIs. See [Backend](#backend).
- **Caching and rate limits by design.** Cache lifetimes follow how fast each source changes, and a
  throttle keeps CardTrader within 1 request per second. See [Caching and rate limits](#caching-and-rate-limits).
- **A deliberate "cheapest printing" trade-off.** Printings are compared by Cardmarket reference price;
  live CardTrader offers load for the selected printing only. See [Known limitations](#known-limitations).
- **No test calls a real API, and CI runs every check** (tests, linters, security audits and a Docker
  smoke test) on each push. See [Running the tests](#running-the-tests).

**Tech stack:** Ruby 4.0 · Rails 8.1 (API only) · Puma 8.2 · RSpec 3.13 · React 19 · TypeScript 7.0 ·
Vite 8 · TanStack Query 5 · Tailwind CSS 4 · shadcn/ui · Vitest 5 · Node 24 · Docker Compose · nginx 1.29

## Contents

- [Quick start](#quick-start)
  - [Running the tests](#running-the-tests)
- [How it works](#how-it-works)
- [Architecture decisions](#architecture-decisions)
  - [Backend](#backend)
  - [Caching and rate limits](#caching-and-rate-limits)
  - [Frontend](#frontend)
  - [Docker and deployment](#docker-and-deployment)
  - [CORS](#cors)
- [Known limitations](#known-limitations)
- [With more time](#with-more-time)
- [Future ideas](#future-ideas)
- [Legal](#legal)

## Quick start

Requirements: Docker with Compose v2.24 or later.

```bash
cp .env.example .env              # optional: add your CardTrader token
docker compose up --build
```

- App: http://localhost:5173
- API: http://localhost:3000 (e.g. `/api/cards?name=Sol%20Ring`)

The CardTrader token is **optional**. Without it, everything works except the CardTrader panel, which
explains that the source is disabled. To enable it, get a personal token from your CardTrader account
(Settings → API) and set `CARDTRADER_API_TOKEN` in `.env`. `.env.example` lists every variable the app
reads, with a description of each.

### Running the tests

```bash
docker compose run --rm backend bin/ci    # RSpec, RuboCop, bundler-audit, Brakeman
cd frontend && npm ci && npm test         # Vitest (Node 24); also npm run lint, npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs the same checks on every push and pull request,
plus a smoke test that starts the whole stack with `docker compose up` and no CardTrader token.

No test talks to a real API: WebMock blocks outgoing HTTP in RSpec, and MSW fails any unhandled
request in Vitest.

## How it works

```
Browser (React) ──► Rails API ──► Scryfall   (cards, printings, Cardmarket reference prices)
                         └──────► CardTrader (expansions, blueprints, marketplace offers)
```

| Endpoint | Purpose |
| --- | --- |
| `GET /api/cards/autocomplete?q=` | Card name suggestions (Scryfall autocomplete) |
| `GET /api/cards?name=` | A card with all its paper printings and Cardmarket reference prices |
| `GET /api/prints/:scryfall_id/cardtrader?language=it` | CardTrader offers for one printing, summarized; `language` is optional |

Errors share one shape, `{ "error": { "code": "...", "message": "..." } }`, so the UI can react to
specific cases (`cardtrader_not_configured`, `not_on_cardtrader`, `rate_limited`, …).

**Linking the two worlds.** Scryfall identifies a printing by `scryfall_id` and set code. CardTrader
organizes its catalog in *expansions* and *blueprints*, and every blueprint carries the `scryfall_id`
of the printing it represents. To find the offers for a printing, the backend:

1. finds the Magic expansions (`game_id = 1`) whose code ends with the Scryfall set code: CardTrader
   files commander decks, collector extras and promos under sibling codes (`dcmr`, `ccmr`, `pcmr`),
2. downloads their blueprints, one expansion at a time, and builds a `scryfall_id → blueprint_id`
   map, stopping at the first match,
3. requests `/marketplace/products?blueprint_id=…` and condenses the listings into minimum prices per
   condition/finish and per language (sellers on vacation and graded copies are excluded).
   With `language`, the cheapest offer and the condition table cover that language only, while the
   language list keeps every language. Listings are cached for 10 minutes, so switching language
   does not call CardTrader again.

## Architecture decisions

### Backend

**Two price sources, two different meanings.** CardTrader prices are real listings you can buy now.
The Cardmarket figure is a reference price published once a day and redistributed by Scryfall:
Cardmarket does not grant API access, and the project deliberately does not scrape it. The UI labels
the two panels "Live offers" and "Daily reference price" and explains the difference in words, so
users never compare them as if they were the same thing.

**Backend as the only gateway.** The browser never calls CardTrader or Scryfall directly. This keeps
the personal CardTrader token on the server (read from the environment, never logged or returned, never
in the repository), and lets one place handle caching and rate limits for every user.

**Plain Ruby services instead of gems.** HTTP goes through `Net::HTTP` (stdlib) in a 40-line
`HttpJson` helper that maps failures to exceptions. `ScryfallClient`, `CardtraderClient` and
`OfferSummary` are plain objects, easy to read and to test. No database: nothing is persisted, so
Active Record is not loaded.

### Caching and rate limits

**Caching by how fast data changes** (`Rails.cache`, memory store):

| Data | TTL | Why |
| --- | --- | --- |
| Scryfall cards and prices | 6 h | Scryfall refreshes prices once a day |
| CardTrader expansions and blueprints | 24 h | Catalog data, rarely changes |
| CardTrader offers | 10 min | Real offers move, but `/marketplace/products` allows 1 request/second |

Only the `scryfall_id → blueprint_id` map is cached for blueprints, not the full objects, to keep
large expansions small in memory.

**Rate limits.** A small `Throttle` spaces upstream calls: one every 1.1 s for CardTrader products
(the limit is 1 per second, plus a margin for jitter) and 10 per second for Scryfall. Each request
reserves the next free slot and sleeps outside the lock. A request that would wait more than 5 seconds
is refused with a `503` instead of tying up a server thread, and so is an upstream `429`. The UI then
offers a retry button.

**Offers are loaded per printing, on demand.** A card such as Sol Ring has over 140 printings. Loading
CardTrader offers for all of them would take minutes at 1 request/second. The printings table shows
the free Scryfall data, and CardTrader offers are fetched only for the printing the user selects.

This is a deliberate trade-off for the main question, "where is this card cheapest?". The table can
be sorted by Cardmarket reference price (non-foil or foil; printings without a price always go last),
and a "Cheapest printing" shortcut selects the lowest one. Both use Scryfall prices, which arrive with
the card in a single request, so they are instant and cost no CardTrader quota. The cheapest *live*
offer across every printing would need one CardTrader request per printing: about two and a half
minutes for Sol Ring, repeated whenever the 10-minute cache expires. So the comparison across
printings uses the daily reference price, and live CardTrader prices stay one click away for the
printing you pick.

### Frontend

React 19 with TypeScript on Vite. The React Compiler is enabled, so components carry no
manual `useMemo`/`useCallback`. TanStack Query handles server state (caching, request cancellation,
retries), so no Redux or other global store is needed. Retries are selective: network and 5xx errors
are retried, while a 404 or a missing token is not. The selected card lives in the URL
(`?card=Sol+Ring`), so links can be shared and back/forward work, without adding a router for a single
page. The search box follows the WAI-ARIA combobox pattern (keyboard navigation, `aria-activedescendant`).
UI components (buttons, cards, tables, badges, alerts, skeletons) come from shadcn/ui: they are
copied into `src/components/ui/` and themed with the CardFinder "ink & paper" palette, so they are plain project code
built on Tailwind and Radix rather than a closed dependency. The search box is the exception: shadcn's
Combobox is built for picking a value from a list, while CardFinder needs free-text search with
suggestions, so it stays a custom WAI-ARIA combobox styled with the same tokens.
Styling is Tailwind CSS v4, with the Outfit font bundled through Fontsource (no request to Google
Fonts). The home page is a full-screen hero that shrinks into the header when a card is opened. The
animation uses the browser's View Transitions API, so there is no animation library and no layout
measuring in JavaScript; browsers without it switch instantly, and `prefers-reduced-motion` disables it.

### Docker and deployment

**One origin for the browser.** The frontend calls relative paths (`/api/...`). In development the
Vite dev server proxies `/api` to Rails (`server.proxy` in `vite.config.ts`, target `API_PROXY_TARGET`);
in production nginx does the same. The browser therefore never makes a cross-origin request, and
`localhost` versus `127.0.0.1` no longer matters.

**Docker.** `docker compose up` builds both images and starts the frontend once the backend
healthcheck passes. Ports are published on `127.0.0.1` only, so nobody else on the network can spend
the CardTrader rate limit tied to your token. The images copy the source instead of mounting it, so the
setup works wherever the repository is cloned. This stack runs both services in development mode.

**Production-like stack.** `compose.prod.yaml` builds the frontend into static files served by nginx
(`frontend/Dockerfile.prod`, `frontend/nginx.conf`), which also forwards `/api` to Rails running with
`RAILS_ENV=production`. Only nginx is published (http://localhost:8080); Rails is reachable through it
alone. It needs `SECRET_KEY_BASE` in `.env` (see `.env.example`):

```bash
docker compose -f compose.prod.yaml up --build
```

It is a production *configuration*, not a deployment: there is no TLS, and the backend reuses the
development image (it still contains the build tools that `bin/ci` needs).

### CORS

**CORS only for a split deployment.** By default the page and the API share one origin in both
stacks, so the browser applies no CORS check and the API sends no CORS headers: no other website can
read the API from a visitor's browser. This stays true even with the backend on its own domain, as
long as the browser goes through the proxy: only `proxy_pass` in `frontend/nginx.conf` changes.

When the frontend and the API are published on different URLs that the browser calls directly (say
`https://cardfinder.com` and `https://be.cardfinder.com`), CORS is switched on by configuration, not
code:

- `FRONTEND_ORIGIN=https://cardfinder.com` on the backend: `rack-cors` then allows exactly these
  origins (comma-separated), GET only, on `/api/*` only (`config/initializers/cors.rb`);
- `VITE_API_URL=https://be.cardfinder.com` when building the frontend, so it calls that URL instead
  of the relative `/api`. It is fixed at build time: changing it means rebuilding the frontend.

Both are empty by default (`.env.example`). Specs cover both modes: no CORS headers without
`FRONTEND_ORIGIN`, and with it only the listed origins on API paths.

## Known limitations

- **Expansion matching relies on set codes.** CardTrader splits some Scryfall sets into several
  expansions sharing the set code as a suffix (`cmr`, `dcmr` for commander decks, `ccmr` for
  collectors, `pcmr` for promos). The backend checks all of them, exact match first. A printing filed
  under an unrelated code shows "not listed on CardTrader" even if it is sold there.
- **CardTrader currency** depends on the account that owns the token. It is shown as returned.
- **Cache and throttle are per process.** Correct for this single-process setup. With several Puma
  workers or hosts, both would need a shared store (Redis or Solid Cache).
- **Printings are capped at the first Scryfall page** (175), which only affects basic lands.
- The Cardmarket link goes to the product or search page provided by Scryfall, not to a specific
  offer.
- **"Cheapest printing" uses the Cardmarket reference price from Scryfall, not CardTrader offers.**
  Asking CardTrader for the offers of every printing (Sol Ring has 143) would take well over two
  minutes at its limit of 1 request per second. So the printing that is cheapest on Cardmarket may not
  be the cheapest on CardTrader: live CardTrader prices are shown only for the selected printing.

## With more time

- A shared cache (Redis or Solid Cache) and a distributed throttle, plus background jobs that
  pre-warm the CardTrader catalog instead of loading it on first request.
- A lookup table for CardTrader expansions whose codes differ from Scryfall's, built from
  `card_market_ids` or from name matching.
- Condition and foil filters in the UI, and sorting offers by seller country to account for
  shipping costs.
- Contract tests recorded with VCR against a sandbox token, to catch upstream schema changes that
  hand-written fixtures cannot.
- A Playwright end-to-end test of the main flow in CI, against the stubbed backend.
- Per-key locking on cache fills, so concurrent requests for the same cold expansion download it once.
- CardTrader minimum prices for every printing, loaded in the background: a job queue fetches the
  offers expansion by expansion at no more than 1 request per second, stores the cheapest offer per
  printing in the shared cache, and the table fills them in as they arrive. "Cheapest printing" could
  then compare live CardTrader prices instead of the Cardmarket reference.

## Future ideas

- **More price sources.** Scryfall already provides TCGplayer prices in USD next to the Cardmarket
  ones, so a TCGplayer column needs no new integration, only a currency label that keeps USD and EUR
  apart.
- **Monetization through affiliate links**, keeping the price ranking independent from commissions:
  offers are always ordered by price, never by the affiliate rate of the marketplace.

## Legal

Card data, images and Cardmarket reference prices from Scryfall; offers from the CardTrader API.
Not affiliated with Scryfall, Cardmarket or CardTrader.

CardFinder is unofficial Fan Content permitted under the
[Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy). Not approved/endorsed by
Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.

Copyright (c) 2026 Matteo Danieli. All rights reserved. See [LICENSE](LICENSE).
