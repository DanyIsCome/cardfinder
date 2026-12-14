# Architecture decisions

The reasoning behind CardFinder's main choices. For setup and an overview, see the [README](../README.md).
Each commit message also explains why its change was made: `git log` gives the full history.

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

For blueprints, only three lookup maps are cached per expansion, which keeps large expansions small in
memory: `scryfall_id`, Cardmarket id, and collector number with name, each to `blueprint_id`. Most
blueprints carry a `scryfall_id`, but not all: in Commander Masters, 16 of 451 cards have
`scryfall_id: null` (Arcane Signet #367 among them), while every one has its Cardmarket id and
collector number. The lookup tries the keys from the most to the least exact, each one across all
candidate expansions, so a weaker key never wins over an exact match in a sibling expansion. The name
check uses the front face, because CardTrader names double-faced cards by their front face only. Collector numbers
are compared without leading zeros, because CardTrader pads some sets ("001" for Scryfall's "1").

**"Not found", not "not listed".** When no key matches, the panel and the table cell say "Not found on
CardTrader". The match can miss a printing that CardTrader does sell (an unrelated expansion code, for
example), so the app does not claim it is absent. There is no link to CardTrader's site search: its
`manasearch_results?q=` page shows "No results found" to a visitor who is not logged in.

**The first catalog download is announced.** The first request for an expansion downloads its blueprint
export, several MB, which can take up to 30 seconds. After 3 seconds of waiting, the CardTrader panel
replaces its skeleton text with "Loading the CardTrader catalog for this set: the first time can take
up to 30 seconds." A quick answer never shows it.

A small `Throttle` spaces upstream calls: one every 1.1 s for CardTrader offers, which leaves a margin
for jitter, and 10 per second for Scryfall. Each request reserves the next free slot and sleeps outside
the lock. A request that would wait more than 5 seconds gets a `503` instead of tying up a server
thread. An upstream `429` gets the same answer. The UI then offers a retry.

**The quick check starts by itself; every printing loads only on request.** Sol Ring has 143
printings. Asking for all of them on every page view would keep CardTrader's API busy for over two
minutes per visitor. So opening a card loads the selected printing's offers through its price panel and
starts the quick check: the 20 printings with the lowest Cardmarket reference price, because the
cheapest CardTrader offer is usually among them. That is at most 20 automatic requests per card, one per
second (about 20 seconds), and the server keeps each answer for an hour, so later visits cost no
CardTrader requests. Until December 2026 it waited for a click. "All N printings" stays a button, and so does "Quick check" after
a Stop. While the queue runs, the progress, a Stop button and a line explaining the quick check stay
visible; the summary says how many printings were checked. No text of the CardTrader loader names
Cardmarket: the reference price only decides the order of the questions, and naming it there made users
think the prices came from Cardmarket.

The queue asks for one printing at a time, so the throttle never has to refuse a request. The selected
printing's panel uses its own request and never waits behind the queue. The selected printing is
usually first in the queue too, since the page opens on the cheapest one: the queue then reuses the
panel's offers, or joins its request still in flight (`fetchQuery` on the panel's key), instead of
asking twice. A permanent error on the panel (no token) stops the queue before it sends anything.
Opening another card unmounts the queue's queries, which aborts the printings still waiting.

The table asks a lighter endpoint, `/api/prints/:scryfall_id/cardtrader/cheapest`, which returns only
the cheapest offer and keeps it for an hour. Reopening a card within the hour fills the column without
calling CardTrader. The panel keeps the full offers with the 10-minute cache.

**The default printing and the best price use Cardmarket.** The page opens on the printing with the
lowest Cardmarket reference price, because that price arrives with the card. CardTrader prices arrive
later, and they never change the selection under the user. The "Best price" summary adds the cheapest
CardTrader offer once the quick check is done. Until every printing is, it says how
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

## Card page

- The two price panels sit side by side from 1280px and stack below. Each panel grows with its
  content instead of scrolling inside it: a scroll inside the page scroll is awkward on touch screens.
  Side by side, the CardTrader panel has a minimum height so the page does not jump between printings.
- On phones a small card image sits next to the name, so the prices show on the first screen.
- Changing the CardTrader language keeps the current offers on screen until the new ones arrive. This
  never happens across printings, where it would show the wrong prices.
- Offer counts use `Intl.PluralRules` ("1 offer", "2 offers") rather than a `count === 1` check, so a
  translation with more plural forms would still be correct.

## Printings table

**Layout.** From 1024px the printings are a table whose set names wrap, so it never scrolls sideways.
Below 1024px each printing is a card, and a "Sort by" control replaces the sortable headers. Both use
the same sort rules (`nextSort`): a new price column starts from the cheapest, a date from the newest.
Printings without a price always go last.

**Cardmarket column.** It shows the non-foil reference price, or the foil one marked "foil" when Scryfall
has only that, as for foil-only Secret Lair drops. The fallback is per printing. Sorting, the "Lowest"
pill, the default printing and the "Best price" summary all use this same displayed value, so they never
disagree with what the user sees. As a consequence, a foil-only printing can be the cheapest.

**"Lowest" pills.** Every printing that ties for the lowest price of a column gets the pill. The
CardTrader pill follows the same rule as the CardTrader best price: it appears once the quick check is
done.

**CardTrader cell states.** Each cell shows one state: not loaded (a dash), loading (a spinner), "Not
found on CardTrader", "No offers", "Unavailable" (the request failed) or the price. Before, a dash meant three
different things. The dash and the spinner carry screen-reader text ("Not loaded", "Loading"), and the
same states appear in the mobile cards.

**Two cache keys for the same offers.** The price panel stores offers under `['cardtrader', id,
language]`, the queue under `['cardtrader-cheapest', id]`. With one shared key, a panel opened during
the queue would attach to that printing's queued request and wait its turn, possibly for minutes. The
column still reads the panel's key, so a printing already opened fills its cell and the queue does not
ask for it again.

**The queue.** It is a promise chain in the browser that runs one request at a time. Stop cancels the
waiting requests (`cancelQueries`), and the prices already loaded stay. A missing or rejected token
stops the whole queue at the first error instead of failing once per printing. Opening another card
stops the queue too, because it belongs to one card.

## Search

The search box suggests names from Scryfall autocomplete. When a card is not found, the page shows a
neutral message rather than an error, with similar names. The backend already tried Scryfall's fuzzy
search to load the card, so asking it again would fail too. The candidates come from autocomplete, on the
whole name and then on its first word. Autocomplete lists them by prefix ("Soliton" before "Sol Ring"),
so they are re-ranked by Damerau-Levenshtein distance. That distance counts two swapped letters as one
typo, which makes "Sol Rnig" closest to "Sol Ring".

## Errors and configuration

- **Not on CardTrader is not an error.** The offers endpoints answer `200 { "data": null }` rather than
  a 404. The printings table asks about many printings, and each 404 would add a red line to the
  browser console. Real failures (no token, a rejected token, a full throttle) remain errors.
- **Retries are selective.** Network errors and 5xx responses are retried twice. A 404, a missing token
  or a rejected token is not retried, because retrying cannot fix them.
- **The env template works untouched.** `cp .env.example .env` gives an empty `SECRET_KEY_BASE=`,
  which reaches Rails as `""`. Rails rejects that on every request instead of generating its
  development key, so `config/application.rb` treats an empty value as unset. Production still needs a
  real key, because `compose.prod.yaml` refuses to start without one. The template's
  `CARDTRADER_API_TOKEN` is empty too, so the panel says the source is disabled rather than reporting a
  rejected token.
- **CI follows the README.** The Docker smoke test copies `.env.example` to `.env` and runs
  `docker compose up`, exactly as the quick start does. With this step, CI would have caught the empty
  `SECRET_KEY_BASE` problem.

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
