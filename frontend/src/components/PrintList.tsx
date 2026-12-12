import { useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, LayoutGrid, List } from 'lucide-react'
import type { Print } from '../api.ts'
import { formatEuroString } from '../format.ts'
import { cheapestPrint, DEFAULT_SORT, nextSort, sortPrints, type PrintSort, type SortKey } from '../printSort.ts'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table.tsx'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group.tsx'

type View = 'list' | 'grid'

interface PrintListProps {
  prints: Print[]
  selectedId: string | undefined
  onSelect: (printId: string) => void
}

interface SortProps {
  sort: PrintSort
  onSort: (key: SortKey) => void
}

// Every printing of the card, as a table or as a grid of thumbnails, in one shared order.
export function PrintList({ prints, selectedId, onSelect }: PrintListProps) {
  const [view, setView] = useState<View>('list')
  const [sort, setSort] = useState<PrintSort>(DEFAULT_SORT)
  const sorted = sortPrints(prints, sort)
  const onSort = (key: SortKey) => setSort((current) => nextSort(current, key))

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
      <CheapestPrinting prints={prints} onSelect={onSelect} />
      {view === 'grid' ? (
        <PrintGrid prints={sorted} selectedId={selectedId} onSelect={onSelect} />
      ) : (
        <PrintTable prints={sorted} selectedId={selectedId} onSelect={onSelect} sort={sort} onSort={onSort} />
      )}
    </section>
  )
}

// Cheapest printing by Cardmarket reference price, one click away. Only Scryfall data:
// CardTrader offers are loaded for the selected printing alone (rate limit).
function CheapestPrinting({ prints, onSelect }: Pick<PrintListProps, 'prints' | 'onSelect'>) {
  const cheapest = cheapestPrint(prints)
  if (!cheapest) return null

  const { print, key } = cheapest
  const source = key === 'eur' ? 'Cardmarket ref.' : 'Cardmarket foil ref.'
  return (
    <button
      type="button"
      onClick={() => onSelect(print.id)}
      className="mb-3 inline-flex flex-wrap items-baseline gap-x-1.5 rounded-lg bg-secondary px-3 py-2 text-left text-sm text-secondary-foreground hover:bg-secondary/70 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="font-medium">Cheapest printing:</span>
      {/* A real space: the flex gap alone would glue the words in the accessible name. */}{' '}
      <span>
        {print.set_name} · <span className="font-semibold tabular-nums">{formatEuroString(print.cardmarket[key])}</span>{' '}
        <span className="text-muted-foreground">({source})</span>
      </span>
    </button>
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

function PrintTable({ prints, selectedId, onSelect, sort, onSort }: PrintListProps & SortProps) {
  return (
    <div className="rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="px-3">Set</TableHead>
            <TableHead className="px-3">#</TableHead>
            <SortableHead sortKey="released" sort={sort} onSort={onSort}>
              Released
            </SortableHead>
            <SortableHead sortKey="eur" sort={sort} onSort={onSort} align="right">
              Cardmarket ref.
            </SortableHead>
            <SortableHead sortKey="eur_foil" sort={sort} onSort={onSort} align="right">
              Foil ref.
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
                <TableCell className="px-3">
                  <button
                    type="button"
                    onClick={() => onSelect(print.id)}
                    aria-pressed={isSelected}
                    className="text-left font-medium text-ink hover:underline focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {print.set_name}
                  </button>
                  <span className="ml-2 text-xs text-muted-foreground uppercase">{print.set_code}</span>
                </TableCell>
                <TableCell className="px-3 text-muted-foreground">{print.collector_number}</TableCell>
                <TableCell className="px-3 text-muted-foreground">{print.released_at}</TableCell>
                <TableCell className="px-3 text-right tabular-nums">{formatEuroString(print.cardmarket.eur) ?? '—'}</TableCell>
                <TableCell className="px-3 text-right tabular-nums">{formatEuroString(print.cardmarket.eur_foil) ?? '—'}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

function PrintGrid({ prints, selectedId, onSelect }: PrintListProps) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {prints.map((print) => {
        const isSelected = print.id === selectedId
        const price = formatEuroString(print.cardmarket.eur) ?? formatEuroString(print.cardmarket.eur_foil)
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
              <span className="mt-auto flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                <span className="uppercase">
                  {print.set_code} · #{print.collector_number}
                </span>
                <span className="font-medium text-foreground tabular-nums">{price ?? '—'}</span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
