import { useQuery } from '@tanstack/react-query'
import { ApiError, fetchCardtraderOffers, type CardtraderOffers, type Print } from '../api.ts'
import { formatCents, formatEuroString } from '../format.ts'

interface PrintPricesProps {
  print: Print
}

// Side-by-side comparison for one printing. The two sources are different
// kinds of price, and the UI says so explicitly.
export function PrintPrices({ print }: PrintPricesProps) {
  return (
    <section aria-label={`Prices for ${print.set_name}`} className="grid gap-4 lg:grid-cols-2">
      <CardmarketPanel print={print} />
      <CardtraderPanel printId={print.id} />
    </section>
  )
}

function Panel({ title, badge, children }: { title: string; badge: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{badge}</span>
      </div>
      {children}
    </div>
  )
}

function BuyLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-auto inline-block self-start rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
    >
      {label}
    </a>
  )
}

function CardmarketPanel({ print }: PrintPricesProps) {
  const { eur, eur_foil, url } = print.cardmarket
  return (
    <Panel title="Cardmarket" badge="Daily reference price">
      <dl className="mb-3 grid grid-cols-2 gap-2">
        <div>
          <dt className="text-xs text-slate-500">Non-foil</dt>
          <dd className="text-2xl font-semibold tabular-nums">{formatEuroString(eur) ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Foil</dt>
          <dd className="text-2xl font-semibold tabular-nums">{formatEuroString(eur_foil) ?? '—'}</dd>
        </div>
      </dl>
      <p className="mb-4 text-xs text-slate-500">
        Reference price published by Cardmarket and distributed by Scryfall, updated once a day. It is not a
        live offer: actual listings may be cheaper or more expensive.
      </p>
      {url && <BuyLink href={url} label="Search on Cardmarket" />}
    </Panel>
  )
}

function CardtraderPanel({ printId }: { printId: string }) {
  const { data, error, isPending, refetch, isRefetching } = useQuery({
    queryKey: ['cardtrader', printId],
    queryFn: ({ signal }) => fetchCardtraderOffers(printId, signal),
  })

  return (
    <Panel title="CardTrader" badge="Live offers">
      {isPending && <p role="status" className="text-slate-500">Loading CardTrader offers…</p>}
      {error && <CardtraderError error={error} onRetry={() => refetch()} isRetrying={isRefetching} />}
      {data && <CardtraderOffersView offers={data} />}
    </Panel>
  )
}

function CardtraderError({ error, onRetry, isRetrying }: { error: Error; onRetry: () => void; isRetrying: boolean }) {
  const code = error instanceof ApiError ? error.code : 'unknown'
  if (code === 'not_on_cardtrader') {
    return <p className="text-slate-600">This printing is not listed on CardTrader.</p>
  }
  if (code === 'cardtrader_not_configured') {
    return (
      <p className="text-slate-600">
        CardTrader prices are disabled because the server has no API token. Set <code>CARDTRADER_API_TOKEN</code> to
        enable them.
      </p>
    )
  }
  return (
    <div role="alert" className="space-y-2">
      <p className="text-red-800">{error.message}</p>
      <button
        type="button"
        // aria-disabled instead of disabled: keyboard focus stays on the button.
        onClick={isRetrying ? undefined : onRetry}
        aria-disabled={isRetrying}
        className="rounded-lg border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50 aria-disabled:opacity-50"
      >
        {isRetrying ? 'Retrying…' : 'Retry'}
      </button>
    </div>
  )
}

function CardtraderOffersView({ offers }: { offers: CardtraderOffers }) {
  const { cheapest, currency } = offers
  if (!cheapest) {
    return (
      <>
        <p className="mb-4 text-slate-600">No offers available right now.</p>
        <BuyLink href={offers.url} label="Open on CardTrader" />
      </>
    )
  }

  return (
    <>
      <div className="mb-3">
        <p className="text-xs text-slate-500">Cheapest offer</p>
        <p className="text-2xl font-semibold tabular-nums">{formatCents(cheapest.price_cents, currency)}</p>
        <p className="text-xs text-slate-500">
          {cheapest.condition} · {cheapest.language.toUpperCase()}
          {cheapest.foil ? ' · Foil' : ''}
        </p>
      </div>

      <table className="mb-3 w-full text-sm">
        <caption className="sr-only">Lowest CardTrader price by condition</caption>
        <thead className="text-left text-xs text-slate-500">
          <tr>
            <th scope="col" className="py-1 font-medium">Condition</th>
            <th scope="col" className="py-1 font-medium">Finish</th>
            <th scope="col" className="py-1 text-right font-medium">From</th>
            <th scope="col" className="py-1 text-right font-medium">Offers</th>
          </tr>
        </thead>
        <tbody>
          {offers.by_condition.map((row) => (
            <tr key={`${row.condition}-${row.foil}`} className="border-t border-slate-100">
              <td className="py-1">{row.condition}</td>
              <td className="py-1">{row.foil ? 'Foil' : 'Non-foil'}</td>
              <td className="py-1 text-right tabular-nums">{formatCents(row.min_price_cents, currency)}</td>
              <td className="py-1 text-right tabular-nums">{row.offers}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul aria-label="Lowest price by language" className="mb-3 flex flex-wrap gap-1.5">
        {offers.by_language.map((row) => (
          <li key={row.language} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
            {row.language.toUpperCase()} · {formatCents(row.min_price_cents, currency)}
          </li>
        ))}
      </ul>

      <p className="mb-4 text-xs text-slate-500">
        Real listings: {offers.offers_count} offers currently on CardTrader. Refreshed at most every 10
        minutes.
      </p>
      <BuyLink href={offers.url} label="Buy on CardTrader" />
    </>
  )
}
