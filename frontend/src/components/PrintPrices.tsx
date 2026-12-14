import { useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ExternalLink, RotateCw } from 'lucide-react'
import { ApiError, cardtraderSearchUrl, fetchCardtraderOffers, type CardtraderOffers, type Print } from '../api.ts'
import { formatCents, formatEuroString, pluralize } from '../format.ts'
import { Alert, AlertDescription } from '@/components/ui/alert.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { Toggle } from '@/components/ui/toggle.tsx'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table.tsx'

interface PrintPricesProps {
  print: Print
  cardName: string
  language: string | null
  onLanguageChange: (language: string | null) => void
}

interface LanguageFilterProps {
  language: string | null
  onLanguageChange: (language: string | null) => void
}

// Side-by-side comparison for one printing. The two sources are different
// kinds of price, and the UI says so explicitly.
export function PrintPrices({ print, cardName, language, onLanguageChange }: PrintPricesProps) {
  return (
    // items-start: each panel keeps its own height. Stretched to the row, the shorter Cardmarket
    // panel would show a large empty area under its text.
    <section aria-label={`Prices for ${print.set_name}`} className="grid gap-4 xl:grid-cols-2 xl:items-start">
      <CardmarketPanel print={print} />
      <CardtraderPanel printId={print.id} cardName={cardName} language={language} onLanguageChange={onLanguageChange} />
    </section>
  )
}

interface PanelProps {
  title: string
  badge: string
  children: ReactNode
  footer?: ReactNode
  className?: string
}

function Panel({ title, badge, children, footer, className }: PanelProps) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>
          <h3 className="text-lg font-semibold">{title}</h3>
        </CardTitle>
        <CardAction>
          <Badge variant="secondary">{badge}</Badge>
        </CardAction>
      </CardHeader>
      {/* flex-1 pushes the footer (buy link) to the bottom when the panel is taller than its content. */}
      <CardContent className="flex-1 space-y-3">{children}</CardContent>
      {footer && <CardFooter>{footer}</CardFooter>}
    </Card>
  )
}

function BuyLink({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild>
      <a href={href} target="_blank" rel="noopener noreferrer">
        {label}
        <ExternalLink aria-hidden="true" />
      </a>
    </Button>
  )
}

function Price({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

function CardmarketPanel({ print }: { print: Print }) {
  const { eur, eur_foil, url } = print.cardmarket
  return (
    <Panel
      title="Cardmarket"
      badge="Daily reference price"
      footer={url && <BuyLink href={url} label="Search on Cardmarket" />}
    >
      <dl className="grid grid-cols-2 gap-2">
        <Price label="Non-foil" value={formatEuroString(eur) ?? '—'} />
        <Price label="Foil" value={formatEuroString(eur_foil) ?? '—'} />
      </dl>
      <p className="text-xs text-muted-foreground">
        Reference price published by Cardmarket and distributed by Scryfall, updated once a day. It is not a
        live offer: actual listings may be cheaper or more expensive.
      </p>
    </Panel>
  )
}

function CardtraderPanel({ printId, cardName, language, onLanguageChange }: LanguageFilterProps & { printId: string; cardName: string }) {
  const { data, error, isPending, refetch, isRefetching } = useQuery({
    queryKey: ['cardtrader', printId, language],
    queryFn: ({ signal }) => fetchCardtraderOffers(printId, language, signal),
    // Changing language keeps the current offers on screen until the new ones arrive,
    // instead of flashing the skeleton. Never across printings: that would show wrong prices.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === printId ? previous : undefined,
  })

  return (
    <Panel
      title="CardTrader"
      badge="Live offers"
      // No fixed height: the panel grows with its offers, so nothing scrolls inside it
      // (a scroll inside the page scroll is awkward, above all on touch screens).
      // Side by side (xl), a minimum height keeps short states (loading, errors, few offers)
      // from making the page jump when switching printing.
      className="xl:min-h-[34rem]"
      footer={data && <BuyLink href={data.url} label={data.cheapest ? 'Buy on CardTrader' : 'Open on CardTrader'} />}
    >
      {isPending && <OffersSkeleton />}
      {error && <CardtraderError error={error} onRetry={() => refetch()} isRetrying={isRefetching} />}
      {data === null && <NotFound cardName={cardName} />}
      {data && <CardtraderOffersView offers={data} language={language} onLanguageChange={onLanguageChange} />}
    </Panel>
  )
}

// Our matching found no CardTrader blueprint for this printing: CardTrader may still sell it.
function NotFound({ cardName }: { cardName: string }) {
  return (
    <p className="text-muted-foreground">
      Not found on CardTrader.{' '}
      <a href={cardtraderSearchUrl(cardName)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">
        Search for {cardName} on CardTrader
      </a>
    </p>
  )
}

// The first request for a set makes the server download its CardTrader catalog (several MB).
const SLOW_HINT_DELAY_MS = 3000

function OffersSkeleton() {
  const [isSlow, setIsSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_HINT_DELAY_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div role="status" className="space-y-3">
      {isSlow ? (
        <p className="text-sm text-muted-foreground">
          Loading the CardTrader catalog for this set: the first time can take up to 30 seconds.
        </p>
      ) : (
        <span className="sr-only">Loading CardTrader offers…</span>
      )}
      <Skeleton className="h-8 w-24" />
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} className="h-6" />
      ))}
    </div>
  )
}

interface CardtraderErrorProps {
  error: Error
  onRetry: () => void
  isRetrying: boolean
}

function CardtraderError({ error, onRetry, isRetrying }: CardtraderErrorProps) {
  const code = error instanceof ApiError ? error.code : 'unknown'
  if (code === 'cardtrader_not_configured') {
    return (
      <p className="text-muted-foreground">
        CardTrader prices are disabled because the server has no API token. Set <code>CARDTRADER_API_TOKEN</code> to
        enable them.
      </p>
    )
  }
  return (
    <Alert variant="destructive">
      <AlertDescription className="space-y-2">
        <p>{error.message}</p>
        <Button
          variant="outline"
          size="sm"
          // aria-disabled instead of disabled: keyboard focus stays on the button.
          onClick={isRetrying ? undefined : onRetry}
          aria-disabled={isRetrying}
          className="aria-disabled:opacity-50"
        >
          <RotateCw aria-hidden="true" className={isRetrying ? 'motion-safe:animate-spin' : undefined} />
          {isRetrying ? 'Retrying…' : 'Retry'}
        </Button>
      </AlertDescription>
    </Alert>
  )
}

function CardtraderOffersView({ offers, language, onLanguageChange }: LanguageFilterProps & { offers: CardtraderOffers }) {
  const { cheapest, currency } = offers
  if (offers.by_language.length === 0) return <p className="text-muted-foreground">No offers available right now.</p>

  return (
    <>
      {/* No "All" button: with no language pressed, every language is shown. */}
      <div role="group" aria-label="Filter offers by language" className="flex flex-wrap gap-1.5">
        {offers.by_language.map((row) => (
          <Toggle
            key={row.language}
            variant="outline"
            size="sm"
            pressed={row.language === language}
            onPressedChange={(pressed) => onLanguageChange(pressed ? row.language : null)}
            className="tabular-nums aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
          >
            {row.language.toUpperCase()} · {formatCents(row.min_price_cents, currency)}
          </Toggle>
        ))}
      </div>

      {cheapest ? <OfferDetails offers={offers} /> : <p className="text-muted-foreground">No offers in this language for this printing.</p>}

      <p className="text-xs text-muted-foreground">
        Real listings: {pluralize(offers.offers_count, 'offer')} {language ? `in ${language.toUpperCase()} ` : ''}currently on
        CardTrader. Refreshed at most every 10 minutes.
      </p>
    </>
  )
}

function OfferDetails({ offers }: { offers: CardtraderOffers }) {
  const { cheapest, currency } = offers
  if (!cheapest) return null

  return (
    <>
      <div>
        <p className="text-xs text-muted-foreground">Cheapest offer</p>
        <p className="text-2xl font-semibold tabular-nums">{formatCents(cheapest.price_cents, currency)}</p>
        <p className="text-xs text-muted-foreground">
          {cheapest.condition} · {cheapest.language.toUpperCase()}
          {cheapest.foil ? ' · Foil' : ''}
        </p>
      </div>

      {/* Flush with the card content: no outer padding on the first and last columns. */}
      <Table className="[&_tr>*:first-child]:pl-0 [&_tr>*:last-child]:pr-0">
        <TableCaption className="sr-only">Lowest CardTrader price by condition</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Condition</TableHead>
            <TableHead>Finish</TableHead>
            <TableHead className="text-right">From</TableHead>
            <TableHead className="text-right">Offers</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {offers.by_condition.map((row) => (
            <TableRow key={`${row.condition}-${row.foil}`}>
              <TableCell>{row.condition}</TableCell>
              <TableCell>{row.foil ? 'Foil' : 'Non-foil'}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCents(row.min_price_cents, currency)}</TableCell>
              <TableCell className="text-right tabular-nums">{row.offers}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  )
}
