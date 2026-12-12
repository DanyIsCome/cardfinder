import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ApiError, fetchCard } from '../api.ts'
import { PrintList } from './PrintList.tsx'
import { PrintPrices } from './PrintPrices.tsx'
import { Alert, AlertDescription } from '@/components/ui/alert.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'

interface CardViewProps {
  cardName: string
}

export function CardView({ cardName }: CardViewProps) {
  const { data: card, error, isPending } = useQuery({
    queryKey: ['card', cardName.toLowerCase()],
    queryFn: ({ signal }) => fetchCard(cardName, signal),
  })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // CardTrader language filter; null means every language. Kept across printings.
  const [language, setLanguage] = useState<string | null>(null)
  const pricesRef = useRef<HTMLDivElement>(null)

  // Picking a printing far down the list brings its prices back into view.
  function selectPrint(printId: string) {
    setSelectedId(printId)
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    pricesRef.current?.scrollIntoView?.({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' })
  }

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
        <header className="card-title-bar sticky top-0 z-[5] -mx-3 bg-background/95 px-3 py-3 backdrop-blur">
          <h2 className="text-3xl font-bold">{card.name}</h2>
          <p className="text-muted-foreground">
            {selected && `${selected.set_name} · #${selected.collector_number} · `}
            {card.type_line}
          </p>
        </header>

        <div ref={pricesRef} className="scroll-mt-28">
          {selected ? <PrintPrices print={selected} language={language} onLanguageChange={setLanguage} /> : <p>No paper printings found.</p>}
        </div>

        <PrintList prints={card.prints} selectedId={selected?.id} onSelect={selectPrint} />
      </div>
    </article>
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
