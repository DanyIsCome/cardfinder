import { useState } from 'react'
import { LayoutGrid, List } from 'lucide-react'
import type { Print } from '../api.ts'
import { formatEuroString } from '../format.ts'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table.tsx'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group.tsx'

type View = 'list' | 'grid'

interface PrintListProps {
  prints: Print[]
  selectedId: string | undefined
  onSelect: (printId: string) => void
}

// Every printing of the card, as a table or as a grid of thumbnails.
export function PrintList({ prints, selectedId, onSelect }: PrintListProps) {
  const [view, setView] = useState<View>('list')
  const Body = view === 'grid' ? PrintGrid : PrintTable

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
      <Body prints={prints} selectedId={selectedId} onSelect={onSelect} />
    </section>
  )
}

function PrintTable({ prints, selectedId, onSelect }: PrintListProps) {
  return (
    <div className="rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="px-3">Set</TableHead>
            <TableHead className="px-3">#</TableHead>
            <TableHead className="px-3">Released</TableHead>
            <TableHead className="px-3 text-right">Cardmarket ref.</TableHead>
            <TableHead className="px-3 text-right">Foil ref.</TableHead>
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
                    className="text-left font-medium text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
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
              className="flex h-full w-full flex-col gap-2 rounded-xl bg-card p-2 text-left ring-1 ring-foreground/10 transition hover:ring-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-pressed:bg-secondary aria-pressed:ring-2 aria-pressed:ring-primary"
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
