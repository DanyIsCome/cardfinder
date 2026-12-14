# Architecture decisions

The reasoning behind CardFinder's main choices. For setup and an overview, see the [README](../README.md).

## Backend

**Two price sources, two meanings.** CardTrader prices are real listings you can buy now. The Cardmarket
figure is a reference price that Cardmarket publishes once a day and Scryfall redistributes. Cardmarket
offers no public API, and the project does not scrape it. The UI labels the panels "Live offers" and
"Daily reference price" and explains the difference, so users do not compare them as equals.

**The backend is the only gateway.** The browser never calls CardTrader or Scryfall. The personal
CardTrader token stays on the server: it is read from the environment and never logged, returned or
committed. Caching and rate limits live in one place for every user.

**Plain Ruby services instead of gems.** HTTP goes through `Net::HTTP` from the standard library, in a
small `HttpJson` helper that maps failures to exceptions. `ScryfallClient`, `CardtraderClient` and
`OfferSummary` are plain objects that are easy to read and test. There is no database, so Active Record
is not loaded.

## Caching and rate limits

Cache lifetimes follow how fast each source changes (`Rails.cache`, memory store):

| Data | TTL | Why |
| --- | --- | --- |
| Scryfall cards and prices | 6 h | Scryfall refreshes prices once a day |
| CardTrader expansions and blueprints | 24 h | Catalog data, rarely changes |
| CardTrader offers | 10 min | Real offers move, but `/marketplace/products` allows 1 request per second |
| Cheapest CardTrader offer per printing | 1 h | The printings table needs it for every printing; reopening a card should cost no requests |

For blueprints, only the `scryfall_id → blueprint_id` map is cached, which keeps large expansions small
in memory.

A small `Throttle` spaces upstream calls: one every 1.1 s for CardTrader offers, which leaves a margin
for jitter, and 10 per second for Scryfall. Each request reserves the next free slot and sleeps outside
the lock. A request that would wait more than 5 seconds gets a `503` instead of tying up a server
thread. An upstream `429` gets the same answer. The UI then offers a retry.

**CardTrader prices for every printing load only on request.** Sol Ring has 143 printings. Asking for
all of them on every page view would keep CardTrader's API busy for over two minutes per visitor. So
opening a card loads the offers of the selected printing only, through its price panel. The printings
table offers two buttons: the 20 printings cheapest on Cardmarket (about 20 seconds), or all of them.
The cheapest CardTrader offer is usually among those 20, and the summary says how many printings were
checked. The queue asks for one printing at a time, so the throttle never has to refuse a request. It
can be stopped. The selected printing's panel uses its own request and never waits behind the queue.
Offers the panel already loaded fill their cell without a new request.

The table asks a lighter endpoint, `/api/prints/:scryfall_id/cardtrader/cheapest`, which returns only
the cheapest offer and keeps it for an hour. Reopening a card within the hour fills the column without
calling CardTrader. The panel keeps the full offers with the 10-minute cache.

**The default printing and the best price use Cardmarket.** The page opens on the printing with the
lowest Cardmarket reference price, because that price arrives with the card. CardTrader prices arrive
later, and they never change the selection under the user. The "Best price" summary adds the cheapest
CardTrader offer once the 20 cheapest on Cardmarket are loaded. Until every printing is, it says how
many were checked, so a partial minimum is never presented as the overall one.

## Frontend

React 19 with TypeScript on Vite. The React Compiler is enabled, so components carry no manual
`useMemo` or `useCallback`. TanStack Query handles server state: caching, request cancellation and
retries. No Redux or other global store is needed. Retries are selective: network and 5xx errors are
retried, a 404 or a missing token is not.

The selected card lives in the URL (`?card=Sol+Ring`). Links can be shared and back/forward work,
without a router for a single page.

UI components come from shadcn/ui. They are copied into `src/components/ui/` and themed with the
CardFinder palette, so they are plain project code on Tailwind and Radix. The search box is the
exception. shadcn's Combobox picks a value from a list, while CardFinder needs free-text search with
suggestions. It stays a custom WAI-ARIA combobox with the same styling.

The home page hero shrinks into the header when a card opens. The animation uses the browser's View
Transitions API: no animation library and no layout measuring in JavaScript. Browsers without the API
switch instantly, and `prefers-reduced-motion` turns it off.

## Docker and deployment

**One origin for the browser.** The frontend calls relative paths (`/api/...`). In development the Vite
dev server proxies `/api` to Rails (`server.proxy` in `vite.config.ts`, target `API_PROXY_TARGET`). In
production nginx does the same. The browser never makes a cross-origin request.

**Development stack.** `docker compose up` builds both images and starts the frontend once the backend
healthcheck passes. Ports are published on `127.0.0.1` only, so nobody else on the network can spend the
rate limit tied to your token. The images copy the source instead of mounting it, so the setup works
wherever the repository is cloned.

**Production-like stack.** `compose.prod.yaml` builds the frontend into static files served by nginx
(`frontend/Dockerfile.prod`, `frontend/nginx.conf`). nginx also forwards `/api` to Rails running with
`RAILS_ENV=production`. Only nginx is published, on http://localhost:8080. The stack needs
`SECRET_KEY_BASE` in `.env` (see `.env.example`):

```bash
docker compose -f compose.prod.yaml up --build
```

It is a production configuration, not a deployment. There is no TLS, and the backend reuses the
development image, which still contains the build tools that `bin/ci` needs.

## CORS

By default the page and the API share one origin in both stacks. The browser applies no CORS check, and
the API sends no CORS headers, so no other website can read the API from a visitor's browser. This holds
even with the backend on its own domain, as long as the browser goes through the proxy. Only
`proxy_pass` in `frontend/nginx.conf` changes.

When the frontend and the API live on different URLs that the browser calls directly, for example
`https://cardfinder.com` and `https://be.cardfinder.com`, CORS is turned on by configuration:

- `FRONTEND_ORIGIN=https://cardfinder.com` on the backend. `rack-cors` then allows exactly these origins
  (comma-separated), GET only, on `/api/*` only (`config/initializers/cors.rb`).
- `VITE_API_URL=https://be.cardfinder.com` when building the frontend, which then calls that URL instead
  of the relative `/api`. The value is fixed at build time.

Both are empty by default (`.env.example`). Specs cover both modes.
