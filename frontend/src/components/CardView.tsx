import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ApiError, fetchCard, type Print } from '../api.ts'
import { formatEuroString } from '../format.ts'
import { PrintPrices } from './PrintPrices.tsx'
import { Alert, AlertDescription } from '@/components/ui/alert.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table.tsx'

interface CardViewProps {
  cardName: string
}

export function CardView({ cardName }: CardViewProps) {
  const { data: card, error, isPending } = useQuery({
    queryKey: ['card', cardName.toLowerCase()],
    queryFn: ({ signal }) => fetchCard(cardName, signal),
  })
  const [selectedId, setSelectedId] = useState<string | null>(null)

  if (isPending) return <CardSkeleton />
  if (error) {
    const message = error instanceof ApiError && error.status === 404 ? `No card found for “${cardName}”.` : error.message
    return (
      <Alert variant="destructive">
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    )
  }

  // Default: newest printing that has a price (brand-new promos often have none yet).
  const selected =
    card.prints.find((print) => print.id === selectedId) ??
    card.prints.find((print) => print.cardmarket.eur || print.cardmarket.eur_foil) ??
    card.prints[0]

  return (
    <article className="grid gap-8 md:grid-cols-[280px_1fr]">
      <div className="md:sticky md:top-6 md:self-start">
        {(selected?.image_url ?? card.image_url) && (
          <img
            src={selected?.image_url ?? card.image_url ?? undefined}
            alt={`${card.name}${selected ? ` (${selected.set_name})` : ''}`}
            className="w-full rounded-[4.75%/3.5%] shadow-lg"
          />
        )}
      </div>

      <div className="min-w-0 space-y-6">
        <header>
          <h2 className="text-3xl font-bold">{card.name}</h2>
          <p className="text-muted-foreground">{card.type_line}</p>
        </header>

        {selected ? <PrintPrices print={selected} /> : <p>No paper printings found.</p>}

        <PrintList prints={card.prints} selectedId={selected?.id} onSelect={setSelectedId} />
      </div>
    </article>
  )
}

interface PrintListProps {
  prints: Print[]
  selectedId: string | undefined
  onSelect: (printId: string) => void
}

function PrintList({ prints, selectedId, onSelect }: PrintListProps) {
  return (
    <section aria-labelledby="prints-heading">
      <h3 id="prints-heading" className="mb-2 text-lg font-semibold">
        Printings <span className="font-normal text-muted-foreground">({prints.length})</span>
      </h3>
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
    </section>
  )
}

// Placeholder with the same shape as the card page, so the real content
// replaces it without the layout jumping.
function CardSkeleton() {
  return (
    <div role="status" className="grid gap-8 md:grid-cols-[280px_1fr]">
      <span className="sr-only">Loading card…</span>
      <Skeleton className="aspect-[63/88] rounded-[4.75%/3.5%]" />
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-5 w-32" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-9" />
          ))}
        </div>
      </div>
    </div>
  )
}
