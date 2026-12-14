import { useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, LayoutGrid, List, LoaderCircle } from 'lucide-react'
import { cardtraderSearchUrl, type Print } from '../api.ts'
import { formatCents, formatEuroString } from '../format.ts'
import {
  cardmarketPrice,
  cheapestPrint,
  DEFAULT_SORT,
  isLowestPrice,
  lowestPrices,
  nextSort,
  sortPrints,
  type LowestPrices,
  type PriceKey,
  type PrintSort,
  type SortKey,
} from '../printSort.ts'
import { SECONDS_PER_REQUEST, useCardtraderPrices, type CardtraderColumn, type QueueProgress } from '../useCardtraderPrices.ts'
import { useMediaQuery } from '../useMediaQuery.ts'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group.tsx'

type View = 'list' | 'grid'

// Below this width the printings column is too narrow for five table columns (about 424px
// at 768px, next to the card image), so the list view shows one card per printing instead.
const TABLE_MIN_WIDTH = '(min-width: 64rem)'

const SORT_LABELS: Record<SortKey, string> = {
  released: 'Released',
  eur: 'Cardmarket',
  cardtrader: 'CardTrader',
}

interface PrintListProps {
  prints: Print[]
  cardName: string
  selectedId: string | undefined
  onSelect: (printId: string) => void
}

// Prices shared by every row: the lowest of each column and the CardTrader column itself.
interface RowsProps extends Omit<PrintListProps, 'cardName'> {
  prices: RowPrices
}

interface RowPrices {
  // For the CardTrader search linked from "Not found" cells.
  cardName: string
  lowest: LowestPrices
  cardtrader: CardtraderColumn
}

interface SortProps {
  sort: PrintSort
  onSort: (key: SortKey) => void
}

// Every printing of the card, as a table or as a grid of thumbnails, in one shared order.
export function PrintList({ prints, cardName, selectedId, onSelect }: PrintListProps) {
  const [view, setView] = useState<View>('list')
  const [sort, setSort] = useState<PrintSort>(DEFAULT_SORT)
  const cardtrader = useCardtraderPrices(prints)
  const sorted = sortPrints(prints, sort, cardtrader.cents)
  // CardTrader joins the minimum once the printings cheapest on Cardmarket are all loaded.
  const prices = {
    lowest: lowestPrices(prints, isDone(cardtrader.progress.cheapest) ? cardtrader.cents : {}),
    cardtrader,
    cardName,
  }
  const onSort = (key: SortKey) => setSort((current) => nextSort(current, key))
  const isWide = useMediaQuery(TABLE_MIN_WIDTH)
  const isTable = view === 'list' && isWide

  return (
    <section aria-labelledby="prints-heading">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 id="prints-heading" className="text-lg font-semibold">
          Printings <span className="font-normal text-muted-foreground">({prints.length})</span>
        </h3>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={view}
          // Radix sends '' when the active item is clicked again: keep the current view.
          onValueChange={(value) => value && setView(value as View)}
          aria-label="Printings view"
        >
          <ToggleGroupItem value="list" aria-label="List">
            <List aria-hidden="true" />
          </ToggleGroupItem>
          <ToggleGroupItem value="grid" aria-label="Grid">
            <LayoutGrid aria-hidden="true" />
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <BestPrice prints={prints} column={cardtrader} onSelect={onSelect} />
      <CardtraderLoader column={cardtrader} />
      {/* The table sorts from its headers; the cards and the grid need a control of their own. */}
      {!isTable && <SortControl sort={sort} onSort={onSort} />}
      {isTable && (
        <PrintTable prints={sorted} prices={prices} selectedId={selectedId} onSelect={onSelect} sort={sort} onSort={onSort} />
      )}
      {view === 'list' && !isTable && <PrintCards prints={sorted} prices={prices} selectedId={selectedId} onSelect={onSelect} />}
      {view === 'grid' && <PrintGrid prints={sorted} prices={prices} selectedId={selectedId} onSelect={onSelect} />}
    </section>
  )
}

// "Lowest" pill: the primary colour stays visible on selected rows, which use the secondary one.
function LowestPill({ label = 'Lowest' }: { label?: string }) {
  return <Badge className="h-4 px-1.5 text-[0.625rem]">{label}</Badge>
}

// The cheapest printing of each source, one click from its prices. CardTrader joins once the
// quick check is done; until every printing is, it says how many were checked.
function BestPrice({ prints, column, onSelect }: { prints: Print[]; column: CardtraderColumn; onSelect: (printId: string) => void }) {
  const cardmarket = cheapestPrint(prints, 'eur')
  const cardmarketAmount = cardmarket && cardmarketPrice(cardmarket)
  const { cheapest, all } = column.progress
  const cardtrader = isDone(cheapest) ? cheapestPrint(prints, 'cardtrader', column.cents) : null
  const cardtraderCents = cardtrader && column.cents[cardtrader.id]
  if (!cardmarket && !cardtrader) return null

  const buttonClass =
    'rounded-lg bg-secondary px-3 py-1.5 text-left text-secondary-foreground hover:bg-secondary/70 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
      <span className="font-medium">Best price:</span>
      {cardmarket && cardmarketAmount && (
        <button type="button" onClick={() => onSelect(cardmarket.id)} className={buttonClass}>
          {cardmarket.set_name} · <span className="font-semibold tabular-nums">{formatEuroString(cardmarketAmount.amount)}</span>{' '}
          <span className="text-muted-foreground">(Cardmarket ref.{cardmarketAmount.foil ? ', foil' : ''})</span>
        </button>
      )}
      {cardtrader && cardtraderCents != null && (
        <button type="button" onClick={() => onSelect(cardtrader.id)} className={buttonClass}>
          {cardtrader.set_name} · <span className="font-semibold tabular-nums">{formatCents(cardtraderCents, column.currency)}</span>{' '}
          <span className="text-muted-foreground">
            on CardTrader{isDone(all) ? '' : ` (${all.loaded} of ${all.size} printings checked)`}
          </span>
        </button>
      )}
    </div>
  )
}

// Expected time for a number of CardTrader requests, at one per SECONDS_PER_REQUEST.
function formatDuration(requests: number): string {
  const seconds = requests * SECONDS_PER_REQUEST
  return seconds < 60 ? `~${Math.max(5, Math.ceil(seconds / 5) * 5)} s` : `~${Math.ceil(seconds / 60)} min`
}

const isDone = ({ loaded, size }: QueueProgress) => loaded === size

// The CardTrader column fills only on request: a quick check of the printings with the lowest
// reference price (a few seconds), or all of them (minutes). The reference price only picks which
// printings to ask first, so no text here names Cardmarket: the prices come from CardTrader. While loading: the progress and a Stop button.
function CardtraderLoader({ column }: { column: CardtraderColumn }) {
  const { cheapest, all } = column.progress
  if (column.error) {
    return (
      <p role="status" className="mb-3 text-xs text-muted-foreground">
        {column.error.message}
      </p>
    )
  }
  if (isDone(all)) return null
  const running = column.running && !isDone(column.progress[column.running]) ? column.progress[column.running] : null
  if (running) {
    return (
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <p role="status" className="text-xs text-muted-foreground">
          Loading CardTrader prices: {running.loaded} of {running.size} printings…
        </p>
        <Button variant="outline" size="xs" onClick={column.stop}>
          Stop
        </Button>
      </div>
    )
  }
  const offerCheapest = !isDone(cheapest) && cheapest.size < all.size
  return (
    <div role="group" aria-labelledby="cardtrader-load-label" className="mb-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span id="cardtrader-load-label" className="text-muted-foreground">
          Load CardTrader prices:
        </span>
        {offerCheapest && (
          <Button variant="outline" size="sm" onClick={() => column.start('cheapest')}>
            Quick check: {cheapest.size} printings ({formatDuration(cheapest.size - cheapest.loaded)})
          </Button>
        )}
        <Button variant={offerCheapest ? 'ghost' : 'outline'} size="sm" onClick={() => column.start('all')}>
          All {all.size} printings ({formatDuration(all.size - all.loaded)})
        </Button>
      </div>
      {offerCheapest && (
        <p className="mt-1 text-xs text-muted-foreground">
          The quick check asks CardTrader about the {cheapest.size} printings most likely to be cheapest, based on their reference
          price.
        </p>
      )}
    </div>
  )
}

// Cardmarket reference, marked "foil" when it is the foil price (no non-foil one exists).
function CardmarketAmount({ print }: { print: Print }) {
  const price = cardmarketPrice(print)
  if (!price) return <span>—</span>
  return (
    <span>
      {formatEuroString(price.amount)}
      {price.foil && <span className="ml-1 text-xs font-normal text-muted-foreground">foil</span>}
    </span>
  )
}

const CELL_LABELS = { not_found: 'Not found', no_offers: 'No offers', failed: 'Unavailable' } as const

interface CardtraderAmountProps {
  print: Print
  column: CardtraderColumn
  // Set where a link may go: "Not found" then links to the CardTrader search. Not inside the
  // narrow-screen cards, which are buttons.
  searchName?: string
}

// One distinct, readable state per cell, also for screen readers.
function CardtraderAmount({ print, column, searchName }: CardtraderAmountProps) {
  const cell = column.cells[print.id]
  if (cell.status === 'not_found' && searchName) {
    return (
      <a
        href={cardtraderSearchUrl(searchName)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Not found on CardTrader: search for ${searchName}`}
        className="text-xs font-normal text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Not found
      </a>
    )
  }
  switch (cell.status) {
    case 'price':
      return <span>{formatCents(cell.cents, column.currency)}</span>
    case 'loading':
      return (
        <span className="inline-flex">
          <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin text-muted-foreground" />
          <span className="sr-only">Loading</span>
        </span>
      )
    case 'idle':
      return (
        <span className="text-muted-foreground">
          <span aria-hidden="true">—</span>
          <span className="sr-only">Not loaded</span>
        </span>
      )
    default:
      return <span className="text-xs font-normal text-muted-foreground">{CELL_LABELS[cell.status]}</span>
  }
}

// A price with its pill when it is the lowest of its column.
function Price({ print, priceKey, prices, linkNotFound = false }: { print: Print; priceKey: PriceKey; prices: RowPrices; linkNotFound?: boolean }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      {isLowestPrice(print, priceKey, prices.lowest, prices.cardtrader.cents) && <LowestPill />}
      {priceKey === 'eur' ? <CardmarketAmount print={print} /> : <CardtraderAmount print={print} column={prices.cardtrader} searchName={linkNotFound ? prices.cardName : undefined} />}
    </span>
  )
}

// Same rules as the table headers (nextSort): picking a new key applies its natural direction,
// the direction button flips the current one.
function SortControl({ sort, onSort }: SortProps) {
  const Icon = sort.direction === 'ascending' ? ArrowUp : ArrowDown
  return (
    <div className="mb-3 flex items-center gap-2 text-sm">
      <label htmlFor="printings-sort" className="text-muted-foreground">
        Sort by
      </label>
      <select
        id="printings-sort"
        value={sort.key}
        onChange={(event) => onSort(event.target.value as SortKey)}
        className="h-8 rounded-md bg-card px-2 ring-1 ring-foreground/15 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
          <option key={key} value={key}>
            {SORT_LABELS[key]}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => onSort(sort.key)}
        aria-label={`Sort direction: ${sort.direction}`}
        className="grid size-8 place-items-center rounded-md bg-card ring-1 ring-foreground/15 hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Icon aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}

interface SortableHeadProps extends SortProps {
  sortKey: SortKey
  align?: 'left' | 'right'
  children: ReactNode
}

// The header cell carries aria-sort; the button inside makes it operable by keyboard.
function SortableHead({ sortKey, sort, onSort, align = 'left', children }: SortableHeadProps) {
  const isActive = sort.key === sortKey
  const Icon = !isActive ? ArrowUpDown : sort.direction === 'ascending' ? ArrowUp : ArrowDown
  return (
    <TableHead aria-sort={isActive ? sort.direction : 'none'} className={`px-3 ${align === 'right' ? 'text-right' : ''}`}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 rounded-sm hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none ${align === 'right' ? 'flex-row-reverse' : ''}`}
      >
        {children}
        <Icon aria-hidden="true" className={`size-3.5 ${isActive ? 'text-ink' : 'text-muted-foreground/60'}`} />
      </button>
    </TableHead>
  )
}

function PrintTable({ prints, prices, selectedId, onSelect, sort, onSort }: RowsProps & SortProps) {
  return (
    <div className="rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="px-3">Set</TableHead>
            <TableHead className="w-0 px-3">#</TableHead>
            <SortableHead sortKey="released" sort={sort} onSort={onSort}>
              Released
            </SortableHead>
            <SortableHead sortKey="eur" sort={sort} onSort={onSort} align="right">
              Cardmarket
            </SortableHead>
            <SortableHead sortKey="cardtrader" sort={sort} onSort={onSort} align="right">
              CardTrader
            </SortableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {prints.map((print) => {
            const isSelected = print.id === selectedId
            return (
              <TableRow
                key={print.id}
                data-state={isSelected ? 'selected' : undefined}
                className="data-[state=selected]:bg-secondary"
              >
                {/* Wrapping set names keep the table inside its column instead of scrolling sideways. */}
                <TableCell className="px-3 whitespace-normal">
                  <button
                    type="button"
                    onClick={() => onSelect(print.id)}
                    aria-pressed={isSelected}
                    className="text-left font-medium text-ink hover:underline focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {print.set_name}
                  </button>
                  <span className="block text-xs text-muted-foreground uppercase">{print.set_code}</span>
                </TableCell>
                <TableCell className="px-3 text-muted-foreground">{print.collector_number}</TableCell>
                <TableCell className="px-3 text-muted-foreground">{print.released_at}</TableCell>
                <TableCell className="px-3 text-right tabular-nums">
                  <Price print={print} priceKey="eur" prices={prices} />
                </TableCell>
                <TableCell className="px-3 text-right tabular-nums">
                  <Price print={print} priceKey="cardtrader" prices={prices} linkNotFound />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

// Narrow screens: one card per printing, set on the first line, date and prices on the second.
function PrintCards({ prints, prices, selectedId, onSelect }: RowsProps) {
  return (
    <ul className="divide-y divide-foreground/10 overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      {prints.map((print) => (
        <li key={print.id}>
          <button
            type="button"
            onClick={() => onSelect(print.id)}
            aria-pressed={print.id === selectedId}
            className="flex w-full flex-col gap-1 px-3 py-2.5 text-left hover:bg-secondary/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset aria-pressed:bg-secondary"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span data-slot="set-name" className="font-medium text-ink">
                {print.set_name}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground uppercase">
                {print.set_code} · #{print.collector_number}
              </span>
            </span>
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-muted-foreground">
              <span>{print.released_at}</span>
              <span className="tabular-nums">
                Cardmarket{' '}
                <span className="font-medium text-foreground">
                  <Price print={print} priceKey="eur" prices={prices} />
                </span>
                {' · '}CardTrader{' '}
                <span className="font-medium text-foreground">
                  <Price print={print} priceKey="cardtrader" prices={prices} />
                </span>
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function PrintGrid({ prints, prices, selectedId, onSelect }: RowsProps) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {prints.map((print) => {
        const isSelected = print.id === selectedId
        // One price per thumbnail, so the pills say which column they belong to.
        const pills = [
          isLowestPrice(print, 'eur', prices.lowest, prices.cardtrader.cents) && 'Lowest Cardmarket',
          isLowestPrice(print, 'cardtrader', prices.lowest, prices.cardtrader.cents) && 'Lowest CardTrader',
        ].filter(Boolean)
        return (
          <li key={print.id}>
            <button
              type="button"
              onClick={() => onSelect(print.id)}
              aria-pressed={isSelected}
              className="flex h-full w-full flex-col gap-2 rounded-xl bg-card p-2 text-left ring-1 ring-foreground/10 transition hover:ring-ink/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-pressed:bg-secondary aria-pressed:ring-2 aria-pressed:ring-ink"
            >
              {print.thumbnail_url ? (
                // alt="": the set name below already names the button.
                <img
                  src={print.thumbnail_url}
                  // Thumbnail on standard screens, the normal image on high-density ones.
                  srcSet={print.image_url ? `${print.thumbnail_url} 146w, ${print.image_url} 488w` : undefined}
                  sizes="(min-width: 1280px) 200px, (min-width: 640px) 30vw, 45vw"
                  alt=""
                  loading="lazy"
                  width={146}
                  height={204}
                  className="aspect-[63/88] w-full rounded-[4.75%/3.5%] object-cover"
                />
              ) : (
                <div className="grid aspect-[63/88] w-full place-items-center rounded-[4.75%/3.5%] bg-muted text-xs text-muted-foreground uppercase">
                  {print.set_code}
                </div>
              )}
              <span className="line-clamp-2 text-sm leading-tight font-medium">{print.set_name}</span>
              {pills.length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {pills.map((label) => (
                    <LowestPill key={String(label)} label={String(label)} />
                  ))}
                </span>
              )}
              <span className="mt-auto flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                <span className="uppercase">
                  {print.set_code} · #{print.collector_number}
                </span>
                <span className="font-medium text-foreground tabular-nums">
                  <CardmarketAmount print={print} />
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
